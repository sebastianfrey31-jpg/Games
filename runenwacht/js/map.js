// Runenwacht – Spielkarte: Daten, 3D-Aufbau, Nebel des Krieges, zerstörbare Deckung
(function () {
  const T = RW.TILE;

  // ---------- Nebel des Krieges: Shader-Erweiterung für alle Kartenmaterialien ----------
  RW.FOW = {
    uniforms: {
      fowTex: { value: null },
      fowOrigin: { value: new THREE.Vector2() },
      fowSize: { value: new THREE.Vector2(1, 1) },
      fowOn: { value: 0 },
    },
  };

  RW.patchFow = function (mat) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, RW.FOW.uniforms);
      sh.vertexShader = 'varying vec3 vFowW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 fw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            fw = instanceMatrix * fw;
          #endif
          vFowW = (modelMatrix * fw).xyz;
        }`);
      sh.fragmentShader = 'uniform sampler2D fowTex;\nuniform vec2 fowOrigin;\nuniform vec2 fowSize;\nuniform float fowOn;\nvarying vec3 vFowW;\n' +
        sh.fragmentShader.replace('#include <tonemapping_fragment>', `
        {
          vec2 fuv = (vFowW.xz - fowOrigin) / fowSize;
          float ins = step(0.0, fuv.x) * step(fuv.x, 1.0) * step(0.0, fuv.y) * step(fuv.y, 1.0);
          float fv = texture2D(fowTex, clamp(fuv, 0.0, 1.0)).r;
          fv = mix(0.25, fv, ins);
          gl_FragColor.rgb *= mix(1.0, mix(0.32, 1.0, fv), fowOn);
        }
        #include <tonemapping_fragment>`);
    };
    mat.customProgramCacheKey = () => 'fow';
    return mat;
  };

  // Stil „Eisen und Blut“: alle Kartenfarben entsättigt und abgedunkelt
  function mat(color, opts) {
    const c = new THREE.Color(color);
    const l = (c.r + c.g + c.b) / 3;
    c.lerp(new THREE.Color(l, l, l), 0.4).multiplyScalar(0.8);
    return RW.patchFow(new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.9, flatShading: true }, opts || {})));
  }

  function shadowed(o) {
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return o;
  }

  const GROUND_CHARS = { ',': 'dirt', 'v': 'gravel', 'B': 'dirt', 'x': 'exit' };

  RW.Map = class {
    constructor(scene, mission, fx, quality) {
      const rows = mission.layout;
      this.mission = mission;
      this.theme = mission.theme;
      this.fx = fx;
      this.quality = quality || 'high';
      this.h = rows.length;
      this.w = rows[0].length;
      this.tiles = [];
      this.spawns = [];
      this.exits = [];
      rows.forEach((row, z) => {
        for (let x = 0; x < this.w; x++) {
          const ch = row[x];
          this.tiles.push(ch);
          if (ch === 'S') this.spawns.push({ x, z });
          if (ch === 'x') this.exits.push({ x, z });
        }
      });
      this.rand = RW.seededRandom(mission.id.length * 1337 + 7);
      this.group = new THREE.Group();
      this.objects = new Map();
      this.flickers = [];
      this.hazards = new Map();
      this.lavaMats = [];
      scene.add(this.group);
      this.setupFow();
      this.build();
    }

    inside(x, z) { return x >= 0 && z >= 0 && x < this.w && z < this.h; }
    char(x, z) { return this.inside(x, z) ? this.tiles[z * this.w + x] : null; }
    type(x, z) { return RW.TILE_TYPES[this.char(x, z)]; }
    walkable(x, z) { return this.inside(x, z) && this.type(x, z).walk; }
    cover(x, z) { return this.inside(x, z) ? this.type(x, z).cover : 0; }
    isExit(x, z) { return this.char(x, z) === 'x'; }

    toWorld(x, z, y) {
      return new THREE.Vector3((x - (this.w - 1) / 2) * T, (y || 0) + this.heightAt(x, z), (z - (this.h - 1) / 2) * T);
    }

    heightAt(x, z) {
      const t = this.inside(x, z) && RW.TILE_TYPES[this.tiles[z * this.w + x]];
      return t && t.height ? RW.HILL_HEIGHT : 0;
    }

    // ---------- Feuer und Rauch auf Feldern ----------
    hazard(x, z) { return this.hazards.get(z * this.w + x); }
    isFire(x, z) { const h = this.hazard(x, z); return !!(h && h.fire > 0); }
    isSmoke(x, z) { const h = this.hazard(x, z); return !!(h && h.smoke > 0); }

    setFire(x, z, turns) {
      if (!this.walkable(x, z) || this.char(x, z) === 'B') return;
      const k = z * this.w + x;
      const h = this.hazards.get(k) || {};
      h.fire = Math.max(h.fire || 0, turns);
      if (!h.fe && this.fx) h.fe = this.fx.fire(this.toWorld(x, z, 0.05), 0.55, true);
      this.hazards.set(k, h);
    }

    setSmoke(x, z, turns) {
      if (!this.inside(x, z)) return;
      const k = z * this.w + x;
      const h = this.hazards.get(k) || {};
      h.smoke = Math.max(h.smoke || 0, turns);
      if (!h.se && this.fx) h.se = this.fx.smoke(this.toWorld(x, z, 0.2));
      this.hazards.set(k, h);
    }

    // Eine Runde vergeht
    tickHazards() {
      this.hazards.forEach((h, k) => {
        if (h.fire > 0 && --h.fire === 0 && h.fe) { this.fx.removeEmitter(h.fe); h.fe = null; }
        if (h.smoke > 0 && --h.smoke === 0 && h.se) { this.fx.removeEmitter(h.se); h.se = null; }
        if (!h.fire && !h.smoke) this.hazards.delete(k);
      });
    }

    // ---------- Artefakt ----------
    addArtifact(x, z) {
      const g = new THREE.Group();
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: 0x80e0ff, emissive: 0x3aa0ff, emissiveIntensity: 1.6, roughness: 0.2, flatShading: true }));
      crystal.position.y = 1.3;
      crystal.scale.y = 1.6;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.5, 8), mat(0x6a645c, { map: RW.Tex.stone() }));
      base.position.y = 0.25;
      g.add(crystal, base);
      g.position.copy(this.toWorld(x, z));
      this.group.add(g);
      this.artifact = { g, crystal, x, z };
      this.artifactLight = this.addLight(this.toWorld(x, z, 1.4), 0x60c0ff, 6, 10, true);
    }

    placeCrates(x, z) {
      const key = z * this.w + x;
      this.tiles[key] = 'k';
      const obj = this.crates(this.toWorld(x, z));
      this.group.add(obj);
      this.objects.set(key, obj);
    }

    removeArtifact() {
      if (!this.artifact) return;
      this.group.remove(this.artifact.g);
      this.artifactLight.intensity = 0;
      this.flickers = this.flickers.filter((f) => f.l !== this.artifactLight);
      this.artifact = null;
    }

    toTile(v) {
      const x = Math.round(v.x / T + (this.w - 1) / 2);
      const z = Math.round(v.z / T + (this.h - 1) / 2);
      return this.inside(x, z) ? { x, z } : null;
    }

    get halfSize() { return { x: this.w * T / 2, z: this.h * T / 2 }; }

    // ---------- Nebel des Krieges ----------
    setupFow() {
      const n = this.w * this.h;
      this.fowData = new Uint8Array(n * 4).fill(255);
      this.fowCur = new Float32Array(n).fill(1);
      this.fowTarget = new Float32Array(n).fill(1);
      this.fowTex = new THREE.DataTexture(this.fowData, this.w, this.h, THREE.RGBAFormat);
      this.fowTex.magFilter = THREE.LinearFilter;
      this.fowTex.minFilter = THREE.LinearFilter;
      this.fowTex.needsUpdate = true;
    }

    activateFow(on) {
      const u = RW.FOW.uniforms;
      u.fowTex.value = this.fowTex;
      const o = this.toWorld(0, 0);
      u.fowOrigin.value.set(o.x - T / 2, o.z - T / 2);
      u.fowSize.value.set(this.w * T, this.h * T);
      u.fowOn.value = on ? 1 : 0;
    }

    setVisibility(vis) { this.fowTarget.set(vis); }

    updateFow(dt) {
      let changed = false;
      const k = Math.min(1, dt * 5);
      for (let i = 0; i < this.fowCur.length; i++) {
        const d = this.fowTarget[i] - this.fowCur[i];
        if (Math.abs(d) > 0.004) {
          this.fowCur[i] += d * k;
          const v = Math.round(this.fowCur[i] * 255);
          this.fowData[i * 4] = this.fowData[i * 4 + 1] = this.fowData[i * 4 + 2] = v;
          changed = true;
        }
      }
      if (changed) this.fowTex.needsUpdate = true;
    }

    // ---------- Zerstörbare Deckung ----------
    destroyTile(x, z, walls) {
      const t = this.type(x, z);
      if (!t) return false;
      const key = z * this.w + x;
      if (t.wall && walls) {
        const old = this.objects.get(key);
        if (old) this.group.remove(old);
        this.tiles[key] = 'r';
        const rb = this.rubble(this.toWorld(x, z));
        this.group.add(rb);
        this.objects.set(key, rb);
        if (this.fx) { this.fx.burst('debris', this.toWorld(x, z)); this.fx.burst('dust', this.toWorld(x, z, 0.5)); }
        return true;
      }
      if (!t.destroy) return false;
      const obj = this.objects.get(key);
      if (obj) {
        this.group.remove(obj);
        this.objects.delete(key);
      }
      this.tiles[key] = '.';
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(0.9, 10).rotateX(-Math.PI / 2),
        mat(0x1a1410, { transparent: true, opacity: 0.7 }));
      scorch.position.copy(this.toWorld(x, z, 0.02));
      scorch.receiveShadow = true;
      this.group.add(scorch);
      if (this.fx) this.fx.burst('debris', this.toWorld(x, z));
      return true;
    }

    // ---------- Aufbau ----------
    build() {
      const th = this.theme;
      const r = this.rand;

      const outer = new THREE.Mesh(new THREE.PlaneGeometry(500, 500),
        mat(new THREE.Color().setHSL(th.grass[0], th.grass[1] * 0.8, th.grass[2] * 0.55)));
      outer.rotation.x = -Math.PI / 2;
      outer.position.y = -0.32;
      outer.receiveShadow = true;
      this.group.add(outer);

      // Boden
      const ground = new THREE.InstancedMesh(new THREE.BoxGeometry(T, 0.3, T),
        mat(0xffffff, { map: RW.Tex.ground(), flatShading: false }), this.w * this.h);
      ground.receiveShadow = true;
      const m = new THREE.Matrix4();
      const c = new THREE.Color();
      let i = 0;
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          const ch = this.char(x, z);
          const kind = GROUND_CHARS[ch];
          let y = -0.15;
          if (kind === 'dirt') c.setHSL(th.dirt[0], th.dirt[1], th.dirt[2] + r() * 0.025);
          else if (kind === 'gravel') c.setHSL(th.dirt[0], th.dirt[1], th.dirt[2] + r() * 0.05);
          else if (kind === 'exit') c.setHSL(0.45, 0.3, 0.35);
          else if (ch === 'w') { c.setHSL(0.58, 0.35, 0.1); y = -0.45; }
          else if (ch === 'l') { c.setHSL(0.03, 0.5, 0.08); y = -0.4; }
          else if (ch === 'm') c.setHSL(th.grass[0] + 0.03, th.grass[1] * 0.6, th.grass[2] * 0.7);
          else if (ch === '^') c.setHSL(th.grass[0] - 0.02, th.grass[1] * 0.8, th.grass[2] + 0.05 + r() * 0.02);
          else if (ch === '#' || ch === 'H' || ch === 'c') c.setHSL(th.dirt[0], 0.1, 0.25);
          else c.setHSL(th.grass[0] + (r() - 0.5) * 0.02, th.grass[1], th.grass[2] + (r() - 0.5) * 0.03);
          const p = this.toWorld(x, z);
          if (ch === '^') {
            const H = RW.HILL_HEIGHT;
            m.makeScale(1, (H + 0.3) / 0.3, 1).setPosition(p.x, (H - 0.3) / 2, p.z);
          } else m.makeTranslation(p.x, y, p.z);
          ground.setMatrixAt(i, m);
          ground.setColorAt(i, c);
          i++;
        }
      }
      this.group.add(ground);

      // Wasser
      const wTex = RW.Tex.water().clone();
      wTex.needsUpdate = true;
      wTex.repeat.set(0.5, 0.5);
      this.waterTex = wTex;
      const waterMat = mat(th.ambient === 'fireflies' ? 0x2a3a60 : 0x4a8ab8, {
        map: wTex, transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.2, flatShading: false,
      });
      const waterGeo = new THREE.PlaneGeometry(T, T).rotateX(-Math.PI / 2);

      this.buildBuildings('H');
      this.buildBuildings('c');

      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          const ch = this.char(x, z);
          const p = this.toWorld(x, z);
          let obj = null;
          if (ch === 'w') {
            const wm = new THREE.Mesh(waterGeo, waterMat);
            wm.position.set(p.x, -0.12, p.z);
            wm.receiveShadow = true;
            this.group.add(wm);
          } else if (ch === 'l') {
            const lm = new THREE.MeshBasicMaterial({ color: 0xff5a10, toneMapped: false });
            this.lavaMats.push(lm);
            const lv = new THREE.Mesh(waterGeo, lm);
            lv.position.set(p.x, -0.2, p.z);
            this.group.add(lv);
            if (r() < 0.25) this.addLight(p.clone().setY(0.8), 0xff5a10, 3, 7, true);
          } else if (ch === 'm') {
            const pm = new THREE.Mesh(new THREE.CircleGeometry(0.5 + r() * 0.4, 9).rotateX(-Math.PI / 2), waterMat);
            pm.position.set(p.x + (r() - 0.5) * 0.6, 0.02, p.z + (r() - 0.5) * 0.6);
            this.group.add(pm);
          } else if (ch === 'O') obj = this.obelisk(p);
          else if (ch === '#') obj = this.wall(p);
          else if (ch === 'T') obj = this.tree(p, th.border === 'mixed' && r() < 0.45 ? 'broad' : 'pine');
          else if (ch === 'D') obj = this.deadTree(p);
          else if (ch === 'R') obj = this.rock(p);
          else if (ch === 'b') obj = this.barrel(p);
          else if (ch === 'k') obj = this.crates(p);
          else if (ch === 'h') obj = this.hay(p);
          else if (ch === 'f') obj = this.fence(p, x, z);
          else if (ch === 'g') obj = this.grave(p);
          else if (ch === 'r') obj = this.rubble(p);
          else if (ch === 'F') obj = this.brazier(p);
          else if (ch === 'B') obj = this.bridge(p, x, z);
          else if (ch === 'P') obj = this.palisade(p, x, z);
          else if (ch === 'Z') obj = this.tent(p);
          if (obj) {
            this.group.add(obj);
            this.objects.set(z * this.w + x, obj);
          }
        }
      }

      if (this.exits.length) this.buildExit();
      (this.mission.fires || []).forEach((f) => this.addFire(this.toWorld(f.x, f.z, f.h), f.s, true));
      this.scatter();
      this.borderForest();
      this.buildGrid();
    }

    addLight(p, color, intensity, dist, flicker) {
      const l = new THREE.PointLight(color, intensity, dist || 14, 1.6);
      l.position.copy(p);
      this.group.add(l);
      if (flicker) this.flickers.push({ l, base: intensity, seed: Math.random() * 10 });
      return l;
    }

    addFire(p, s, smoke) {
      if (this.fx) this.fx.fire(p, s, smoke);
      this.addLight(p.clone().setY(p.y + 0.6), 0xff8a3a, 6 * s, 16 * s, true);
    }

    // Zusammenhängende Flächen eines Zeichens finden (Gebäude)
    buildBuildings(ch) {
      const seen = new Set();
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          if (this.char(x, z) !== ch || seen.has(z * this.w + x)) continue;
          let x0 = x, x1 = x, z0 = z, z1 = z;
          const stack = [[x, z]];
          seen.add(z * this.w + x);
          while (stack.length) {
            const [cx, cz] = stack.pop();
            x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); z0 = Math.min(z0, cz); z1 = Math.max(z1, cz);
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
              const nx = cx + dx, nz = cz + dz;
              if (this.char(nx, nz) === ch && !seen.has(nz * this.w + nx)) {
                seen.add(nz * this.w + nx);
                stack.push([nx, nz]);
              }
            });
          }
          if (ch === 'H') this.house(x0, x1, z0, z1);
          else this.crypt(x0, x1, z0, z1);
        }
      }
    }

    house(x0, x1, z0, z1) {
      const r = this.rand;
      const a = this.toWorld(x0, z0);
      const b = this.toWorld(x1, z1);
      const W = (x1 - x0 + 1) * T - 0.15;
      const D = (z1 - z0 + 1) * T - 0.15;
      const H = 2.9;
      const g = new THREE.Group();
      const tex = RW.Tex.timber().clone();
      tex.needsUpdate = true;
      tex.repeat.set(Math.max(1, Math.round(Math.max(W, D) / 2.6)), 1);
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mat(0xffffff, { map: tex, flatShading: false }));
      body.position.y = H / 2;
      g.add(body);
      const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.45, D + 0.12), mat(0x8a847a, { map: RW.Tex.stone() }));
      base.position.y = 0.22;
      g.add(base);

      const alongX = W >= D;
      const L = alongX ? W : D;
      const S = alongX ? D : W;
      const rh = S * 0.42;
      const shape = new THREE.Shape();
      shape.moveTo(-S / 2 - 0.35, 0);
      shape.lineTo(S / 2 + 0.35, 0);
      shape.lineTo(0, rh);
      shape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: L + 0.5, bevelEnabled: false });
      roofGeo.translate(0, 0, -(L + 0.5) / 2);
      const roofTex = RW.Tex.roof().clone();
      roofTex.needsUpdate = true;
      roofTex.repeat.set(0.35, 0.35);
      const roof = new THREE.Mesh(roofGeo, mat(0xffffff, { map: roofTex }));
      roof.position.y = H;
      if (alongX) roof.rotation.y = Math.PI / 2;
      g.add(roof);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), mat(0x7a6a60, { map: RW.Tex.stone() }));
      chimney.position.set(alongX ? L * 0.25 : S * 0.18, H + rh * 0.7, alongX ? S * 0.18 : L * 0.25);
      g.add(chimney);

      // Fenster (warm leuchtend) und Tür
      const winMat = new THREE.MeshStandardMaterial({ color: 0x3a2410, emissive: 0xffa040, emissiveIntensity: 1.6 });
      const doorMat = mat(0x5a3a24, { map: RW.Tex.wood() });
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([sx, sz], si) => {
        const faceLen = sx ? D : W;
        const off = sx ? W / 2 : D / 2;
        const n = Math.max(1, Math.floor(faceLen / 2.2));
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n - 0.5;
          const isDoor = si === 0 && k === Math.floor(n / 2);
          const piece = isDoor
            ? new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.08), doorMat)
            : new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.06), r() < 0.75 ? winMat : doorMat);
          const along = t * faceLen;
          piece.position.set(sx ? sx * (off + 0.03) : along, isDoor ? 0.85 : 1.75, sz ? sz * (off + 0.03) : along);
          if (sx) piece.rotation.y = Math.PI / 2;
          g.add(piece);
        }
      });
      g.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
      this.group.add(shadowed(g));
    }

    crypt(x0, x1, z0, z1) {
      const a = this.toWorld(x0, z0);
      const b = this.toWorld(x1, z1);
      const W = (x1 - x0 + 1) * T - 0.1;
      const D = (z1 - z0 + 1) * T - 0.1;
      const H = 3.4;
      const g = new THREE.Group();
      const stoneTex = RW.Tex.stone().clone();
      stoneTex.needsUpdate = true;
      stoneTex.repeat.set(2, 1);
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mat(0x9a94a4, { map: stoneTex, flatShading: false }));
      body.position.y = H / 2;
      g.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.72, 2.6, 4), mat(0x4a4654, { map: RW.Tex.stone() }));
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(W / Math.max(W, D), 1, D / Math.max(W, D));
      roof.position.y = H + 1.3;
      g.add(roof);
      [-1, 1].forEach((s) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, H, 8), mat(0xaaa4b4));
        pillar.position.set(s * 1.1, H / 2, D / 2 + 0.25);
        g.add(pillar);
      });
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x100818, emissive: 0x7a30ff, emissiveIntensity: 0.8 }));
      door.position.set(0, 1.15, D / 2 + 0.03);
      g.add(door);
      const rune = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xc080ff, toneMapped: false }));
      rune.position.set(0, H - 0.6, D / 2 + 0.06);
      g.add(rune);
      g.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
      this.group.add(shadowed(g));
      this.addLight(new THREE.Vector3(g.position.x, 2, g.position.z + D / 2 + 1.5), 0xa060ff, 8, 14, true);
    }

    wall(p) {
      const r = this.rand;
      const g = new THREE.Group();
      const tex = RW.Tex.stone();
      const h = 2.2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(T, h, T),
        mat(new THREE.Color().setHSL(0.08, 0.05, 0.62 + r() * 0.1), { map: tex, flatShading: false }));
      body.position.y = h / 2;
      g.add(body);
      for (let k = 0; k < 4; k++) {
        if (r() < 0.35) continue;
        const cr = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, 0.42), mat(0x9a948c, { map: tex }));
        cr.position.set((k % 2 ? 0.5 : -0.5), h + 0.17, (k < 2 ? 0.5 : -0.5));
        g.add(cr);
      }
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    tree(p, kind) {
      const r = this.rand;
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 1.6, 7), mat(0x4e3522));
      trunk.position.y = 0.8;
      g.add(trunk);
      const green = new THREE.Color().setHSL(this.theme.grass[0] + 0.04 + r() * 0.05, 0.45, 0.16 + r() * 0.07);
      if (kind === 'broad') {
        for (let k = 0; k < 3; k++) {
          const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + r() * 0.4, 0), mat(green));
          f.position.set((r() - 0.5) * 0.8, 2.1 + k * 0.55, (r() - 0.5) * 0.8);
          g.add(f);
        }
      } else {
        [[1.15, 1.8, 1.9], [0.9, 1.5, 2.8], [0.6, 1.2, 3.6]].forEach(([rad, hh, y]) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, hh, 8), mat(green));
          cone.position.y = y;
          g.add(cone);
        });
      }
      g.scale.setScalar(0.85 + r() * 0.35);
      g.rotation.y = r() * Math.PI * 2;
      g.position.set(p.x + (r() - 0.5) * 0.3, 0, p.z + (r() - 0.5) * 0.3);
      return shadowed(g);
    }

    deadTree(p) {
      const r = this.rand;
      const g = new THREE.Group();
      const bark = mat(0x3a3028);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 3.2, 6), bark);
      trunk.position.y = 1.6;
      trunk.rotation.z = (r() - 0.5) * 0.2;
      g.add(trunk);
      for (let k = 0; k < 4; k++) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.1, 1.4, 5), bark);
        const a = r() * Math.PI * 2;
        br.position.set(Math.cos(a) * 0.4, 1.8 + k * 0.4, Math.sin(a) * 0.4);
        br.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
        g.add(br);
      }
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    rock(p) {
      const r = this.rand;
      const g = new THREE.Group();
      const col = new THREE.Color().setHSL(0.1, 0.05, 0.42 + r() * 0.1);
      for (let k = 0; k < 3; k++) {
        const s = 0.6 + r() * 0.5 - k * 0.12;
        const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(col));
        rk.position.set((r() - 0.5) * 0.8, s * 0.7 + k * 0.35, (r() - 0.5) * 0.8);
        rk.rotation.set(r() * 3, r() * 3, r() * 3);
        rk.scale.y = 1.2;
        g.add(rk);
      }
      if (this.theme.border !== 'dead') {
        const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), mat(0x4a6a2a));
        moss.position.y = 1.5;
        moss.scale.set(1.3, 0.35, 1.3);
        g.add(moss);
      }
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    barrel(p) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.1, 12), mat(0xd09a60, { map: RW.Tex.wood(), flatShading: false }));
      body.position.y = 0.55;
      g.add(body);
      [0.2, 0.9].forEach((y) => {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.07, 12), mat(0x2e2e2e, { metalness: 0.5, roughness: 0.5 }));
        ring.position.y = y;
        g.add(ring);
      });
      const b2 = body.clone();
      b2.position.set(0.55, 0.45, 0.35);
      b2.scale.setScalar(0.8);
      g.add(b2);
      g.position.set(p.x - 0.15, 0, p.z - 0.1);
      g.rotation.y = this.rand() * Math.PI;
      return shadowed(g);
    }

    crates(p) {
      const r = this.rand;
      const g = new THREE.Group();
      const m = mat(0xf0d0a0, { map: RW.Tex.wood() });
      [[0, 0.42, 0, 0.85], [0.5, 0.35, 0.45, 0.7], [0.1, 1.15, 0.05, 0.6]].forEach(([x, y, z, s]) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), m);
        b.position.set(x - 0.2, y, z - 0.2);
        b.rotation.y = r() * 0.6;
        g.add(b);
      });
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    hay(p) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.3, 14), mat(0xc8a24a));
      b.rotation.z = Math.PI / 2;
      b.position.y = 0.55;
      g.add(b);
      [-0.35, 0.35].forEach((x) => {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.06, 14), mat(0x8a6a2a));
        band.rotation.z = Math.PI / 2;
        band.position.set(x, 0.55, 0);
        g.add(band);
      });
      g.position.set(p.x, 0, p.z);
      g.rotation.y = this.rand() * Math.PI;
      return shadowed(g);
    }

    fence(p, x, z) {
      const along = this.char(x, z - 1) === 'f' || this.char(x, z + 1) === 'f';
      const g = new THREE.Group();
      const iron = this.theme.border === 'dead';
      const m = iron ? mat(0x2a2a30, { metalness: 0.6, roughness: 0.4 }) : mat(0x9a7a54, { map: RW.Tex.wood() });
      if (iron) {
        for (let k = 0; k < 7; k++) {
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 5), m);
          bar.position.set(-T / 2 + 0.15 + k * 0.28, 0.6, 0);
          g.add(bar);
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 5), m);
          tip.position.set(bar.position.x, 1.25, 0);
          g.add(tip);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(T, 0.06, 0.06), m);
        rail.position.y = 0.95;
        g.add(rail);
      } else {
        [-T / 2 + 0.1, 0, T / 2 - 0.1].forEach((px) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), m);
          post.position.set(px, 0.57, 0);
          g.add(post);
        });
        [0.4, 0.85].forEach((y) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(T, 0.12, 0.08), m);
          rail.position.set(0, y, 0);
          g.add(rail);
        });
      }
      if (along) g.rotation.y = Math.PI / 2;
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    grave(p) {
      const r = this.rand;
      const g = new THREE.Group();
      const stoneM = mat(new THREE.Color().setHSL(0.65, 0.05, 0.55 + r() * 0.12));
      if (r() < 0.3) {
        const v = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.2, 0.16), stoneM);
        v.position.y = 0.6;
        const hz = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.16), stoneM);
        hz.position.y = 0.85;
        g.add(v, hz);
      } else {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.8, 0.18), stoneM);
        slab.position.y = 0.4;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.18, 12, 1, false, 0, Math.PI), stoneM);
        top.rotation.set(Math.PI / 2, Math.PI / 2, 0);
        top.position.y = 0.8;
        g.add(slab, top);
      }
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), mat(0x2a2420));
      mound.scale.set(0.8, 0.18, 1.3);
      mound.position.set(0, 0.02, 0.75);
      g.add(mound);
      g.rotation.set((r() - 0.5) * 0.15, (r() - 0.5) * 0.3, (r() - 0.5) * 0.15);
      g.position.set(p.x, 0, p.z - 0.3);
      return shadowed(g);
    }

    obelisk(p) {
      const g = new THREE.Group();
      const tex = RW.Tex.stone();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 3.2, 4), mat(0x3a3640, { map: tex }));
      body.position.y = 1.6;
      body.rotation.y = Math.PI / 4;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.6, 4), mat(0x2a2630));
      tip.position.y = 3.5;
      tip.rotation.y = Math.PI / 4;
      const glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.2), new THREE.MeshBasicMaterial({ color: 0xc0181f, toneMapped: false, transparent: true, opacity: 0.8 }));
      glyph.position.set(0, 1.8, 0.42);
      g.add(body, tip, glyph);
      g.position.set(p.x, p.y, p.z);
      return shadowed(g);
    }

    rubble(p) {
      const r = this.rand;
      const g = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const s = 0.25 + r() * 0.3;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(new THREE.Color().setHSL(0.08, 0.05, 0.4 + r() * 0.12)));
        rock.position.set((r() - 0.5) * 1.2, s * 0.6, (r() - 0.5) * 1.2);
        rock.rotation.set(r() * 3, r() * 3, r() * 3);
        g.add(rock);
      }
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    brazier(p) {
      const g = new THREE.Group();
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.9, 8), mat(0x7a7470, { map: RW.Tex.stone() }));
      pillar.position.y = 0.45;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.35, 0.35, 10), mat(0x3a3430, { metalness: 0.5, roughness: 0.5 }));
      bowl.position.y = 1.05;
      const coals = new THREE.Mesh(new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xff6a20, toneMapped: false }));
      coals.position.y = 1.2;
      g.add(pillar, bowl, coals);
      g.position.set(p.x, 0, p.z);
      this.addFire(new THREE.Vector3(p.x, 1.25, p.z), 0.7, false);
      return shadowed(g);
    }

    palisade(p, x, z) {
      const r = this.rand;
      const g = new THREE.Group();
      const horiz = this.char(x - 1, z) === 'P' || this.char(x + 1, z) === 'P';
      const vert = this.char(x, z - 1) === 'P' || this.char(x, z + 1) === 'P';
      const logMat = mat(0x6a4a2e, { map: RW.Tex.wood() });
      const tipMat = mat(0x8a6a48);
      const place = (ax, az) => {
        const h = 2.6 + r() * 0.5;
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, h, 7), logMat);
        log.position.set(ax, h / 2, az);
        log.rotation.z = (r() - 0.5) * 0.06;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.45, 7), tipMat);
        tip.position.set(ax, h + 0.22, az);
        g.add(log, tip);
      };
      const n = 5;
      for (let k = 0; k < n; k++) {
        const t = -T / 2 + 0.2 + k * (T - 0.4) / (n - 1);
        if (horiz || !vert) place(t, 0);
        if (vert && (!horiz || k !== 2)) place(0, t);
      }
      const band = new THREE.Mesh(new THREE.BoxGeometry(horiz ? T : 0.46, 0.12, horiz ? 0.46 : T), mat(0x3a2a1a));
      band.position.y = 1.6;
      g.add(band);
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    tent(p) {
      const r = this.rand;
      const g = new THREE.Group();
      const cloth = mat(r() < 0.5 ? 0x8a6a4a : 0x6a5038);
      const body = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 6), cloth);
      body.position.y = 1.1;
      const flap = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.0), mat(0x1a1410, { side: THREE.DoubleSide }));
      flap.position.set(0, 0.5, 0.98);
      flap.rotation.x = -0.45;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), mat(0x3a2a1a));
      pole.position.y = 2.5;
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), mat(0x8a1a14, { side: THREE.DoubleSide }));
      banner.position.set(0.26, 2.75, 0);
      g.add(body, flap, pole, banner);
      g.rotation.y = r() * Math.PI * 2;
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    bridge(p, x, z) {
      const g = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(T, 0.2, T), mat(0xaa8460, { map: RW.Tex.wood() }));
      deck.position.y = -0.02;
      g.add(deck);
      const side = this.char(x - 1, z) === 'w' ? -1 : this.char(x + 1, z) === 'w' ? 1 : 0;
      if (side) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, T), mat(0x6a4a2a));
        rail.position.set(side * (T / 2 - 0.08), 0.85, 0);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), mat(0x6a4a2a));
        post.position.set(side * (T / 2 - 0.08), 0.42, -T / 2 + 0.1);
        g.add(rail, post);
      }
      g.position.set(p.x, 0, p.z);
      return shadowed(g);
    }

    buildExit() {
      const pts = this.exits.map((e) => this.toWorld(e.x, e.z));
      const c = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length);
      const runeMat = new THREE.MeshBasicMaterial({ map: RW.Tex.rune(), transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, color: 0x80ffe0 });
      this.exitMat = runeMat;
      pts.forEach((p) => {
        const rune = new THREE.Mesh(new THREE.PlaneGeometry(T * 0.95, T * 0.95).rotateX(-Math.PI / 2), runeMat);
        rune.position.set(p.x, 0.04, p.z);
        this.group.add(rune);
      });
      if (this.fx) this.fx.beacon(c);
      this.addLight(c.clone().setY(1.5), 0x60ffd0, 10, 18, true);
    }

    // Kleinkram: Grasbüschel, Blumen, Kerzen
    scatter() {
      const r = this.rand;
      const th = this.theme;
      const grassSpots = [];
      const flowerSpots = [];
      const candleSpots = [];
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          const ch = this.char(x, z);
          const p = this.toWorld(x, z);
          if (ch === '.' || ch === 'S') {
            for (let k = 0; k < 4; k++) if (r() < 0.6) grassSpots.push([p.x + (r() - 0.5) * 1.8, p.z + (r() - 0.5) * 1.8, 0.7 + r() * 0.8]);
            if (th.border !== 'dead' && r() < 0.25) flowerSpots.push([p.x + (r() - 0.5) * 1.6, p.z + (r() - 0.5) * 1.6]);
          }
          if (ch === 'g' && r() < 0.6) candleSpots.push([p.x + (r() - 0.5) * 0.8, p.z + 0.5]);
        }
      }
      const grassCol = new THREE.Color().setHSL(th.grass[0] + 0.02, th.grass[1] + 0.1, th.grass[2] + 0.06);
      const blade = new THREE.ConeGeometry(0.07, 0.45, 3);
      blade.translate(0, 0.22, 0);
      const tuft = new THREE.InstancedMesh(blade, mat(grassCol), grassSpots.length * 3);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const v = new THREE.Vector3();
      const s = new THREE.Vector3();
      let i = 0;
      grassSpots.forEach(([x, z, sc]) => {
        for (let k = 0; k < 3; k++) {
          e.set((r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6);
          q.setFromEuler(e);
          m.compose(v.set(x + (r() - 0.5) * 0.15, 0, z + (r() - 0.5) * 0.15), q, s.set(sc, sc, sc));
          tuft.setMatrixAt(i++, m);
        }
      });
      tuft.receiveShadow = true;
      this.group.add(tuft);

      if (flowerSpots.length) {
        const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 5, 4), mat(0xffffff, { flatShading: false }), flowerSpots.length);
        const cols = [0xf0e070, 0xe07090, 0xa0a0ff, 0xffffff];
        const c = new THREE.Color();
        flowerSpots.forEach(([x, z], k) => {
          m.makeTranslation(x, 0.3, z);
          fl.setMatrixAt(k, m);
          fl.setColorAt(k, c.setHex(cols[k % cols.length]));
        });
        this.group.add(fl);
      }
      if (candleSpots.length) {
        const cm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), mat(0xe8e0c8), candleSpots.length);
        const flame = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4),
          new THREE.MeshBasicMaterial({ color: 0xffc060, toneMapped: false }), candleSpots.length);
        candleSpots.forEach(([x, z], k) => {
          m.makeTranslation(x, 0.11, z);
          cm.setMatrixAt(k, m);
          m.makeTranslation(x, 0.27, z);
          flame.setMatrixAt(k, m);
        });
        this.group.add(cm, flame);
      }
    }

    // Wald rund um die Karte
    borderForest() {
      const r = this.rand;
      const kind = this.theme.border;
      const spots = [];
      const pad = 7;
      for (let z = -pad; z < this.h + pad; z++) {
        for (let x = -pad; x < this.w + pad; x++) {
          if (this.inside(x, z)) continue;
          const dist = Math.max(-x, x - this.w + 1, -z, z - this.h + 1);
          if (r() < (dist <= 1 ? 0.12 : dist <= 2 ? 0.35 : 0.75)) spots.push(this.toWorld(x, z));
        }
      }
      const n = spots.length;
      const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 1.6, 6);
      trunkGeo.translate(0, 0.8, 0);
      const trunk = new THREE.InstancedMesh(trunkGeo, mat(kind === 'dead' ? 0x2a2420 : 0x4a3220), n);
      let top1;
      let top2;
      if (kind === 'dead') {
        const g1 = new THREE.ConeGeometry(0.5, 3.5, 5); g1.translate(0, 2.8, 0);
        top1 = new THREE.InstancedMesh(g1, mat(0x2a2624), n);
      } else {
        const g1 = new THREE.ConeGeometry(1.2, 2.2, 7); g1.translate(0, 2.2, 0);
        const g2 = new THREE.ConeGeometry(0.85, 1.8, 7); g2.translate(0, 3.3, 0);
        top1 = new THREE.InstancedMesh(g1, mat(0xffffff), n);
        top2 = new THREE.InstancedMesh(g2, mat(0xffffff), n);
      }
      const all = [trunk, top1, top2].filter(Boolean);
      all.forEach((im) => { im.castShadow = this.quality === 'high'; im.receiveShadow = true; this.group.add(im); });
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      const pos = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      const c = new THREE.Color();
      spots.forEach((p, i) => {
        const s = 0.9 + r() * 0.8;
        sc.set(s, s, s);
        q.setFromAxisAngle(up, r() * Math.PI * 2);
        m.compose(pos.set(p.x + (r() - 0.5) * 1.2, -0.3, p.z + (r() - 0.5) * 1.2), q, sc);
        all.forEach((im) => im.setMatrixAt(i, m));
        if (top2) {
          c.setHSL(this.theme.grass[0] + 0.05 + r() * 0.05, 0.4, 0.13 + r() * 0.07);
          top1.setColorAt(i, c);
          top2.setColorAt(i, c);
        }
      });
    }

    // Dezentes Raster auf begehbaren Feldern
    buildGrid() {
      const pts = [];
      const hs = T / 2 - 0.02;
      for (let z = 0; z < this.h; z++) {
        for (let x = 0; x < this.w; x++) {
          if (!this.walkable(x, z)) continue;
          const p = this.toWorld(x, z, 0.025);
          pts.push(p.x - hs, p.y, p.z - hs, p.x + hs, p.y, p.z - hs);
          pts.push(p.x - hs, p.y, p.z - hs, p.x - hs, p.y, p.z + hs);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.grid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false }));
      this.group.add(this.grid);
    }

    update(dt, time) {
      if (this.waterTex) {
        this.waterTex.offset.x = time * 0.03;
        this.waterTex.offset.y = Math.sin(time * 0.3) * 0.05;
      }
      this.flickers.forEach((f) => {
        f.l.intensity = f.base * (0.8 + Math.sin(time * 9 + f.seed) * 0.08 + Math.sin(time * 23 + f.seed * 2) * 0.07 + Math.random() * 0.06);
      });
      if (this.exitMat) this.exitMat.opacity = 0.65 + Math.sin(time * 2) * 0.3;
      this.lavaMats.forEach((lm) => lm.color.setHSL(0.04 + Math.sin(time * 0.8) * 0.01, 1, 0.42 + Math.sin(time * 1.7) * 0.05));
      if (this.artifact) {
        this.artifact.crystal.rotation.y = time;
        this.artifact.crystal.position.y = 1.3 + Math.sin(time * 2) * 0.12;
      }
      this.updateFow(dt);
    }
  };
})();
