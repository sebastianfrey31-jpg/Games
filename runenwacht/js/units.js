// Runenwacht – Einheiten (Low-Poly-Figuren aus einfachen Formen)
(function () {
  function mat(color, opts) {
    return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, flatShading: true }, opts || {}));
  }

  function part(geo, material, x, y, z) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  const METAL = mat(0xb9c2cc, { roughness: 0.35, metalness: 0.6 });
  const WOOD = mat(0x6b4a2b);
  const SKIN = mat(0xe0b48f);
  const GOLD = mat(0xe5c35a, { roughness: 0.3, metalness: 0.7, emissive: 0x3a2a00 });

  // Vorne ist +z im lokalen Koordinatensystem
  RW.buildHeroMesh = function (cls) {
    const info = RW.CLASSES[cls];
    const g = new THREE.Group();
    const body = mat(info.color);

    g.add(part(new THREE.CapsuleGeometry(0.32, 0.7, 4, 8), body, 0, 0.75, 0));
    g.add(part(new THREE.SphereGeometry(0.24, 12, 8), SKIN, 0, 1.45, 0));

    if (cls === 'knight') {
      const helm = part(new THREE.SphereGeometry(0.27, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.8), METAL, 0, 1.47, 0);
      g.add(helm);
      g.add(part(new THREE.BoxGeometry(0.1, 0.75, 0.6), mat(0x2f4f8a), -0.42, 0.85, 0.1));
      const sword = part(new THREE.BoxGeometry(0.07, 0.95, 0.13), METAL, 0.42, 0.95, 0.25);
      sword.rotation.x = 0.35;
      g.add(sword);
    } else if (cls === 'archer') {
      const hood = part(new THREE.ConeGeometry(0.3, 0.45, 8), mat(0x2f5a2a), 0, 1.7, -0.02);
      g.add(hood);
      const bow = part(new THREE.TorusGeometry(0.5, 0.035, 6, 14, Math.PI), WOOD, -0.42, 0.95, 0.1);
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
      g.add(bow);
      const quiver = part(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8), WOOD, 0.1, 1.05, -0.32);
      quiver.rotation.x = -0.3;
      g.add(quiver);
    } else if (cls === 'mage') {
      g.add(part(new THREE.ConeGeometry(0.32, 0.7, 8), mat(0x4b2a7a), 0, 1.85, 0));
      g.add(part(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 6), WOOD, 0.45, 0.9, 0.1));
      g.add(part(new THREE.SphereGeometry(0.12, 10, 8),
        mat(0x7fe8ff, { emissive: 0x2aa8d0, emissiveIntensity: 1.2 }), 0.45, 1.85, 0.1));
    } else if (cls === 'priest') {
      g.add(part(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6), WOOD, 0.45, 0.85, 0.1));
      const ring = part(new THREE.TorusGeometry(0.13, 0.03, 6, 14), GOLD, 0.45, 1.8, 0.1);
      g.add(ring);
      const halo = part(new THREE.TorusGeometry(0.2, 0.022, 6, 18), GOLD, 0, 1.82, 0);
      halo.rotation.x = Math.PI / 2;
      halo.castShadow = false;
      g.add(halo);
    }
    return g;
  };

  RW.Unit = class {
    constructor(def, map, scene, x, z) {
      this.name = def.name;
      this.cls = def.cls;
      this.info = RW.CLASSES[def.cls];
      this.maxHp = this.info.hp;
      this.hp = this.maxHp;
      this.ap = 2;
      this.x = x;
      this.z = z;
      this.map = map;
      this.mesh = RW.buildHeroMesh(def.cls);
      this.mesh.position.copy(map.toWorld(x, z));
      this.mesh.rotation.y = Math.PI; // Blick Richtung Norden
      this.phase = Math.random() * 6;
      this.path = null;
      scene.add(this.mesh);
    }

    get mobility() { return this.info.mobility; }
    get moving() { return !!this.path; }

    startMove(path, onDone) {
      this.path = path.slice();
      this.onDone = onDone;
    }

    update(dt, time) {
      const speed = 6.5;
      if (this.path) {
        const next = this.path[0];
        const target = this.map.toWorld(next.x, next.z);
        const pos = this.mesh.position;
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const len = Math.hypot(dx, dz);
        const step = speed * dt;
        if (len > 0.001) {
          const want = Math.atan2(dx, dz);
          let diff = want - this.mesh.rotation.y;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          this.mesh.rotation.y += diff * Math.min(1, dt * 14);
        }
        if (len <= step) {
          pos.x = target.x;
          pos.z = target.z;
          this.x = next.x;
          this.z = next.z;
          this.path.shift();
          if (!this.path.length) {
            this.path = null;
            pos.y = 0;
            const cb = this.onDone;
            this.onDone = null;
            if (cb) cb();
          }
        } else {
          pos.x += (dx / len) * step;
          pos.z += (dz / len) * step;
          pos.y = Math.abs(Math.sin(time * 14)) * 0.08; // kleines Hüpfen beim Laufen
        }
      } else {
        // leichtes Atmen im Stand
        const s = 1 + Math.sin(time * 2 + this.phase) * 0.015;
        this.mesh.scale.set(1, s, 1);
      }
    }
  };
})();
