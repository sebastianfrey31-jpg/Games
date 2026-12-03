// Runenwacht – Einheiten: Low-Poly-Figuren, Animationen, Zustände
(function () {
  function mat(color, opts) {
    return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, flatShading: true }, opts || {}));
  }
  function part(g, geo, material, x, y, z) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  }

  const METAL = () => mat(0xc4ccd6, { roughness: 0.3, metalness: 0.7 });
  const DARKMETAL = () => mat(0x4a4e56, { roughness: 0.4, metalness: 0.7 });
  const WOOD = () => mat(0x6b4a2b);
  const SKIN = () => mat(0xe6b894);
  const LEATHER = () => mat(0x4a3424);
  const GOLD = () => mat(0xe5c35a, { roughness: 0.3, metalness: 0.8, emissive: 0x3a2a00 });
  const glow = (c, i) => mat(c, { emissive: c, emissiveIntensity: i || 2 });

  function cape(g, color, w, h) {
    const geo = new THREE.PlaneGeometry(w, h, 1, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, -Math.pow((0.5 - pos.getY(i) / h), 2) * 0.35);
    geo.computeVertexNormals();
    const c = part(g, geo, mat(color, { side: THREE.DoubleSide }), 0, 1.25 - h / 2 + 0.1, -0.3);
    c.rotation.x = 0.12;
    return c;
  }

  // Vorne ist +z im lokalen Koordinatensystem
  function buildHero(cls) {
    const info = RW.CLASSES[cls];
    const g = new THREE.Group();
    const body = mat(info.color);
    const dark = mat(new THREE.Color(info.color).multiplyScalar(0.55));
    // Beine
    [-0.15, 0.15].forEach((x) => part(g, new THREE.CylinderGeometry(0.11, 0.09, 0.6, 6), LEATHER(), x, 0.3, 0));
    // Rumpf
    part(g, new THREE.CylinderGeometry(0.3, 0.36, 0.75, 8), body, 0, 0.95, 0);
    part(g, new THREE.CylinderGeometry(0.37, 0.37, 0.1, 8), LEATHER(), 0, 0.65, 0);
    // Arme
    [-0.4, 0.4].forEach((x) => part(g, new THREE.CylinderGeometry(0.09, 0.08, 0.6, 6), dark, x, 0.98, 0.02));
    part(g, new THREE.SphereGeometry(0.22, 12, 10), SKIN(), 0, 1.52, 0);

    if (cls === 'knight') {
      part(g, new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.7), METAL(), 0, 1.55, 0);
      part(g, new THREE.BoxGeometry(0.06, 0.18, 0.3), METAL(), 0, 1.78, -0.02);
      [-0.42, 0.42].forEach((x) => part(g, new THREE.SphereGeometry(0.17, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), METAL(), x, 1.23, 0));
      const shield = part(g, new THREE.CylinderGeometry(0.38, 0.38, 0.08, 6), mat(0x2f4f9a, { metalness: 0.3 }), -0.5, 0.95, 0.12);
      shield.rotation.z = Math.PI / 2;
      part(g, new THREE.SphereGeometry(0.1, 8, 6), GOLD(), -0.55, 0.95, 0.12);
      const sword = part(g, new THREE.BoxGeometry(0.07, 1.0, 0.14), METAL(), 0.5, 1.05, 0.28);
      sword.rotation.x = 0.35;
      part(g, new THREE.BoxGeometry(0.32, 0.06, 0.08), GOLD(), 0.5, 0.6, 0.12);
      cape(g, 0x2a3a6a, 0.7, 1.15);
    } else if (cls === 'archer') {
      part(g, new THREE.ConeGeometry(0.3, 0.5, 8), dark, 0, 1.75, -0.04);
      const bow = part(g, new THREE.TorusGeometry(0.55, 0.035, 6, 16, Math.PI), WOOD(), -0.48, 1.0, 0.12);
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
      const quiver = part(g, new THREE.CylinderGeometry(0.11, 0.1, 0.65, 8), LEATHER(), 0.12, 1.1, -0.34);
      quiver.rotation.x = -0.3;
      [-0.04, 0.04].forEach((x) => part(g, new THREE.ConeGeometry(0.04, 0.12, 4), mat(0xe0e0d0), 0.12 + x, 1.48, -0.45));
      cape(g, 0x2f4a24, 0.6, 1.0);
    } else if (cls === 'mage') {
      part(g, new THREE.ConeGeometry(0.42, 0.9, 10), body, 0, 0.55, 0);
      const hat = part(g, new THREE.ConeGeometry(0.32, 0.75, 10), dark, 0, 1.95, 0);
      hat.rotation.z = 0.12;
      part(g, new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14), dark, 0, 1.62, 0);
      part(g, new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), WOOD(), 0.48, 0.95, 0.12);
      part(g, new THREE.SphereGeometry(0.13, 12, 8), glow(0x6fe0ff, 2.5), 0.48, 1.95, 0.12);
      cape(g, 0x3a2060, 0.7, 1.1);
    } else if (cls === 'priest') {
      part(g, new THREE.ConeGeometry(0.42, 0.9, 10), body, 0, 0.55, 0);
      part(g, new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.8), mat(0xf4efe0), 0, 1.56, -0.03);
      part(g, new THREE.CylinderGeometry(0.035, 0.035, 1.8, 6), WOOD(), 0.48, 0.9, 0.12);
      const ring = part(g, new THREE.TorusGeometry(0.15, 0.035, 6, 16), GOLD(), 0.48, 1.88, 0.12);
      ring.rotation.y = Math.PI / 2;
      const halo = part(g, new THREE.TorusGeometry(0.22, 0.02, 6, 20), glow(0xffe08a, 1.5), 0, 1.9, 0);
      halo.rotation.x = Math.PI / 2;
      cape(g, 0xb8a070, 0.65, 1.05);
    }
    return g;
  }

  function buildEnemy(cls) {
    const info = RW.ENEMY_TYPES[cls];
    const g = new THREE.Group();
    if (cls === 'skeleton') {
      const bone = mat(info.color);
      [-0.12, 0.12].forEach((x) => part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), bone, x, 0.35, 0));
      part(g, new THREE.BoxGeometry(0.34, 0.12, 0.18), bone, 0, 0.72, 0);
      part(g, new THREE.CylinderGeometry(0.04, 0.04, 0.4, 6), bone, 0, 0.9, 0);
      for (let k = 0; k < 3; k++) part(g, new THREE.TorusGeometry(0.2 - k * 0.02, 0.03, 4, 10), bone, 0, 0.98 + k * 0.13, 0).rotation.x = Math.PI / 2;
      part(g, new THREE.BoxGeometry(0.55, 0.08, 0.12), bone, 0, 1.33, 0);
      [-0.3, 0.3].forEach((x) => part(g, new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), bone, x, 1.0, 0.05));
      part(g, new THREE.SphereGeometry(0.2, 10, 8), bone, 0, 1.55, 0);
      part(g, new THREE.BoxGeometry(0.22, 0.1, 0.16), bone, 0, 1.4, 0.04);
      [-0.08, 0.08].forEach((x) => part(g, new THREE.SphereGeometry(0.045, 6, 4), glow(0xff3a2a, 3), x, 1.58, 0.17));
      const sword = part(g, new THREE.BoxGeometry(0.06, 0.85, 0.12), mat(0x7a5a44, { metalness: 0.4 }), 0.34, 0.85, 0.25);
      sword.rotation.x = 0.4;
      const sh = part(g, new THREE.CylinderGeometry(0.3, 0.3, 0.06, 8), mat(0x5a4030), -0.38, 0.95, 0.1);
      sh.rotation.z = Math.PI / 2;
    } else if (cls === 'orc') {
      const skin = mat(info.color);
      [-0.18, 0.18].forEach((x) => part(g, new THREE.CylinderGeometry(0.15, 0.13, 0.65, 6), mat(0x3a2a1a), x, 0.32, 0));
      part(g, new THREE.CylinderGeometry(0.42, 0.38, 0.8, 8), mat(0x5a4632), 0, 1.0, 0);
      [-0.5, 0.5].forEach((x) => part(g, new THREE.SphereGeometry(0.22, 8, 6), DARKMETAL(), x, 1.35, 0));
      [-0.55, 0.55].forEach((x) => part(g, new THREE.CylinderGeometry(0.13, 0.11, 0.65, 6), skin, x, 1.0, 0.04));
      part(g, new THREE.SphereGeometry(0.3, 10, 8), skin, 0, 1.68, 0.05);
      [-0.1, 0.1].forEach((x) => { const t = part(g, new THREE.ConeGeometry(0.045, 0.16, 5), mat(0xf0ead6), x, 1.56, 0.3); t.rotation.x = -0.3; });
      [-0.09, 0.09].forEach((x) => part(g, new THREE.SphereGeometry(0.04, 6, 4), glow(0xffaa20, 2), x, 1.74, 0.28));
      part(g, new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6), WOOD(), 0.62, 0.95, 0.25);
      part(g, new THREE.BoxGeometry(0.06, 0.45, 0.4), METAL(), 0.62, 1.45, 0.38);
      g.scale.setScalar(1.1);
    } else if (cls === 'goblin') {
      const skin = mat(info.color);
      [-0.1, 0.1].forEach((x) => part(g, new THREE.CylinderGeometry(0.07, 0.06, 0.45, 6), LEATHER(), x, 0.22, 0));
      part(g, new THREE.CylinderGeometry(0.24, 0.3, 0.55, 8), mat(0x5a4632), 0, 0.72, 0);
      part(g, new THREE.SphereGeometry(0.25, 10, 8), skin, 0, 1.22, 0.02);
      [-1, 1].forEach((s) => { const ear = part(g, new THREE.ConeGeometry(0.08, 0.38, 5), skin, s * 0.3, 1.27, 0); ear.rotation.z = -s * Math.PI / 2.4; });
      [-0.08, 0.08].forEach((x) => part(g, new THREE.SphereGeometry(0.04, 6, 4), glow(0xffe14a, 2), x, 1.26, 0.22));
      const bow = part(g, new THREE.TorusGeometry(0.42, 0.03, 6, 12, Math.PI), WOOD(), -0.38, 0.8, 0.1);
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
      part(g, new THREE.ConeGeometry(0.3, 0.3, 8), mat(0x3a2a1a), 0, 1.45, -0.05);
      g.scale.setScalar(0.92);
    } else if (cls === 'warg') {
      const fur = mat(info.color);
      const body = part(g, new THREE.CapsuleGeometry(0.32, 0.9, 4, 8), fur, 0, 0.75, 0);
      body.rotation.x = Math.PI / 2;
      [[-0.2, 0.4], [0.2, 0.4], [-0.2, -0.4], [0.2, -0.4]].forEach(([x, z]) => part(g, new THREE.CylinderGeometry(0.08, 0.06, 0.6, 5), fur, x, 0.3, z));
      part(g, new THREE.SphereGeometry(0.28, 8, 6), fur, 0, 0.95, 0.75);
      const snout = part(g, new THREE.ConeGeometry(0.14, 0.4, 6), mat(0x2a2422), 0, 0.88, 1.05);
      snout.rotation.x = Math.PI / 2;
      [-0.12, 0.12].forEach((x) => { const ear = part(g, new THREE.ConeGeometry(0.07, 0.2, 4), fur, x, 1.2, 0.68); ear.rotation.x = -0.2; });
      [-0.1, 0.1].forEach((x) => part(g, new THREE.SphereGeometry(0.04, 6, 4), glow(0xff3020, 3), x, 1.02, 0.98));
      const tail = part(g, new THREE.ConeGeometry(0.1, 0.6, 5), fur, 0, 0.85, -0.8);
      tail.rotation.x = -Math.PI / 2.6;
      part(g, new THREE.ConeGeometry(0.3, 0.35, 6), mat(0x2a2422), 0, 1.08, 0.1);
    } else if (cls === 'warchief') {
      const skin = mat(info.color);
      [-0.22, 0.22].forEach((x) => part(g, new THREE.CylinderGeometry(0.17, 0.15, 0.7, 6), mat(0x2a1e14), x, 0.35, 0));
      part(g, new THREE.CylinderGeometry(0.5, 0.44, 0.9, 8), DARKMETAL(), 0, 1.1, 0);
      part(g, new THREE.CylinderGeometry(0.52, 0.52, 0.12, 8), mat(0x6a1a14), 0, 0.72, 0);
      [-0.6, 0.6].forEach((x) => {
        part(g, new THREE.SphereGeometry(0.28, 8, 6), DARKMETAL(), x, 1.5, 0);
        const spike = part(g, new THREE.ConeGeometry(0.07, 0.35, 5), mat(0xd8d0c0), x, 1.8, 0);
        spike.rotation.z = -Math.sign(x) * 0.4;
      });
      [-0.64, 0.64].forEach((x) => part(g, new THREE.CylinderGeometry(0.15, 0.13, 0.75, 6), skin, x, 1.1, 0.05));
      part(g, new THREE.SphereGeometry(0.33, 10, 8), skin, 0, 1.85, 0.05);
      part(g, new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), DARKMETAL(), 0, 1.92, 0.02);
      [-1, 1].forEach((sd) => { const horn = part(g, new THREE.ConeGeometry(0.08, 0.5, 6), mat(0xe8e0c8), sd * 0.34, 2.15, 0); horn.rotation.z = -sd * 0.7; });
      [-0.1, 0.1].forEach((x) => part(g, new THREE.SphereGeometry(0.045, 6, 4), glow(0xff5020, 3), x, 1.9, 0.32));
      part(g, new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), WOOD(), 0.72, 1.05, 0.3);
      const blade = part(g, new THREE.CylinderGeometry(0.4, 0.4, 0.06, 12, 1, false, 0, Math.PI), METAL(), 0.72, 1.65, 0.3);
      blade.rotation.set(0, 0, Math.PI / 2);
      part(g, new THREE.CylinderGeometry(0.03, 0.03, 2.4, 5), WOOD(), -0.2, 1.6, -0.45);
      const flag = part(g, new THREE.PlaneGeometry(0.6, 0.8), mat(0x8a1a14, { side: THREE.DoubleSide }), -0.2, 2.35, -0.45);
      flag.position.x = 0.1;
      g.scale.setScalar(1.25);
    } else if (cls === 'necromancer') {
      part(g, new THREE.ConeGeometry(0.55, 1.5, 10), mat(0x2a1a3a), 0, 0.85, 0);
      [-0.45, 0.45].forEach((x) => part(g, new THREE.CylinderGeometry(0.1, 0.14, 0.7, 6), mat(0x2a1a3a), x, 1.25, 0.05));
      part(g, new THREE.ConeGeometry(0.34, 0.7, 10), mat(0x1a1024), 0, 1.95, -0.02);
      part(g, new THREE.SphereGeometry(0.19, 10, 8), mat(0xd8d0c0), 0, 1.75, 0.08);
      [-0.07, 0.07].forEach((x) => part(g, new THREE.SphereGeometry(0.04, 6, 4), glow(0x80ff60, 3), x, 1.78, 0.25));
      part(g, new THREE.CylinderGeometry(0.04, 0.05, 2.2, 6), mat(0x1a1410), 0.55, 1.1, 0.15);
      part(g, new THREE.SphereGeometry(0.17, 10, 8), glow(0x9a40ff, 3), 0.55, 2.3, 0.15);
      [0, 1, 2].forEach((k) => {
        const sk = part(g, new THREE.SphereGeometry(0.09, 6, 4), mat(0xd8d0c0), Math.cos(k * 2.1) * 0.7, 2.4, Math.sin(k * 2.1) * 0.7);
        sk.userData.orbit = k * 2.1;
      });
      g.scale.setScalar(1.15);
    }
    return g;
  }

  function ringMesh(color, r1, r2, opacity) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
    m.position.y = 0.035;
    m.renderOrder = 1;
    return m;
  }

  RW.Unit = class {
    constructor(def, map, scene, x, z, side, diff) {
      this.side = side || 'hero';
      this.cls = def.cls;
      this.info = this.side === 'hero' ? RW.CLASSES[def.cls] : RW.ENEMY_TYPES[def.cls];
      this.name = def.name || this.info.label;
      this.rank = def.rank || 0;
      const rk = RW.RANKS[this.rank];
      this.maxHp = this.info.hp + (this.side === 'enemy' && diff ? diff.hp : 0) + (this.side === 'hero' ? rk.hp : 0);
      this.aimBonus = this.side === 'enemy' && diff ? diff.aim : this.side === 'hero' ? rk.aim : 0;
      this.critBonus = this.side === 'hero' ? rk.crit : 0;
      this.shield = 0;
      this.speedMul = 1;
      if (this.side === 'hero') {
        this.abilities = this.info.abilities.slice();
        if (this.rank >= 1) this.abilities.splice(1, 0, this.info.promo);
      }
      this.hp = this.maxHp;
      this.ap = 2;
      this.x = x;
      this.z = z;
      this.map = map;
      this.scene = scene;
      this.dead = false;
      this.evacuated = false;
      this.hunkered = false;
      this.shieldwall = false;
      this.overwatch = false;
      this.cooldowns = {};
      this.active = this.side === 'hero';
      this.pod = def.pod;
      this.root = new THREE.Group();
      this.mesh = this.side === 'hero' ? buildHero(def.cls) : buildEnemy(def.cls);
      this.mesh.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.mats = [];
      this.mesh.traverse((m) => {
        if (m.isMesh && m.material.emissive) {
          m.material = m.material.clone();
          this.mats.push({ m: m.material, e: m.material.emissive.clone(), i: m.material.emissiveIntensity });
        }
      });
      this.teamRing = ringMesh(this.side === 'hero' ? 0x5aa8ff : 0xff4a3a, 0.55, 0.66, 0.35);
      this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 14),
        new THREE.MeshBasicMaterial({ color: 0x6ab8ff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      this.bubble.position.y = 1.0;
      this.bubble.visible = false;
      this.root.add(this.mesh, this.teamRing, this.bubble);
      this.root.position.copy(map.toWorld(x, z));
      this.mesh.rotation.y = this.side === 'hero' ? Math.PI : 0;
      this.baseScale = this.mesh.scale.x;
      this.phase = Math.random() * 6;
      this.path = null;
      this.anim = null;
      this.flashT = 0;
      scene.add(this.root);
    }

    get mobility() { return this.info.mobility; }
    get attack() { return this.info.attack; }
    get moving() { return !!this.path; }
    get alive() { return !this.dead && !this.evacuated; }
    get pos() { return this.root.position; }
    get headPos() { return this.root.position.clone().setY(2.35 * this.baseScale); }
    get chestPos() { return this.root.position.clone().setY(1.15 * this.baseScale); }

    setVisible(v) { this.root.visible = v; }

    // Bewegung entlang eines Pfades. onStep(tile) kann ein Promise liefern → Pause; Ergebnis 'stop' bricht ab
    moveAlong(path, onStep) {
      return new Promise((resolve) => {
        this.path = path.slice();
        this.onStep = onStep;
        this.onDone = resolve;
        this.paused = false;
      });
    }

    faceTo(x, z) {
      const p = this.map.toWorld(x, z);
      this.mesh.rotation.y = Math.atan2(p.x - this.root.position.x, p.z - this.root.position.z);
    }

    lunge(target) {
      return new Promise((resolve) => {
        this.anim = { type: 'lunge', t: 0, from: this.root.position.clone(), to: target.root.position.clone(), onHit: resolve, hit: false };
      });
    }

    recoil() { this.anim = { type: 'recoil', t: 0 }; }

    hitReact() {
      this.flashT = 0.35;
      this.anim = { type: 'flinch', t: 0 };
    }

    die() {
      this.dead = true;
      return new Promise((resolve) => { this.anim = { type: 'die', t: 0, onGone: resolve }; });
    }

    rise() { this.anim = { type: 'rise', t: 0 }; this.root.position.y = -2; }

    evac() {
      this.evacuated = true;
      return new Promise((resolve) => { this.anim = { type: 'evac', t: 0, onGone: resolve }; });
    }

    update(dt, time) {
      if (this.flashT > 0) {
        this.flashT -= dt;
        const k = Math.max(0, this.flashT / 0.35);
        this.mats.forEach(({ m, e, i }) => {
          m.emissive.copy(e).lerp(new THREE.Color(0xff3020), k);
          m.emissiveIntensity = i + k * 1.5;
        });
      }
      // schwebende Totenköpfe des Nekromanten
      if (this.cls === 'necromancer') {
        this.mesh.children.forEach((c) => {
          if (c.userData.orbit !== undefined) {
            const a = c.userData.orbit + time * 1.2;
            c.position.set(Math.cos(a) * 0.7, 2.1 + Math.sin(time * 2 + a) * 0.15, Math.sin(a) * 0.7);
          }
        });
        if (!this.anim && !this.path) this.mesh.position.y = 0.15 + Math.sin(time * 1.5) * 0.08;
      }
      this.teamRing.visible = !this.dead && !this.evacuated;
      this.bubble.visible = this.shield > 0 && !this.dead;
      if (this.bubble.visible) this.bubble.material.opacity = 0.14 + Math.sin(time * 3) * 0.05;

      const a = this.anim;
      if (a) {
        a.t += dt;
        const pos = this.root.position;
        if (a.type === 'lunge') {
          const k = Math.min(1, a.t / 0.42);
          const reach = Math.sin(k * Math.PI) * 0.75;
          const dir = a.to.clone().sub(a.from).setY(0).normalize();
          pos.copy(a.from).addScaledVector(dir, reach);
          this.mesh.rotation.x = Math.sin(k * Math.PI) * 0.25;
          if (k >= 0.5 && !a.hit) { a.hit = true; a.onHit(); }
          if (k >= 1) { pos.copy(a.from); this.mesh.rotation.x = 0; this.anim = null; }
        } else if (a.type === 'recoil') {
          const k = Math.min(1, a.t / 0.3);
          this.mesh.rotation.x = -Math.sin(k * Math.PI) * 0.15;
          if (k >= 1) { this.mesh.rotation.x = 0; this.anim = null; }
        } else if (a.type === 'flinch') {
          const k = Math.min(1, a.t / 0.35);
          this.mesh.rotation.x = -Math.sin(k * Math.PI) * 0.3;
          if (k >= 1) { this.mesh.rotation.x = 0; this.anim = null; }
        } else if (a.type === 'die') {
          const k = Math.min(1, a.t / 1.4);
          this.mesh.rotation.x = -Math.min(1, k * 2.2) * Math.PI / 2;
          pos.y = -Math.max(0, k - 0.55) * 2.2;
          if (k >= 1) {
            this.scene.remove(this.root);
            this.anim = null;
            a.onGone();
          }
        } else if (a.type === 'rise') {
          const k = Math.min(1, a.t / 1.2);
          pos.y = -2 + 2 * (1 - Math.pow(1 - k, 3));
          if (k >= 1) { pos.y = 0; this.anim = null; }
        } else if (a.type === 'evac') {
          const k = Math.min(1, a.t / 1.2);
          pos.y = k * k * 6;
          this.mesh.scale.setScalar(this.baseScale * (1 - k * 0.7));
          if (k >= 1) {
            this.scene.remove(this.root);
            this.anim = null;
            a.onGone();
          }
        }
        return;
      }

      if (this.path && !this.paused) {
        const speed = 7 * this.speedMul;
        const next = this.path[0];
        const target = this.map.toWorld(next.x, next.z);
        const pos = this.root.position;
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
          const finish = () => {
            this.path = null;
            pos.y = 0;
            this.mesh.rotation.z = 0;
            const cb = this.onDone;
            this.onDone = null;
            if (cb) cb();
          };
          const r = this.onStep ? this.onStep(next, this.path.length === 0) : null;
          if (r && typeof r.then === 'function') {
            this.paused = true;
            r.then((res) => {
              this.paused = false;
              if (res === 'stop' || !this.path || !this.path.length || this.dead) finish();
            });
          } else if (!this.path.length) finish();
        } else {
          pos.x += (dx / len) * step;
          pos.z += (dz / len) * step;
          pos.y = Math.abs(Math.sin(time * 13)) * 0.09;
          this.mesh.rotation.z = Math.sin(time * 13) * 0.04;
        }
      } else if (!this.dead && !this.path) {
        const s = this.baseScale * (1 + Math.sin(time * 2 + this.phase) * 0.018);
        this.mesh.scale.set(this.baseScale, s, this.baseScale);
        const target = this.hunkered ? -0.28 : 0;
        this.root.position.y += (target - this.root.position.y) * Math.min(1, dt * 8);
      }
    }
  };
})();
