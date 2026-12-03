// Runenwacht – Einheiten: Spielfiguren (Modelle aus models.js), Animationen, Zustände
(function () {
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
      this.mesh = RW.Models.build(def.cls);
      this.mesh.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.mats = [];
      this.mesh.traverse((m) => {
        if (m.isMesh && m.material.emissive && !this.mats.some((x) => x.m === m.material)) {
          this.mats.push({ m: m.material, e: m.material.emissive.clone(), i: m.material.emissiveIntensity });
        }
      });
      this.teamRing = ringMesh(this.side === 'hero' ? 0xe6ddcc : 0xc0181f, 0.58, 0.68, 0.45);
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
        RW.Models.animate(this.mesh, time);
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
