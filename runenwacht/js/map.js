// Runenwacht – Spielkarte: Daten und 3D-Aufbau
(function () {
  const T = RW.TILE;

  function mat(color, opts) {
    return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, flatShading: true }, opts || {}));
  }

  function shadowed(mesh) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  RW.Map = class {
    constructor(scene) {
      const rows = RW.MAP_LAYOUT;
      this.h = rows.length;
      this.w = rows[0].length;
      this.tiles = [];
      this.spawns = [];
      rows.forEach((row, z) => {
        if (row.length !== this.w) throw new Error('Kartenzeile ' + z + ' hat die falsche Länge');
        for (let x = 0; x < this.w; x++) {
          const ch = row[x];
          if (!RW.TILE_TYPES[ch]) throw new Error('Unbekanntes Feld "' + ch + '" in Zeile ' + z);
          this.tiles.push(ch);
          if (ch === 'S') this.spawns.push({ x, z });
        }
      });
      this.rand = RW.seededRandom(1337);
      this.group = new THREE.Group();
      scene.add(this.group);
      this.build();
    }

    inside(x, z) { return x >= 0 && z >= 0 && x < this.w && z < this.h; }
    char(x, z) { return this.tiles[z * this.w + x]; }
    type(x, z) { return RW.TILE_TYPES[this.char(x, z)]; }
    walkable(x, z) { return this.inside(x, z) && this.type(x, z).walk; }
    cover(x, z) { return this.inside(x, z) ? this.type(x, z).cover : 0; }

    toWorld(x, z, y) {
      return new THREE.Vector3((x - (this.w - 1) / 2) * T, y || 0, (z - (this.h - 1) / 2) * T);
    }

    toTile(v) {
      const x = Math.round(v.x / T + (this.w - 1) / 2);
      const z = Math.round(v.z / T + (this.h - 1) / 2);
      return this.inside(x, z) ? { x, z } : null;
    }

    // Hälfte der Kartenbreite/-tiefe in Welteinheiten
    get halfSize() { return { x: this.w * T / 2, z: this.h * T / 2 }; }

    build() {
      const r = this.rand;

      // Großer Untergrund rund um die Karte
      const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(0x2c3b23));
      outer.rotation.x = -Math.PI / 2;
      outer.position.y = -0.32;
      outer.receiveShadow = true;
      this.group.add(outer);

      // Bodenfelder als InstancedMesh
      const groundGeo = new THREE.BoxGeometry(T, 0.3, T);
      const ground = new THREE.InstancedMesh(groundGeo, mat(0xffffff), this.w * this.h);
      ground.receiveShadow = true;
      const m = new THREE.Matrix4();
      const c = new THREE.Color();
      let i = 0;
      const waterTiles = [];
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          const ch = this.char(x, z);
          const p = this.toWorld(x, z);
          let y = -0.15;
          if (ch === ',') {
            c.setHSL(0.09, 0.32, 0.34 + r() * 0.05);
          } else if (ch === 'w') {
            c.setHSL(0.58, 0.4, 0.14);
            y = -0.4;
            waterTiles.push(p);
          } else if (ch === '#') {
            c.setHSL(0.08, 0.08, 0.3);
          } else {
            c.setHSL(0.26 + r() * 0.03, 0.38, 0.27 + r() * 0.05);
          }
          m.makeTranslation(p.x, y, p.z);
          ground.setMatrixAt(i, m);
          ground.setColorAt(i, c);
          i++;
        }
      }
      this.group.add(ground);

      // Wasseroberfläche
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x3f7fb5, transparent: true, opacity: 0.75, roughness: 0.2, metalness: 0.1,
      });
      const waterGeo = new THREE.PlaneGeometry(T, T);
      this.water = [];
      waterTiles.forEach((p) => {
        const w = new THREE.Mesh(waterGeo, waterMat);
        w.rotation.x = -Math.PI / 2;
        w.position.set(p.x, -0.12, p.z);
        w.receiveShadow = true;
        this.group.add(w);
        this.water.push(w);
      });

      // Objekte auf den Feldern
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          const ch = this.char(x, z);
          const p = this.toWorld(x, z);
          if (ch === '#') this.addWall(p);
          else if (ch === 'T') this.addTree(p);
          else if (ch === 'b') this.addBarrel(p);
          else if (ch === 'f') this.addFence(p, x, z);
          else if (ch === 'r') this.addRubble(p);
        }
      }

      this.addGrassTufts();
      this.addBorderForest();
    }

    addWall(p) {
      const r = this.rand;
      const col = new THREE.Color().setHSL(0.08, 0.06, 0.42 + r() * 0.08);
      const wall = shadowed(new THREE.Mesh(new THREE.BoxGeometry(T, 2.6, T), mat(col)));
      wall.position.set(p.x, 1.3, p.z);
      this.group.add(wall);
      const cap = shadowed(new THREE.Mesh(new THREE.BoxGeometry(T * 1.04, 0.2, T * 1.04), mat(0x5b5650)));
      cap.position.set(p.x, 2.7, p.z);
      this.group.add(cap);
    }

    addTree(p) {
      const r = this.rand;
      const g = new THREE.Group();
      const trunk = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 6), mat(0x5a3d24)));
      trunk.position.y = 0.6;
      g.add(trunk);
      const green = new THREE.Color().setHSL(0.3 + r() * 0.05, 0.45, 0.2 + r() * 0.06);
      const low = shadowed(new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.0, 7), mat(green)));
      low.position.y = 2.0;
      g.add(low);
      const high = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 7), mat(green)));
      high.position.y = 2.9;
      g.add(high);
      const s = 0.85 + r() * 0.35;
      g.scale.set(s, s, s);
      g.rotation.y = r() * Math.PI;
      g.position.set(p.x + (r() - 0.5) * 0.3, 0, p.z + (r() - 0.5) * 0.3);
      this.group.add(g);
    }

    addBarrel(p) {
      const g = new THREE.Group();
      const body = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 10), mat(0x7a4f2a)));
      body.position.y = 0.55;
      g.add(body);
      [0.25, 0.85].forEach((y) => {
        const ring = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.07, 10), mat(0x3a3a3a)));
        ring.position.y = y;
        g.add(ring);
      });
      g.position.set(p.x, 0, p.z);
      g.rotation.y = this.rand() * Math.PI;
      this.group.add(g);
    }

    addFence(p, x, z) {
      const along = this.char(x, z - 1) === 'f' || (this.inside(x, z + 1) && this.char(x, z + 1) === 'f');
      const g = new THREE.Group();
      const wood = mat(0x8a6a44);
      [-T / 2 + 0.1, T / 2 - 0.1].forEach((px) => {
        const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), wood));
        post.position.set(px, 0.55, 0);
        g.add(post);
      });
      [0.4, 0.85].forEach((y) => {
        const rail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(T, 0.12, 0.08), wood));
        rail.position.set(0, y, 0);
        g.add(rail);
      });
      if (along) g.rotation.y = Math.PI / 2;
      g.position.set(p.x, 0, p.z);
      this.group.add(g);
    }

    addRubble(p) {
      const r = this.rand;
      const n = 3 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const size = 0.3 + r() * 0.3;
        const rock = shadowed(new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0),
          mat(new THREE.Color().setHSL(0.08, 0.05, 0.4 + r() * 0.1))));
        rock.position.set(p.x + (r() - 0.5) * 1.1, size * 0.6, p.z + (r() - 0.5) * 1.1);
        rock.rotation.set(r() * 3, r() * 3, r() * 3);
        this.group.add(rock);
      }
    }

    addGrassTufts() {
      const r = this.rand;
      const spots = [];
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          const ch = this.char(x, z);
          if ((ch === '.' || ch === 'S') && r() < 0.45) spots.push(this.toWorld(x, z));
        }
      }
      const tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.08, 0.35, 4), mat(0x4f7a32), spots.length * 3);
      const m = new THREE.Matrix4();
      let i = 0;
      spots.forEach((p) => {
        for (let k = 0; k < 3; k++) {
          m.makeTranslation(p.x + (r() - 0.5) * 1.6, 0.17, p.z + (r() - 0.5) * 1.6);
          tuft.setMatrixAt(i++, m);
        }
      });
      this.group.add(tuft);
    }

    // Wald rund um die Karte, damit sie nicht im Leeren schwebt
    addBorderForest() {
      const r = this.rand;
      const spots = [];
      const pad = 5;
      for (let z = -pad; z < this.h + pad; z++) {
        for (let x = -pad; x < this.w + pad; x++) {
          if (this.inside(x, z)) continue;
          if (r() < 0.55) spots.push(this.toWorld(x, z));
        }
      }
      const n = spots.length;
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 6), mat(0x4a3220), n);
      const low = new THREE.InstancedMesh(new THREE.ConeGeometry(1.0, 2.0, 7), mat(0xffffff), n);
      const high = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 1.6, 7), mat(0xffffff), n);
      [trunk, low, high].forEach((im) => { im.castShadow = true; im.receiveShadow = true; this.group.add(im); });
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      const pos = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      const c = new THREE.Color();
      spots.forEach((p, i) => {
        const s = 0.9 + r() * 0.6;
        sc.set(s, s, s);
        q.setFromAxisAngle(up, r() * Math.PI);
        const ox = p.x + (r() - 0.5) * 0.8;
        const oz = p.z + (r() - 0.5) * 0.8;
        m.compose(pos.set(ox, 0.6 * s - 0.3, oz), q, sc); trunk.setMatrixAt(i, m);
        m.compose(pos.set(ox, 2.0 * s - 0.3, oz), q, sc); low.setMatrixAt(i, m);
        m.compose(pos.set(ox, 2.9 * s - 0.3, oz), q, sc); high.setMatrixAt(i, m);
        c.setHSL(0.3 + r() * 0.05, 0.4, 0.16 + r() * 0.06);
        low.setColorAt(i, c);
        high.setColorAt(i, c);
      });
    }

    update(time) {
      this.water.forEach((w, i) => { w.position.y = -0.12 + Math.sin(time * 1.5 + i) * 0.02; });
    }
  };
})();
