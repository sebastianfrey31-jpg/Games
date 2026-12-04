// Runenwacht – Partikeleffekte (Feuer, Funken, Magie, Staub, Glühwürmchen, Blätter)
(function () {
  const VERT = `
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;
    uniform float uScale;
    varying float vAlpha;
    varying vec3 vColor;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aSize * uScale / max(0.1, -mv.z);
      vAlpha = aAlpha;
      vColor = aColor;
    }`;
  const FRAG = `
    varying float vAlpha;
    varying vec3 vColor;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.05, d) * vAlpha;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vColor, a);
    }`;

  class System {
    constructor(max, additive) {
      this.max = max;
      this.n = 0;
      this.pos = new Float32Array(max * 3);
      this.col = new Float32Array(max * 3);
      this.size = new Float32Array(max);
      this.alpha = new Float32Array(max);
      this.p = []; // Partikeldaten
      const geo = new THREE.BufferGeometry();
      this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
      this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
      this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
      this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', this.aPos);
      geo.setAttribute('aColor', this.aCol);
      geo.setAttribute('aSize', this.aSize);
      geo.setAttribute('aAlpha', this.aAlpha);
      this.uniforms = { uScale: { value: 400 } };
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms,
        transparent: true, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      this.points = new THREE.Points(geo, mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = additive ? 3 : 2;
    }

    // o: {x,y,z,vx,vy,vz,life,size,size2,c1,c2,grav,drag,alpha,wobble}
    spawn(o) {
      if (this.p.length >= this.max) this.p.shift();
      o.t = 0;
      o.size2 = o.size2 === undefined ? o.size : o.size2;
      o.c2 = o.c2 || o.c1;
      o.alpha = o.alpha === undefined ? 1 : o.alpha;
      this.p.push(o);
    }

    update(dt) {
      const ps = this.p;
      let w = 0;
      for (let i = 0; i < ps.length; i++) {
        const o = ps[i];
        o.t += dt;
        if (o.t >= o.life) continue;
        o.vy += (o.grav || 0) * dt;
        const drag = o.drag ? Math.max(0, 1 - o.drag * dt) : 1;
        o.vx *= drag; o.vy *= drag; o.vz *= drag;
        if (o.wobble) {
          o.vx += Math.sin(o.t * 3 + o.seed) * o.wobble * dt;
          o.vz += Math.cos(o.t * 2.6 + o.seed) * o.wobble * dt;
        }
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        ps[w++] = o;
      }
      ps.length = w;
      this.n = Math.min(w, this.max);
      for (let i = 0; i < this.n; i++) {
        const o = ps[i];
        const k = o.t / o.life;
        this.pos[i * 3] = o.x; this.pos[i * 3 + 1] = o.y; this.pos[i * 3 + 2] = o.z;
        this.col[i * 3] = o.c1.r + (o.c2.r - o.c1.r) * k;
        this.col[i * 3 + 1] = o.c1.g + (o.c2.g - o.c1.g) * k;
        this.col[i * 3 + 2] = o.c1.b + (o.c2.b - o.c1.b) * k;
        this.size[i] = o.size + (o.size2 - o.size) * k;
        const fadeIn = Math.min(1, o.t / Math.min(0.15, o.life * 0.2));
        this.alpha[i] = o.alpha * fadeIn * (1 - k * k);
      }
      this.points.geometry.setDrawRange(0, this.n);
      this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = this.aAlpha.needsUpdate = true;
    }
  }

  const C = (hex) => new THREE.Color(hex);
  const rnd = (a, b) => a + Math.random() * (b - a);

  class FX {
    constructor(scene) {
      this.add = new System(2500, true);
      this.norm = new System(1500, false);
      scene.add(this.add.points);
      scene.add(this.norm.points);
      this.emitters = [];
      this.ambients = [];
      this.quality = 1;
    }

    setScale(viewportH, cam) {
      const s = viewportH * 0.5 * cam.projectionMatrix.elements[5];
      this.add.uniforms.uScale.value = s;
      this.norm.uniforms.uScale.value = s;
    }

    // Dauerhaftes Feuer an Position p (Vector3), scale = Größe
    fire(p, scale, smoke) {
      const e = { type: 'fire', p: p.clone(), scale: scale || 1, smoke: smoke !== false, acc: 0 };
      this.emitters.push(e);
      return e;
    }

    // Leuchtende Säule (z.B. Ausgang)
    beacon(p) {
      const e = { type: 'beacon', p: p.clone(), acc: 0 };
      this.emitters.push(e);
      return e;
    }

    smoke(p) {
      const e = { type: 'smoke', p: p.clone(), acc: 0 };
      this.emitters.push(e);
      return e;
    }

    removeEmitter(e) {
      const i = this.emitters.indexOf(e);
      if (i >= 0) this.emitters.splice(i, 1);
    }

    addAmbient(type, bounds) { this.ambients.push({ type, bounds, acc: 0 }); }

    burst(type, p, n) {
      const q = this.quality;
      if (type === 'sparks') {
        for (let i = 0; i < 18 * q; i++) this.add.spawn({ x: p.x, y: p.y, z: p.z,
          vx: rnd(-4, 4), vy: rnd(1, 5), vz: rnd(-4, 4), grav: -12, drag: 1.5, life: rnd(0.3, 0.6),
          size: 0.18, size2: 0.05, c1: C(0xfff2b0), c2: C(0xff7a20) });
      } else if (type === 'dust') {
        for (let i = 0; i < 14 * q; i++) this.norm.spawn({ x: p.x + rnd(-0.4, 0.4), y: p.y + 0.2, z: p.z + rnd(-0.4, 0.4),
          vx: rnd(-1.2, 1.2), vy: rnd(0.3, 1.2), vz: rnd(-1.2, 1.2), drag: 2, life: rnd(0.6, 1.2),
          size: 0.5, size2: 1.4, alpha: 0.45, c1: C(0x8a7a66), c2: C(0x5a5046) });
      } else if (type === 'debris') {
        for (let i = 0; i < 16 * q; i++) this.norm.spawn({ x: p.x, y: p.y + 0.5, z: p.z,
          vx: rnd(-4, 4), vy: rnd(2, 6), vz: rnd(-4, 4), grav: -14, drag: 0.5, life: rnd(0.6, 1.1),
          size: 0.22, size2: 0.15, c1: C(0x6b4a2b), c2: C(0x3a2a1a) });
        this.burst('dust', p);
      } else if (type === 'explosion') {
        for (let i = 0; i < 70 * q; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = rnd(2, 7);
          this.add.spawn({ x: p.x, y: p.y + 0.6, z: p.z, vx: Math.cos(a) * sp, vy: rnd(1, 6), vz: Math.sin(a) * sp,
            drag: 2.5, grav: 1, life: rnd(0.5, 1.0), size: rnd(0.8, 1.6), size2: 0.2, c1: C(0xffe9a0), c2: C(0xff3a10) });
        }
        for (let i = 0; i < 25 * q; i++) this.norm.spawn({ x: p.x + rnd(-1, 1), y: p.y + 0.5, z: p.z + rnd(-1, 1),
          vx: rnd(-1, 1), vy: rnd(1, 2.5), vz: rnd(-1, 1), drag: 1.5, life: rnd(1.2, 2.2),
          size: 1, size2: 3, alpha: 0.5, c1: C(0x3a3030), c2: C(0x1a1818) });
        this.burst('sparks', p);
      } else if (type === 'heal') {
        for (let i = 0; i < 30 * q; i++) this.add.spawn({ x: p.x + rnd(-0.6, 0.6), y: p.y + rnd(0, 0.5), z: p.z + rnd(-0.6, 0.6),
          vx: 0, vy: rnd(1, 2.5), vz: 0, life: rnd(0.8, 1.4), size: 0.25, size2: 0.05,
          c1: C(0xc8ffb0), c2: C(0x40ff80), wobble: 2, seed: Math.random() * 6 });
      } else if (type === 'magic' || type === 'dark' || type === 'holy') {
        const col = type === 'magic' ? [0xc0f6ff, 0x2a8aff] : type === 'dark' ? [0xd0a0ff, 0x400060] : [0xfff8d0, 0xffc040];
        for (let i = 0; i < (n || 24) * q; i++) this.add.spawn({ x: p.x, y: p.y, z: p.z,
          vx: rnd(-3, 3), vy: rnd(-1, 3), vz: rnd(-3, 3), drag: 3, life: rnd(0.4, 0.8),
          size: 0.35, size2: 0.05, c1: C(col[0]), c2: C(col[1]) });
      } else if (type === 'rise') {
        for (let i = 0; i < 40 * q; i++) this.add.spawn({ x: p.x + rnd(-0.7, 0.7), y: p.y, z: p.z + rnd(-0.7, 0.7),
          vx: 0, vy: rnd(0.5, 3), vz: 0, life: rnd(0.8, 1.6), size: 0.4, size2: 0.1,
          c1: C(0xb070ff), c2: C(0x300050), wobble: 1.5, seed: Math.random() * 6 });
        this.burst('dust', p);
      } else if (type === 'shield') {
        for (let i = 0; i < 36 * q; i++) {
          const a = Math.random() * Math.PI * 2;
          const y = Math.random() * 2;
          this.add.spawn({ x: p.x + Math.cos(a) * 0.9, y: p.y + y, z: p.z + Math.sin(a) * 0.9,
            vx: -Math.cos(a) * 0.5, vy: 0.6, vz: -Math.sin(a) * 0.5, life: rnd(0.6, 1.0), size: 0.25, size2: 0.05, c1: C(0xd0f0ff), c2: C(0x3a8aff) });
        }
      } else if (type === 'splash') {
        for (let i = 0; i < 10 * q; i++) this.norm.spawn({ x: p.x + rnd(-0.3, 0.3), y: p.y, z: p.z + rnd(-0.3, 0.3),
          vx: rnd(-1, 1), vy: rnd(1, 2.5), vz: rnd(-1, 1), grav: -10, life: 0.4, size: 0.12, alpha: 0.6, c1: C(0xc0d8f0) });
      } else if (type === 'poison') {
        for (let i = 0; i < 22 * q; i++) this.add.spawn({ x: p.x + rnd(-0.5, 0.5), y: p.y + rnd(0, 1), z: p.z + rnd(-0.5, 0.5),
          vx: 0, vy: rnd(0.4, 1.4), vz: 0, life: rnd(0.6, 1.1), size: 0.3, size2: 0.08, c1: C(0xc0ff60), c2: C(0x306010), wobble: 1.5, seed: Math.random() * 6 });
      } else if (type === 'frost') {
        for (let i = 0; i < 40 * q; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = rnd(1, 4);
          this.add.spawn({ x: p.x, y: p.y + rnd(0.2, 1.2), z: p.z, vx: Math.cos(a) * sp, vy: rnd(-0.5, 1.5), vz: Math.sin(a) * sp,
            drag: 2.5, life: rnd(0.5, 1.0), size: 0.35, size2: 0.05, c1: C(0xf0fbff), c2: C(0x4aa0ff) });
        }
      } else if (type === 'leaves') {
        for (let i = 0; i < 26 * q; i++) this.norm.spawn({ x: p.x + rnd(-0.8, 0.8), y: p.y + rnd(0, 0.4), z: p.z + rnd(-0.8, 0.8),
          vx: rnd(-1, 1), vy: rnd(1, 3), vz: rnd(-1, 1), grav: -5, drag: 1, life: rnd(0.7, 1.2), size: 0.25, alpha: 0.9,
          c1: C(Math.random() < 0.5 ? 0x5a9a3a : 0x3a6a2a), wobble: 2, seed: Math.random() * 6 });
      } else if (type === 'smoke') {
        for (let i = 0; i < 30 * q; i++) this.norm.spawn({ x: p.x + rnd(-1.6, 1.6), y: p.y + rnd(0, 1), z: p.z + rnd(-1.6, 1.6),
          vx: rnd(-0.6, 0.6), vy: rnd(0.2, 0.8), vz: rnd(-0.6, 0.6), drag: 1, life: rnd(1.5, 2.5),
          size: 1.5, size2: 4, alpha: 0.4, c1: C(0x8a8a88), c2: C(0x4a4a48) });
      } else if (type === 'stun') {
        for (let i = 0; i < 14 * q; i++) {
          const a = i / 14 * Math.PI * 2;
          this.add.spawn({ x: p.x + Math.cos(a) * 0.5, y: p.y, z: p.z + Math.sin(a) * 0.5, vx: -Math.sin(a), vy: 0.2, vz: Math.cos(a),
            life: 0.8, size: 0.2, size2: 0.05, c1: C(0xfff6a0), c2: C(0xffb020) });
        }
      } else if (type === 'breath') {
        for (let i = 0; i < 60 * q; i++) this.add.spawn({ x: p.x + rnd(-1.5, 1.5), y: p.y + rnd(0.2, 1.4), z: p.z + rnd(-1.5, 1.5),
          vx: rnd(-1, 1), vy: rnd(1, 3), vz: rnd(-1, 1), drag: 1.5, life: rnd(0.5, 1.0), size: rnd(0.8, 1.4), size2: 0.2, c1: C(0xffe080), c2: C(0xff2000) });
      } else if (type === 'evac') {
        for (let i = 0; i < 50 * q; i++) this.add.spawn({ x: p.x + rnd(-0.5, 0.5), y: p.y + rnd(0, 2), z: p.z + rnd(-0.5, 0.5),
          vx: 0, vy: rnd(2, 6), vz: 0, life: rnd(0.6, 1.2), size: 0.3, size2: 0.05, c1: C(0xd0fff0), c2: C(0x30c0a0) });
      }
    }

    // Schweif hinter Geschossen
    trail(type, p) {
      if (type === 'arrow') return;
      const col = { bolt: [0xb0f0ff, 0x2060ff], light: [0xfff6c0, 0xffa020], dark: [0xd0a0ff, 0x400070], fireball: [0xffe080, 0xff2000],
        frost: [0xf0fbff, 0x4aa0ff], thorn: [0xc0ff80, 0x2a6a1a], shot: [0xffd090, 0x6a5a4a], bomb: [0xffb060, 0x6a3010] }[type];
      if (!col) return;
      const big = type === 'fireball';
      for (let i = 0; i < (big ? 4 : 2); i++) this.add.spawn({ x: p.x + rnd(-0.08, 0.08), y: p.y + rnd(-0.08, 0.08), z: p.z + rnd(-0.08, 0.08),
        vx: rnd(-0.4, 0.4), vy: rnd(0, 0.6), vz: rnd(-0.4, 0.4), life: rnd(0.25, 0.5),
        size: big ? 0.7 : 0.3, size2: 0.05, c1: C(col[0]), c2: C(col[1]) });
    }

    clear() {
      this.add.p.length = 0;
      this.norm.p.length = 0;
      this.emitters.length = 0;
      this.ambients.length = 0;
    }

    update(dt, time, camPos) {
      const q = this.quality;
      for (const e of this.emitters) {
        e.acc += dt;
        if (e.type === 'fire') {
          const rate = 0.025 / (e.scale * q);
          while (e.acc > rate) {
            e.acc -= rate;
            const s = e.scale;
            this.add.spawn({ x: e.p.x + rnd(-0.35, 0.35) * s, y: e.p.y, z: e.p.z + rnd(-0.35, 0.35) * s,
              vx: rnd(-0.2, 0.2), vy: rnd(1.2, 2.4) * s, vz: rnd(-0.2, 0.2), life: rnd(0.4, 0.8),
              size: rnd(0.6, 1.0) * s, size2: 0.1, c1: C(0xffd070), c2: C(0xff2a00), drag: 0.5 });
            if (Math.random() < 0.15) this.add.spawn({ x: e.p.x, y: e.p.y + 0.5 * s, z: e.p.z,
              vx: rnd(-0.6, 0.6), vy: rnd(1.5, 3.5), vz: rnd(-0.6, 0.6), life: rnd(1.2, 2.5),
              size: 0.12, c1: C(0xffc060), c2: C(0xff4010), wobble: 2, seed: Math.random() * 6 });
            if (e.smoke && Math.random() < 0.18) this.norm.spawn({ x: e.p.x + rnd(-0.3, 0.3), y: e.p.y + 1.2 * s, z: e.p.z + rnd(-0.3, 0.3),
              vx: rnd(-0.2, 0.4), vy: rnd(0.8, 1.4), vz: rnd(-0.2, 0.2), life: rnd(2.5, 4),
              size: 0.8 * s, size2: 3 * s, alpha: 0.3, c1: C(0x2a2422), c2: C(0x151212), drag: 0.2 });
          }
        } else if (e.type === 'smoke') {
          while (e.acc > 0.12 / q) {
            e.acc -= 0.12 / q;
            this.norm.spawn({ x: e.p.x + rnd(-0.9, 0.9), y: e.p.y + rnd(0, 0.6), z: e.p.z + rnd(-0.9, 0.9),
              vx: rnd(-0.2, 0.2), vy: rnd(0.2, 0.5), vz: rnd(-0.2, 0.2), life: rnd(2, 3), size: 1.4, size2: 3, alpha: 0.32, c1: C(0x9a9a98), c2: C(0x5a5a58) });
          }
        } else if (e.type === 'beacon') {
          while (e.acc > 0.05 / q) {
            e.acc -= 0.05 / q;
            this.add.spawn({ x: e.p.x + rnd(-0.8, 0.8), y: e.p.y, z: e.p.z + rnd(-0.8, 0.8),
              vx: 0, vy: rnd(1, 2.5), vz: 0, life: rnd(1, 2), size: 0.18, size2: 0.05, c1: C(0xb0fff0), c2: C(0x20a090) });
          }
        }
      }
      for (const a of this.ambients) {
        a.acc += dt;
        const b = a.bounds;
        const rate = { fireflies: 0.12, leaves: 0.08, embers: 0.06, mist: 0.15, rain: 0.0018, snow: 0.01 }[a.type] / q;
        while (a.acc > rate) {
          a.acc -= rate;
          const x = rnd(b.x0, b.x1);
          const z = rnd(b.z0, b.z1);
          if (a.type === 'fireflies') this.add.spawn({ x, y: rnd(0.4, 2.5), z, vx: 0, vy: 0, vz: 0, life: rnd(3, 6),
            size: 0.18, c1: C(0xd8ff80), c2: C(0x80ff40), wobble: 1.2, seed: Math.random() * 6 });
          else if (a.type === 'leaves') this.norm.spawn({ x, y: rnd(5, 9), z, vx: rnd(-0.5, 0.5), vy: -rnd(0.6, 1.1), vz: rnd(-0.3, 0.3),
            life: 8, size: 0.22, c1: C(Math.random() < 0.5 ? 0xc87a2a : 0x8aa03a), alpha: 0.9, wobble: 3, seed: Math.random() * 6 });
          else if (a.type === 'embers') this.add.spawn({ x, y: rnd(0, 2), z, vx: rnd(-0.3, 0.3), vy: rnd(0.4, 1.2), vz: rnd(-0.3, 0.3),
            life: rnd(3, 5), size: 0.1, c1: C(0xffb050), c2: C(0xff3010), wobble: 1.5, seed: Math.random() * 6 });
          else if (a.type === 'rain') this.norm.spawn({ x, y: rnd(8, 14), z, vx: 1.5, vy: -22, vz: 0.5,
            life: 0.6, size: 0.13, size2: 0.13, alpha: 0.6, c1: C(0xc8d8ec) });
          else if (a.type === 'snow') this.norm.spawn({ x, y: rnd(6, 12), z, vx: rnd(0.2, 0.8), vy: -rnd(1, 2), vz: rnd(-0.2, 0.2),
            life: 7, size: 0.14, alpha: 0.85, c1: C(0xf0f4ff), wobble: 1.5, seed: Math.random() * 6 });
          else if (a.type === 'mist') this.norm.spawn({ x, y: rnd(0.2, 0.8), z, vx: rnd(0.1, 0.4), vy: 0, vz: rnd(-0.1, 0.1),
            life: rnd(6, 10), size: 3, size2: 5, alpha: 0.12, c1: C(0x8070b0), c2: C(0x403060) });
        }
      }
      this.add.update(dt);
      this.norm.update(dt);
    }
  }

  RW.FX = FX;
})();
