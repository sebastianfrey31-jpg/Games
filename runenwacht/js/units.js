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
  const RUST = mat(0x7a5a44, { roughness: 0.6, metalness: 0.4 });
  const WOOD = mat(0x6b4a2b);
  const SKIN = mat(0xe0b48f);
  const GOLD = mat(0xe5c35a, { roughness: 0.3, metalness: 0.7, emissive: 0x3a2a00 });
  const EYE = mat(0xff3b2f, { emissive: 0xff2a1a, emissiveIntensity: 1.5 });

  // Vorne ist +z im lokalen Koordinatensystem
  function buildHero(cls) {
    const info = RW.CLASSES[cls];
    const g = new THREE.Group();
    const body = mat(info.color);

    g.add(part(new THREE.CapsuleGeometry(0.32, 0.7, 4, 8), body, 0, 0.75, 0));
    g.add(part(new THREE.SphereGeometry(0.24, 12, 8), SKIN, 0, 1.45, 0));

    if (cls === 'knight') {
      g.add(part(new THREE.SphereGeometry(0.27, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.8), METAL, 0, 1.47, 0));
      g.add(part(new THREE.BoxGeometry(0.1, 0.75, 0.6), mat(0x2f4f8a), -0.42, 0.85, 0.1));
      const sword = part(new THREE.BoxGeometry(0.07, 0.95, 0.13), METAL, 0.42, 0.95, 0.25);
      sword.rotation.x = 0.35;
      g.add(sword);
    } else if (cls === 'archer') {
      g.add(part(new THREE.ConeGeometry(0.3, 0.45, 8), mat(0x2f5a2a), 0, 1.7, -0.02));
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
      g.add(part(new THREE.TorusGeometry(0.13, 0.03, 6, 14), GOLD, 0.45, 1.8, 0.1));
      const halo = part(new THREE.TorusGeometry(0.2, 0.022, 6, 18), GOLD, 0, 1.82, 0);
      halo.rotation.x = Math.PI / 2;
      halo.castShadow = false;
      g.add(halo);
    }
    return g;
  }

  function buildEnemy(cls) {
    const info = RW.ENEMY_TYPES[cls];
    const g = new THREE.Group();
    if (cls === 'skeleton') {
      const bone = mat(info.color);
      [-0.12, 0.12].forEach((x) => g.add(part(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), bone, x, 0.35, 0)));
      g.add(part(new THREE.BoxGeometry(0.34, 0.12, 0.18), bone, 0, 0.72, 0));
      g.add(part(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 6), bone, 0, 0.9, 0));
      g.add(part(new THREE.CylinderGeometry(0.24, 0.17, 0.45, 7), bone, 0, 1.12, 0));
      [-0.3, 0.3].forEach((x) => g.add(part(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), bone, x, 1.0, 0.05)));
      g.add(part(new THREE.SphereGeometry(0.2, 10, 8), bone, 0, 1.52, 0));
      [-0.08, 0.08].forEach((x) => g.add(part(new THREE.SphereGeometry(0.04, 6, 4), EYE, x, 1.55, 0.17)));
      const sword = part(new THREE.BoxGeometry(0.06, 0.85, 0.12), RUST, 0.32, 0.85, 0.25);
      sword.rotation.x = 0.4;
      g.add(sword);
    } else if (cls === 'orc') {
      const skin = mat(info.color);
      g.add(part(new THREE.CapsuleGeometry(0.42, 0.65, 4, 8), mat(0x4a3a2a), 0, 0.82, 0));
      g.add(part(new THREE.SphereGeometry(0.29, 10, 8), skin, 0, 1.6, 0.03));
      [-0.1, 0.1].forEach((x) => {
        const tusk = part(new THREE.ConeGeometry(0.04, 0.14, 5), mat(0xf0ead6), x, 1.5, 0.27);
        tusk.rotation.x = -0.3;
        g.add(tusk);
      });
      [-0.5, 0.5].forEach((x) => g.add(part(new THREE.SphereGeometry(0.16, 8, 6), skin, x, 1.22, 0)));
      g.add(part(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), WOOD, 0.55, 0.85, 0.2));
      g.add(part(new THREE.BoxGeometry(0.06, 0.4, 0.35), METAL, 0.55, 1.3, 0.32));
      g.scale.setScalar(1.08);
    } else if (cls === 'goblin') {
      const skin = mat(info.color);
      g.add(part(new THREE.CapsuleGeometry(0.26, 0.5, 4, 8), mat(0x5a4632), 0, 0.6, 0));
      g.add(part(new THREE.SphereGeometry(0.24, 10, 8), skin, 0, 1.2, 0.02));
      [-1, 1].forEach((s) => {
        const ear = part(new THREE.ConeGeometry(0.08, 0.35, 5), skin, s * 0.3, 1.25, 0);
        ear.rotation.z = -s * Math.PI / 2.4;
        g.add(ear);
      });
      [-0.08, 0.08].forEach((x) => g.add(part(new THREE.SphereGeometry(0.035, 6, 4), mat(0xffe14a, { emissive: 0x806000 }), x, 1.24, 0.21)));
      const bow = part(new THREE.TorusGeometry(0.4, 0.03, 6, 12, Math.PI), WOOD, -0.35, 0.75, 0.1);
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
      g.add(bow);
      g.scale.setScalar(0.9);
    }
    return g;
  }

  RW.Unit = class {
    constructor(def, map, scene, x, z, side) {
      this.side = side || 'hero';
      this.name = def.name;
      this.cls = def.cls;
      this.info = this.side === 'hero' ? RW.CLASSES[def.cls] : RW.ENEMY_TYPES[def.cls];
      this.maxHp = this.info.hp;
      this.hp = this.maxHp;
      this.ap = 2;
      this.x = x;
      this.z = z;
      this.map = map;
      this.scene = scene;
      this.dead = false;
      this.hunkered = false;
      this.mesh = this.side === 'hero' ? buildHero(def.cls) : buildEnemy(def.cls);
      this.mesh.position.copy(map.toWorld(x, z));
      this.mesh.rotation.y = this.side === 'hero' ? Math.PI : 0;
      this.baseScale = this.mesh.scale.x;
      this.phase = Math.random() * 6;
      this.path = null;
      this.anim = null;
      scene.add(this.mesh);
    }

    get mobility() { return this.info.mobility; }
    get attack() { return this.info.attack; }
    get moving() { return !!this.path; }
    get headPos() { return this.mesh.position.clone().setY(2.25 * this.baseScale); }

    startMove(path, onDone) {
      this.path = path.slice();
      this.onDone = onDone;
    }

    faceTo(x, z) {
      const p = this.map.toWorld(x, z);
      this.mesh.rotation.y = Math.atan2(p.x - this.mesh.position.x, p.z - this.mesh.position.z);
    }

    // Kurzer Ausfallschritt Richtung Ziel (Nahkampf), onHit in der Mitte
    lunge(target, onHit) {
      this.anim = { type: 'lunge', t: 0, from: this.mesh.position.clone(), to: target.mesh.position.clone(), onHit, hit: false };
    }

    flinch() { this.anim = { type: 'flinch', t: 0 }; }

    die(onGone) {
      this.dead = true;
      this.anim = { type: 'die', t: 0, onGone };
    }

    update(dt, time) {
      const a = this.anim;
      if (a) {
        a.t += dt;
        if (a.type === 'lunge') {
          const k = Math.min(1, a.t / 0.45);
          const reach = Math.sin(k * Math.PI) * 0.6;
          const dir = a.to.clone().sub(a.from).setY(0).normalize();
          this.mesh.position.copy(a.from).addScaledVector(dir, reach);
          if (k >= 0.5 && !a.hit) { a.hit = true; a.onHit(); }
          if (k >= 1) { this.mesh.position.copy(a.from); this.anim = null; }
        } else if (a.type === 'flinch') {
          const k = Math.min(1, a.t / 0.3);
          this.mesh.rotation.x = -Math.sin(k * Math.PI) * 0.25;
          if (k >= 1) { this.mesh.rotation.x = 0; this.anim = null; }
        } else if (a.type === 'die') {
          const k = Math.min(1, a.t / 1.2);
          this.mesh.rotation.x = -Math.min(1, k * 2) * Math.PI / 2;
          this.mesh.position.y = -Math.max(0, k - 0.5) * 2;
          if (k >= 1) {
            this.scene.remove(this.mesh);
            this.anim = null;
            if (a.onGone) a.onGone();
          }
        }
        return;
      }
      if (this.path) {
        const speed = 6.5;
        const next = this.path[0];
        const target = this.map.toWorld(next.x, next.z);
        const pos = this.mesh.position;
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const len = Math.hypot(dx, dz);
        const step = speed * dt;
        if (len > 0.001) {
          let diff = Math.atan2(dx, dz) - this.mesh.rotation.y;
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
          pos.y = Math.abs(Math.sin(time * 14)) * 0.08;
        }
      } else if (!this.dead) {
        const s = this.baseScale * (1 + Math.sin(time * 2 + this.phase) * 0.015);
        this.mesh.scale.set(this.baseScale, s, this.baseScale);
        this.mesh.position.y = this.hunkered ? -0.25 : 0;
      }
    }
  };
})();
