// Runenwacht – 3D-Modelle im Stil „Eisen und Blut“
// Dunkle Körper, helles Randlicht (Helden knochenweiß, Gegner blutrot), leuchtende Augen und Runen.
(function () {
  const BONE = 0xe6ddcc;
  const BLOOD = 0xc0181f;
  const POISON = 0x9adf6a;

  // Randlicht per Shader: je flacher die Fläche zur Kamera steht, desto heller leuchtet die Kante
  function rimMat(color, rim, opts) {
    const o = Object.assign({}, opts || {});
    const strength = (o.rimStrength || 1.0) * 0.7;
    delete o.rimStrength;
    const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.15, flatShading: true }, o));
    const rimCol = new THREE.Color(rim);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.rimColor = { value: rimCol };
      sh.uniforms.rimStrength = { value: strength };
      sh.fragmentShader = 'uniform vec3 rimColor;\nuniform float rimStrength;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float rimF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
          totalEmissiveRadiance += rimColor * pow(rimF, 3.0) * rimStrength;
        }`);
    };
    m.customProgramCacheKey = () => 'rim-' + rim + '-' + strength;
    return m;
  }
  const glow = (c, i) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i || 3, roughness: 0.4 });

  function P(g, geo, material, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  }
  const cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 8);
  const sph = (r, ws, hs) => new THREE.SphereGeometry(r, ws || 10, hs || 8);

  // Zerrissener Umhang: Ebene mit gezackter Unterkante, leicht gewölbt
  function cape(g, material, w, h, y, z) {
    const geo = new THREE.PlaneGeometry(w, h, 8, 5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const t = (h / 2 - vy) / h;
      pos.setZ(i, -t * t * 0.4 - Math.abs(vx) * 0.25);
      pos.setX(i, vx * (1 + t * 0.35));
      if (vy < -h / 2 + 0.01) pos.setY(i, vy + (Math.round((vx + w) * 7) % 2 ? 0.18 : 0) + Math.random() * 0.06);
    }
    geo.computeVertexNormals();
    const m = P(g, geo, material, 0, y, z);
    m.rotation.x = 0.1;
    return m;
  }

  // Robe mit gezacktem Saum
  function robe(g, material, top, bottom, h, y, jag) {
    const geo = new THREE.CylinderGeometry(top, bottom, h, 14, 2, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < -h / 2 + 0.01 && jag) pos.setY(i, pos.getY(i) + ((i % 2) ? jag : 0));
    }
    geo.computeVertexNormals();
    material.side = THREE.DoubleSide;
    return P(g, geo, material, 0, y, 0);
  }

  // ---------------- Helden ----------------
  function aldric() {
    const g = new THREE.Group();
    const plate = rimMat(0x2a2830, BONE, { metalness: 0.6, roughness: 0.4 });
    const dark = rimMat(0x18161a, BONE);
    const blue = rimMat(0x1c2638, 0x7a8db0, { rimStrength: 1.4 });
    [-0.16, 0.16].forEach((x) => { P(g, cyl(0.11, 0.1, 0.62), plate, x, 0.31, 0); P(g, new THREE.BoxGeometry(0.17, 0.1, 0.26), dark, x, 0.05, 0.04); });
    P(g, cyl(0.38, 0.3, 0.32), dark, 0, 0.72, 0);
    P(g, cyl(0.3, 0.36, 0.62), plate, 0, 1.08, 0);
    [-1, 1].forEach((s) => {
      P(g, sph(0.2, 10, 6), plate, s * 0.42, 1.36, 0).scale.set(1, 0.7, 1);
      P(g, cyl(0.09, 0.08, 0.58), plate, s * 0.46, 1.02, 0.04);
    });
    // Topfhelm mit T-Schlitz
    P(g, cyl(0.21, 0.23, 0.42, 10), plate, 0, 1.68, 0);
    P(g, cyl(0.22, 0.22, 0.04, 10), plate, 0, 1.9, 0);
    P(g, new THREE.BoxGeometry(0.3, 0.04, 0.05), glow(BONE, 1.4), 0, 1.72, 0.21);
    P(g, new THREE.BoxGeometry(0.05, 0.18, 0.05), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 1.63, 0.215);
    const plume = P(g, new THREE.ConeGeometry(0.07, 0.5, 6), blue, 0, 2.0, -0.12, -0.9);
    plume.scale.set(1, 1, 0.5);
    cape(g, rimMat(0x141017, BONE, { side: THREE.DoubleSide }), 0.8, 1.35, 0.78, -0.32);
    // Drachenschild mit Rune
    const sh = new THREE.Shape();
    sh.moveTo(-0.3, 0.32); sh.lineTo(0.3, 0.32); sh.lineTo(0.3, -0.05); sh.quadraticCurveTo(0.2, -0.38, 0, -0.5); sh.quadraticCurveTo(-0.2, -0.38, -0.3, -0.05); sh.closePath();
    const shield = P(g, new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), blue, -0.56, 1.0, 0.12, 0, -0.35);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.45, 0.02), glow(0x8aa8ff, 2.2));
    rune.position.set(0, -0.05, 0.1);
    shield.add(rune);
    // Langschwert
    const sword = new THREE.Group();
    P(sword, new THREE.BoxGeometry(0.06, 1.05, 0.02), rimMat(0xb8c0cc, BONE, { metalness: 0.9, roughness: 0.25 }), 0, 0.6, 0);
    P(sword, new THREE.BoxGeometry(0.3, 0.05, 0.06), rimMat(0x8a7a54, BONE, { metalness: 0.7 }), 0, 0.06, 0);
    P(sword, cyl(0.025, 0.025, 0.22, 6), dark, 0, -0.07, 0);
    P(sword, sph(0.045, 6, 4), rimMat(0x8a7a54, BONE), 0, -0.2, 0);
    sword.position.set(0.5, 0.78, 0.18);
    sword.rotation.set(0.15, 0, -0.1);
    g.add(sword);
    return g;
  }

  function sera() {
    const g = new THREE.Group();
    const cloth = rimMat(0x161a15, BONE);
    const leather = rimMat(0x2a2016, BONE);
    const green = rimMat(0x2c4422, 0x6f9a52, { rimStrength: 1.3 });
    [-0.13, 0.13].forEach((x) => P(g, cyl(0.08, 0.07, 0.66), leather, x, 0.33, 0));
    P(g, cyl(0.24, 0.28, 0.66), rimMat(0x1d231c, BONE), 0, 1.0, 0);
    robe(g, rimMat(0x121512, BONE), 0.3, 0.5, 1.15, 0.85, 0.12);
    [-1, 1].forEach((s) => P(g, cyl(0.07, 0.06, 0.58), cloth, s * 0.33, 1.05, 0.06, 0, 0, s * 0.15));
    // Kapuze mit dunklem Gesicht
    P(g, sph(0.24, 12, 10), cloth, 0, 1.6, -0.02).scale.set(1, 1.15, 1.05);
    P(g, sph(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0x020202 }), 0, 1.57, 0.12).scale.set(1, 1, 0.6);
    [-0.05, 0.05].forEach((x) => P(g, sph(0.022, 6, 4), glow(BONE, 2.5), x, 1.6, 0.2));
    P(g, new THREE.ConeGeometry(0.17, 0.25, 8), cloth, 0, 1.86, -0.08, -0.5);
    P(g, cyl(0.2, 0.23, 0.14, 10), green, 0, 1.39, 0.02);
    // Langbogen
    const bow = P(g, new THREE.TorusGeometry(0.85, 0.035, 6, 24, Math.PI * 0.9), rimMat(0x4a3824, BONE), -0.55, 1.05, 0.15, 0, Math.PI / 2, Math.PI / 2 + 0.16);
    bow.scale.set(1, 0.35, 1);
    P(g, cyl(0.006, 0.006, 1.66, 3), glow(BONE, 0.8), -0.55, 1.05, 0.15);
    // Köcher mit grün befiederten Pfeilen
    const q = P(g, cyl(0.1, 0.09, 0.62, 8), leather, 0.15, 1.15, -0.32, -0.35, 0, -0.25);
    for (let k = 0; k < 4; k++) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 4), green);
      a.position.set(-0.04 + k * 0.03, 0.38, (k % 2) * 0.03);
      q.add(a);
    }
    return g;
  }

  function morwen() {
    const g = new THREE.Group();
    const robeM = rimMat(0x15111b, BONE);
    const violet = 0x9a6ac8;
    robe(g, robeM, 0.3, 0.62, 1.4, 0.7, 0.14);
    P(g, cyl(0.3, 0.3, 0.5), robeM, 0, 1.25, 0);
    P(g, new THREE.TorusGeometry(0.6, 0.02, 4, 28), glow(violet, 2.2), 0, 0.08, 0, Math.PI / 2);
    [-1, 1].forEach((s) => P(g, cyl(0.11, 0.2, 0.62), robeM, s * 0.38, 1.12, 0.06, 0, 0, s * 0.35));
    P(g, sph(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0x030205 }), 0, 1.62, 0.06);
    [-0.06, 0.06].forEach((x) => P(g, sph(0.022, 6, 4), glow(0xc8a8ff, 3), x, 1.64, 0.2));
    P(g, new THREE.ConeGeometry(0.13, 0.5, 6), rimMat(0x4a4650, BONE), 0, 1.33, 0.13, Math.PI);
    // Breitkrempiger Spitzhut, leicht geknickt
    P(g, cyl(0.52, 0.52, 0.03, 18), rimMat(0x1a1522, BONE), 0, 1.78, 0);
    const hat = P(g, new THREE.ConeGeometry(0.26, 0.9, 10), rimMat(0x1a1522, BONE), 0.04, 2.2, -0.02, 0, 0, -0.22);
    hat.scale.set(1, 1, 0.95);
    // Runenstab mit Kristall
    P(g, cyl(0.03, 0.035, 2.0, 6), rimMat(0x2c2018, BONE), 0.58, 1.0, 0.12);
    P(g, new THREE.OctahedronGeometry(0.15, 0), glow(0xb48aff, 3.5), 0.58, 2.15, 0.12).scale.set(1, 1.6, 1);
    return g;
  }

  function elia() {
    const g = new THREE.Group();
    const robeM = rimMat(0x1b1917, BONE);
    const gold = 0xd8c07a;
    robe(g, robeM, 0.3, 0.56, 1.4, 0.7, 0.05);
    P(g, cyl(0.28, 0.3, 0.5), robeM, 0, 1.25, 0);
    P(g, new THREE.BoxGeometry(0.2, 1.5, 0.04), rimMat(0x2a2418, gold, { rimStrength: 1.2 }), 0, 0.82, 0.36, -0.12);
    P(g, new THREE.TorusGeometry(0.06, 0.015, 4, 12), glow(gold, 2), 0, 1.05, 0.39, -0.12);
    [-1, 1].forEach((s) => {
      P(g, cyl(0.1, 0.17, 0.6), robeM, s * 0.36, 1.12, 0.06, 0, 0, s * 0.3);
      P(g, cyl(0.06, 0.06, 0.14, 6), rimMat(0xd8d0c0, BONE), s * 0.48, 0.84, 0.12);
    });
    // Schleier und Heiligenschein
    P(g, sph(0.23, 12, 10), rimMat(0x26221f, BONE), 0, 1.6, -0.03).scale.set(1, 1.2, 1);
    P(g, sph(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0x030202 }), 0, 1.58, 0.1).scale.set(1, 1, 0.6);
    [-0.05, 0.05].forEach((x) => P(g, sph(0.02, 6, 4), glow(BONE, 2.5), x, 1.6, 0.18));
    robe(g, rimMat(0x26221f, BONE), 0.2, 0.34, 0.5, 1.33, 0);
    P(g, new THREE.TorusGeometry(0.36, 0.018, 6, 40), glow(gold, 2.4), 0, 1.66, -0.22);
    P(g, new THREE.TorusGeometry(0.44, 0.008, 4, 40), glow(gold, 1.2), 0, 1.66, -0.24);
    // Sonnenstab
    P(g, cyl(0.03, 0.035, 1.9, 6), rimMat(0x2c2018, BONE), -0.56, 0.95, 0.1);
    P(g, cyl(0.15, 0.15, 0.04, 16), rimMat(0x3a3018, gold), -0.56, 1.98, 0.1, Math.PI / 2);
    P(g, cyl(0.07, 0.07, 0.05, 12), glow(0xffe08a, 3), -0.56, 1.98, 0.13, Math.PI / 2);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      P(g, new THREE.BoxGeometry(0.02, 0.1, 0.02), glow(gold, 2), -0.56 + Math.cos(a) * 0.22, 1.98 + Math.sin(a) * 0.22, 0.1, 0, 0, a - Math.PI / 2);
    }
    return g;
  }

  // ---------------- Gegner ----------------
  function skeleton() {
    const g = new THREE.Group();
    const bone = rimMat(0xb8b0a0, BLOOD, { rimStrength: 1.2, roughness: 0.9 });
    [-0.12, 0.12].forEach((x) => { P(g, cyl(0.045, 0.04, 0.4, 5), bone, x, 0.55, 0); P(g, cyl(0.04, 0.035, 0.38, 5), bone, x, 0.18, 0.02); P(g, sph(0.05, 6, 4), bone, x, 0.36, 0.02); });
    P(g, new THREE.BoxGeometry(0.32, 0.1, 0.16), bone, 0, 0.78, 0);
    P(g, cyl(0.035, 0.035, 0.5, 5), bone, 0, 1.05, -0.04);
    for (let k = 0; k < 4; k++) P(g, new THREE.TorusGeometry(0.19 - k * 0.025, 0.022, 4, 12, Math.PI * 1.3), bone, 0, 0.98 + k * 0.11, 0, Math.PI / 2, 0, Math.PI * 1.35);
    P(g, new THREE.BoxGeometry(0.52, 0.06, 0.1), bone, 0, 1.36, -0.02);
    [-1, 1].forEach((s) => { P(g, cyl(0.035, 0.03, 0.38, 5), bone, s * 0.29, 1.15, 0.04, 0.2, 0, s * 0.1); P(g, cyl(0.03, 0.03, 0.36, 5), bone, s * 0.32, 0.82, 0.14, 0.6); });
    P(g, sph(0.2, 10, 8), bone, 0, 1.6, 0).scale.set(1, 1.05, 1.1);
    P(g, new THREE.BoxGeometry(0.2, 0.1, 0.16), bone, 0, 1.43, 0.06);
    [-0.075, 0.075].forEach((x) => {
      P(g, sph(0.055, 6, 4), new THREE.MeshBasicMaterial({ color: 0x000000 }), x, 1.62, 0.16);
      P(g, sph(0.025, 6, 4), glow(0xff2a1a, 5), x, 1.62, 0.19);
    });
    const blade = P(g, new THREE.BoxGeometry(0.06, 0.8, 0.02), rimMat(0x6a4a34, BLOOD, { metalness: 0.5 }), 0.34, 0.95, 0.42, 0.9);
    blade.scale.set(1.2, 1, 1);
    const sh = P(g, cyl(0.28, 0.28, 0.05, 7), rimMat(0x3a2a1e, BLOOD), -0.36, 1.0, 0.1, 0, 0, Math.PI / 2);
    sh.rotation.y = 0.3;
    return g;
  }

  function orcBody(g, skinC, scale, chief) {
    const skin = rimMat(skinC, BLOOD);
    const iron = rimMat(0x2a2c32, BLOOD, { metalness: 0.6, roughness: 0.45 });
    const leather = rimMat(0x2a2018, BLOOD);
    [-0.2, 0.2].forEach((x) => { P(g, cyl(0.15, 0.13, 0.7, 7), leather, x, 0.35, 0); });
    P(g, cyl(0.44, 0.36, 0.9, 9), rimMat(0x1a1d16, BLOOD), 0, 1.08, 0);
    P(g, cyl(0.46, 0.46, 0.1, 9), leather, 0, 0.7, 0);
    [-1, 1].forEach((s) => {
      P(g, sph(0.25, 9, 7), iron, s * 0.52, 1.46, 0).scale.set(1, 0.75, 1);
      P(g, new THREE.ConeGeometry(0.06, 0.26, 5), rimMat(0xd8d0c0, BLOOD), s * 0.56, 1.66, 0, 0, 0, -s * 0.4);
      P(g, cyl(0.14, 0.12, 0.72, 7), skin, s * 0.6, 1.08, 0.06, 0, 0, s * 0.12);
    });
    if (chief) P(g, new THREE.TorusGeometry(0.42, 0.13, 6, 14), rimMat(0x3a3028, BLOOD, { roughness: 1 }), 0, 1.42, 0, Math.PI / 2);
    P(g, sph(0.27, 10, 8), skin, 0, 1.74, 0.06).scale.set(1.05, 0.95, 1);
    P(g, new THREE.BoxGeometry(0.34, 0.12, 0.2), skin, 0, 1.62, 0.14);
    [-0.09, 0.09].forEach((x) => {
      P(g, new THREE.ConeGeometry(0.035, 0.14, 5), rimMat(0xf0ead6, BLOOD), x, 1.72, 0.27, -0.3);
      P(g, sph(0.035, 6, 4), glow(chief ? 0xff5020 : 0xffaa20, 3.5), x * 0.95, 1.8, 0.27);
    });
    g.scale.setScalar(scale);
    return { skin, iron, leather };
  }

  function orc() {
    const g = new THREE.Group();
    const m = orcBody(g, 0x2c3624, 1.1, false);
    P(g, cyl(0.035, 0.035, 1.2, 6), m.leather, 0.72, 1.0, 0.25);
    const blade = P(g, new THREE.CylinderGeometry(0.28, 0.28, 0.04, 10, 1, false, 0, Math.PI), m.iron, 0.72, 1.48, 0.25);
    blade.rotation.set(0, 0, Math.PI / 2);
    return g;
  }

  function goblin() {
    const g = new THREE.Group();
    const skin = rimMat(0x343618, BLOOD);
    const leather = rimMat(0x2a2016, BLOOD);
    [-0.1, 0.1].forEach((x) => P(g, cyl(0.07, 0.06, 0.45, 6), leather, x, 0.22, 0));
    P(g, cyl(0.24, 0.3, 0.55, 8), rimMat(0x1c1a14, BLOOD), 0, 0.72, 0, 0.2);
    P(g, sph(0.26, 10, 8), skin, 0, 1.2, 0.08);
    [-1, 1].forEach((s) => P(g, new THREE.ConeGeometry(0.09, 0.45, 5), skin, s * 0.34, 1.26, 0.04, 0, 0, -s * Math.PI / 2.3));
    [-0.09, 0.09].forEach((x) => P(g, sph(0.04, 6, 4), glow(0xffe14a, 3.5), x, 1.24, 0.3));
    P(g, new THREE.ConeGeometry(0.3, 0.32, 8), leather, 0, 1.46, 0);
    P(g, new THREE.ConeGeometry(0.05, 0.2, 5), skin, 0, 1.15, 0.33, Math.PI / 2);
    const bow = P(g, new THREE.TorusGeometry(0.42, 0.028, 6, 14, Math.PI), rimMat(0x4a3824, BLOOD), -0.38, 0.8, 0.12, 0, Math.PI / 2, Math.PI / 2);
    bow.scale.set(1, 0.4, 1);
    g.scale.setScalar(0.92);
    return g;
  }

  function warg() {
    const g = new THREE.Group();
    const fur = rimMat(0x1c1816, BLOOD);
    const body = P(g, new THREE.CapsuleGeometry(0.34, 0.9, 4, 10), fur, 0, 0.78, 0, Math.PI / 2);
    body.scale.set(1, 1, 0.9);
    for (let k = 0; k < 7; k++) P(g, new THREE.ConeGeometry(0.06, 0.26 - Math.abs(k - 3) * 0.03, 4), rimMat(0x2a2422, BLOOD), 0, 1.12, -0.45 + k * 0.15, -0.3);
    [[-0.2, 0.42], [0.2, 0.42], [-0.2, -0.42], [0.2, -0.42]].forEach(([x, z]) => {
      P(g, cyl(0.1, 0.07, 0.42, 6), fur, x, 0.52, z);
      P(g, cyl(0.065, 0.055, 0.36, 6), fur, x, 0.18, z + 0.05);
    });
    P(g, sph(0.3, 9, 7), fur, 0, 1.0, 0.78).scale.set(0.9, 0.9, 1.1);
    P(g, new THREE.ConeGeometry(0.15, 0.45, 7), rimMat(0x141010, BLOOD), 0, 0.92, 1.14, Math.PI / 2);
    [-0.13, 0.13].forEach((x) => P(g, new THREE.ConeGeometry(0.07, 0.24, 4), fur, x, 1.28, 0.7, -0.2));
    [-0.11, 0.11].forEach((x) => P(g, sph(0.04, 6, 4), glow(0xff2a1a, 5), x, 1.06, 1.02));
    for (let k = 0; k < 4; k++) P(g, new THREE.ConeGeometry(0.02, 0.07, 4), rimMat(0xf0ead6, BLOOD), -0.06 + k * 0.04, 0.82, 1.22, Math.PI);
    P(g, new THREE.ConeGeometry(0.1, 0.65, 6), fur, 0, 0.95, -0.85, -Math.PI / 2.6);
    return g;
  }

  function warchief() {
    const g = new THREE.Group();
    const m = orcBody(g, 0x2a3a1e, 1.3, true);
    // Hörnerhelm
    P(g, sph(0.29, 10, 6, ), m.iron, 0, 1.82, 0.04).scale.set(1, 0.55, 1);
    [-1, 1].forEach((s) => {
      const horn = P(g, new THREE.ConeGeometry(0.07, 0.6, 7), rimMat(0xe0d8c4, BLOOD), s * 0.34, 2.06, 0.02, 0, 0, -s * 0.75);
      horn.scale.set(1, 1, 1);
    });
    // Banner auf dem Rücken
    P(g, cyl(0.025, 0.025, 2.0, 5), m.leather, -0.18, 2.0, -0.4);
    const flagGeo = new THREE.PlaneGeometry(0.6, 0.8, 4, 4);
    const fp = flagGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) if (fp.getY(i) < -0.39) fp.setY(i, fp.getY(i) + (i % 2 ? 0.15 : 0));
    P(g, flagGeo, rimMat(0x6a0c10, BLOOD, { side: THREE.DoubleSide, rimStrength: 1.5 }), 0.12, 2.6, -0.4);
    // Doppelaxt
    P(g, cyl(0.04, 0.04, 1.6, 6), m.leather, 0.78, 1.0, 0.28);
    [0, Math.PI].forEach((r) => {
      const b = P(g, new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12, 1, false, 0, Math.PI), m.iron, 0.78, 1.62, 0.28);
      b.rotation.set(0, r, Math.PI / 2);
    });
    return g;
  }

  function necromancer() {
    const g = new THREE.Group();
    const robeM = rimMat(0x140f18, POISON, { rimStrength: 1.1 });
    robe(g, robeM, 0.32, 0.66, 1.55, 0.78, 0.22);
    [-1, 1].forEach((s) => P(g, cyl(0.1, 0.2, 0.7), robeM, s * 0.42, 1.28, 0.06, 0, 0, s * 0.35));
    P(g, sph(0.28, 12, 10), rimMat(0x1d1622, POISON), 0, 1.78, -0.03).scale.set(1, 1.25, 1);
    P(g, new THREE.ConeGeometry(0.2, 0.35, 8), rimMat(0x1d1622, POISON), 0, 2.12, -0.1, -0.4);
    P(g, sph(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0x050307 }), 0, 1.76, 0.06).scale.set(1, 1.1, 0.8);
    P(g, sph(0.15, 10, 8), rimMat(0xd8d0c0, POISON, { rimStrength: 0.4 }), 0, 1.74, 0.14).scale.set(0.85, 1, 0.7);
    [-0.06, 0.06].forEach((x) => {
      P(g, sph(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: 0x000000 }), x, 1.77, 0.23);
      P(g, sph(0.022, 6, 4), glow(POISON, 5), x, 1.77, 0.26);
    });
    P(g, cyl(0.03, 0.04, 2.4, 6), rimMat(0x1a1410, POISON), 0.62, 1.2, 0.15);
    P(g, sph(0.16, 12, 10), glow(0x8a40ff, 4), 0.62, 2.48, 0.15);
    for (let k = 0; k < 3; k++) {
      const s = P(g, sph(0.09, 8, 6), rimMat(0xd8d0c0, POISON, { rimStrength: 0.8 }), 0, 0, 0);
      s.userData.orbit = k * 2.1;
    }
    g.scale.setScalar(1.15);
    return g;
  }

  const BUILDERS = { knight: aldric, archer: sera, mage: morwen, priest: elia, skeleton, orc, goblin, warg, warchief, necromancer };

  RW.Models = {
    build(cls) { return (BUILDERS[cls] || skeleton)(); },
    // schwebende Totenköpfe des Nekromanten bewegen
    animate(group, time) {
      group.traverse((c) => {
        if (c.userData.orbit === undefined) return;
        const a = c.userData.orbit + time * 1.2;
        c.position.set(Math.cos(a) * 0.75, 2.2 + Math.sin(time * 2 + a) * 0.15, Math.sin(a) * 0.75);
      });
    },
    rimMat,
  };
})();
