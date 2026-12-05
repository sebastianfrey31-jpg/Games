'use strict';
// Spielfigur: weißes Fuchsmädchen (Kitsune-Kunoichi).
// Die Figur wird aus Formen in 4-facher Auflösung gezeichnet und dann auf Pixel heruntergerechnet:
// pro Pixel gewinnt die häufigste Farbe, danach kommt ein farbiger Umriss dazu.
// So bleiben Kanten sauber, und Animationen können sich um Bruchteile von Pixeln bewegen.
(function () {
  const SS = 4, BW = 72, BH = 64, OX = 36, OY = 58, TAU = Math.PI * 2;
  const big = document.createElement('canvas');
  big.width = BW * SS; big.height = BH * SS;
  const bx = big.getContext('2d', { willReadFrequently: true });
  const out = G.canvas(BW, BH);
  const imgData = out.x.createImageData(BW, BH);

  const C = {
    hair: '#f4eff8', hairS: '#cbc0de', hairD: '#9b8fbd',
    earIn: '#f28aa8', earInD: '#c45c7c',
    skin: '#fbe1ce', skinS: '#e8b9a3',
    lash: '#2a1630', iris: '#e0283c', irisD: '#7e1528', irisL: '#ff8f97', white: '#ffffff',
    blush: '#f6a2b0', mouth: '#a84e5e',
    top: '#30295a', topL: '#4b4088', topD: '#1e1940', collar: '#f1ecf6', collarS: '#c3b9d6',
    red: '#d22a42', redL: '#ff5d68', redD: '#8a1a2e',
    skirt: '#7c1c34', skirtL: '#a6304b', skirtD: '#4c1022',
    sock: '#221b3b', sockL: '#3a3168', sockD: '#16122a',
    guard: '#221b3b', guardL: '#3a3168',
    shoe: '#c9263b', sole: '#3a1420', gold: '#ffc861',
  };

  // ---------- Zeichenhilfen (Einheiten = Spielpixel, Ursprung = Füße) ----------
  function fill(col) { bx.fillStyle = col; }
  function circle(x, y, r, col) { fill(col); bx.beginPath(); bx.arc(x, y, Math.max(0.01, r), 0, TAU); bx.fill(); }
  function ell(x, y, rx, ry, rot, col) { fill(col); bx.beginPath(); bx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); bx.fill(); }
  function poly(pts, col) {
    fill(col); bx.beginPath(); bx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) bx.lineTo(pts[i][0], pts[i][1]);
    bx.closePath(); bx.fill();
  }
  function capsule(ax, ay, bx2, by2, ra, rb, col) {
    const dx = bx2 - ax, dy = by2 - ay, l = Math.hypot(dx, dy) || 0.001, nx = -dy / l, ny = dx / l;
    poly([[ax + nx * ra, ay + ny * ra], [bx2 + nx * rb, by2 + ny * rb], [bx2 - nx * rb, by2 - ny * rb], [ax - nx * ra, ay - ny * ra]], col);
    circle(ax, ay, ra, col); circle(bx2, by2, rb, col);
  }
  // Haarsträhne: von Basis (a..b) zu einer Spitze, leicht gebogen
  function clump(ax, ay, bx2, by2, tx, ty, bend, col) {
    fill(col); bx.beginPath(); bx.moveTo(ax, ay);
    bx.quadraticCurveTo((ax + tx) / 2 - bend, (ay + ty) / 2, tx, ty);
    bx.quadraticCurveTo((bx2 + tx) / 2 + bend * 0.3, (by2 + ty) / 2, bx2, by2);
    bx.closePath(); bx.fill();
  }
  function ik(hx, hy, fx, fy, len, bend) {
    const dx = fx - hx, dy = fy - hy, dd = Math.hypot(dx, dy) || 0.001, d = Math.min(dd, len * 2 - 0.01);
    const mx = hx + dx * (d / dd) / 2, my = hy + dy * (d / dd) / 2;
    const h = Math.sqrt(Math.max(0, len * len - (d / 2) * (d / 2)));
    return { x: mx - (dy / dd) * h * bend, y: my + (dx / dd) * h * bend };
  }

  // ---------- Posen ----------
  G.foxPose = function (anim, t, o = {}) {
    const p = { ux: 0, uy: 0, hx: 0, hy: 0, skirt: 0, earF: 0, earB: 0, hair: 0, legs: [], arms: [] };
    let feet, hands, hipY = 0;
    if (anim === 'run') {
      const ph = t * TAU * 1.9;
      hipY = -Math.abs(Math.sin(ph)) * 1.1 + 0.4;
      p.ux = 1.6; p.uy = hipY; p.skirt = -1.3; p.earF = -0.9; p.earB = -1.2; p.hair = -1.5;
      feet = [0, 1].map((i) => { const a = ph + i * Math.PI; return { x: Math.sin(a) * 6.2 + 0.6, y: -Math.max(0, -Math.cos(a)) * 5.2 }; });
      hands = [0, 1].map((i) => { const a = ph + (1 - i) * Math.PI; return { x: Math.sin(a) * 4.6 + 1.2, y: -17.5 - Math.max(0, Math.sin(a)) * 2.5 }; });
    } else if (anim === 'jump') {
      p.ux = 0.6; p.uy = -0.5; p.skirt = 0.8; p.earF = -0.6; p.earB = -1; p.hair = 1.2;
      feet = [{ x: -3.8, y: -5 }, { x: 3.2, y: -6.5 }];
      hands = [{ x: -6, y: -23 }, { x: 5, y: -21 }];
    } else if (anim === 'fall') {
      p.ux = 0.3; p.skirt = 1.4; p.earF = 0.8; p.earB = 0.6; p.hair = 2.2;
      feet = [{ x: -3, y: -0.6 }, { x: 3.8, y: -2.6 }];
      hands = [{ x: -6.5, y: -26 }, { x: 6, y: -25 }];
    } else if (anim === 'wall') {
      p.ux = -0.6; p.skirt = 0.6; p.earF = 0.4; p.hair = 1.6;
      feet = [{ x: -4.6, y: -5 }, { x: 0.8, y: 0 }];
      hands = [{ x: -5.2, y: -22 }, { x: 3.4, y: -17 }];
    } else {
      const br = Math.sin(t * 2.2);
      p.uy = br * 0.35; p.earF = Math.sin(t * 1.3) * 0.25 + ((t % 4.2) < 0.12 ? 1.2 : 0); p.earB = Math.sin(t * 1.1 + 1) * 0.2;
      p.hair = Math.sin(t * 1.6) * 0.4;
      feet = [{ x: -2.4, y: 0 }, { x: 2.6, y: 0 }];
      hands = [{ x: -3.4, y: -15.4 + br * 0.2 }, { x: 3.2, y: -15.8 + br * 0.2 }];
    }
    for (let i = 0; i < 2; i++) {
      const hip = { x: i ? 1.4 : -1.6, y: -14 + hipY };
      const f = feet[i];
      p.legs.push({ hip, knee: ik(hip.x, hip.y, f.x, f.y, 7.3, -1), foot: f });
      const sh = { x: (i ? 1.9 : -2.1) + p.ux, y: -24 + p.uy };
      let hd = { x: hands[i].x + p.ux * 0.6, y: hands[i].y + p.uy };
      if (i === 1 && o.throwT > 0) hd = { x: sh.x + o.aimX * 8.5, y: sh.y + o.aimY * 8.5 };
      p.arms.push({ sh, el: ik(sh.x, sh.y, hd.x, hd.y, 4.9, 1), hand: hd });
    }
    return p;
  };

  // ---------- Teile ----------
  function drawTail(pts, face) {
    if (!pts) return;
    const R = [2, 3, 3.7, 3.9, 3.4, 2.3];
    const L = pts.map((p) => ({ x: p.x * face, y: p.y }));
    for (let i = 1; i < L.length; i++) capsule(L[i - 1].x, L[i - 1].y + 0.9, L[i].x, L[i].y + 0.9, R[i - 1], R[i], C.hairD);
    for (let i = 1; i < L.length; i++) capsule(L[i - 1].x, L[i - 1].y + 0.3, L[i].x, L[i].y + 0.3, R[i - 1] * 0.95, R[i] * 0.95, C.hairS);
    for (let i = 1; i < L.length; i++) capsule(L[i - 1].x + 0.2, L[i - 1].y - 0.5, L[i].x + 0.2, L[i].y - 0.5, R[i - 1] * 0.78, R[i] * 0.78, C.hair);
    // Fellbüschel an den Seiten
    for (let i = 2; i < L.length - 1; i++) {
      const a = L[i], b = L[i - 1], dx = a.x - b.x, dy = a.y - b.y, l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l, r = R[i];
      poly([[a.x + nx * r * 0.7, a.y + ny * r * 0.7], [a.x + nx * (r + 1.3) - dx / l * 1.5, a.y + ny * (r + 1.3) - dy / l * 1.5], [a.x + nx * r * 0.6 - dx / l * 2.5, a.y + ny * r * 0.6 - dy / l * 2.5]], C.hairS);
    }
    const tip = L[L.length - 1], pre = L[L.length - 2];
    capsule(G.lerp(pre.x, tip.x, 0.4), G.lerp(pre.y, tip.y, 0.4), tip.x, tip.y, 2.3, 1.6, C.earIn);
    circle(tip.x + (tip.x - pre.x) * 0.25, tip.y + (tip.y - pre.y) * 0.25, 1.1, C.earIn);
  }

  function drawRibbon(pts, face, ux, uy) {
    const ax = -5.6 + ux, ay = -29 + uy;
    if (pts) {
      const L = pts.map((p) => ({ x: p.x * face, y: p.y }));
      for (let i = 1; i < L.length; i++) capsule(L[i - 1].x, L[i - 1].y, L[i].x, L[i].y, 0.75, 0.65, i % 2 ? C.red : C.redD);
      const e = L[L.length - 1]; poly([[e.x - 0.9, e.y], [e.x + 0.9, e.y], [e.x, e.y + 1.6]], C.red);
    }
    ell(ax - 1.4, ay - 1.2, 1.6, 1.1, -0.5, C.red);
    ell(ax - 1.2, ay + 1.2, 1.5, 1, 0.5, C.redD);
    circle(ax, ay, 0.9, C.redL);
  }

  function drawLeg(l, back) {
    const s = back ? C.sockD : C.sock, sl = back ? C.sock : C.sockL;
    capsule(l.hip.x, l.hip.y, l.knee.x, l.knee.y, 2.4, 1.9, s);
    capsule(l.knee.x, l.knee.y, l.foot.x, l.foot.y - 1, 1.9, 1.3, s);
    capsule(l.hip.x + 0.8, l.hip.y + 1, l.knee.x + 0.7, l.knee.y, 0.8, 0.6, sl);
    capsule(l.knee.x + 0.6, l.knee.y + 0.5, l.foot.x + 0.4, l.foot.y - 1.6, 0.6, 0.4, sl);
    // Schuh
    ell(l.foot.x + 0.9, l.foot.y - 0.9, 2.3, 1.15, 0, back ? C.redD : C.shoe);
    poly([[l.foot.x - 1.2, l.foot.y - 0.3], [l.foot.x + 3.1, l.foot.y - 0.3], [l.foot.x + 3, l.foot.y + 0.2], [l.foot.x - 1.2, l.foot.y + 0.2]], C.sole);
    circle(l.foot.x + 1.6, l.foot.y - 1.4, 0.45, back ? C.red : C.redL);
  }

  function drawArm(a, back) {
    const top = back ? C.topD : C.top, topL = back ? C.top : C.topL;
    // Oberarm mit weitem Kimonoärmel
    capsule(a.sh.x, a.sh.y, a.el.x, a.el.y, 1.8, 1.6, top);
    const ex = a.el.x, ey = a.el.y;
    poly([[ex - 1.9, ey - 1.2], [ex + 1.9, ey - 1.2], [ex + 1.6, ey + 2.9], [ex - 2.3, ey + 2.3]], top);
    poly([[ex - 2.3, ey + 2.3], [ex + 1.6, ey + 2.9], [ex + 1.5, ey + 3.6], [ex - 2.4, ey + 3]], back ? C.redD : C.red);
    capsule(a.sh.x + 0.5, a.sh.y - 0.6, ex + 0.5, ey - 0.6, 0.6, 0.5, topL);
    // Unterarm mit Armschutz, Hand
    capsule(ex, ey, a.hand.x, a.hand.y, 1.3, 1.1, back ? C.sockD : C.guard);
    capsule(ex + 0.4, ey - 0.4, a.hand.x + 0.3, a.hand.y - 0.5, 0.45, 0.35, back ? C.guard : C.guardL);
    circle(a.hand.x, a.hand.y, 1.35, back ? C.skinS : C.skin);
  }

  function drawBody(p) {
    const ux = p.ux, uy = p.uy, sk = p.skirt;
    // Rock (Hakama, kurz, gefaltet)
    const w0 = -14.5 + uy * 0.5;
    poly([[-4.3, -18 + uy], [3.9, -18 + uy], [5.6 + sk * 0.4, w0 + 3.6], [-6.6 + sk, w0 + 3.9]], C.skirt);
    poly([[-6.6 + sk, w0 + 3.9], [5.6 + sk * 0.4, w0 + 3.6], [5.8 + sk * 0.4, w0 + 4.6], [-6.8 + sk, w0 + 4.9]], C.skirtL);
    [[-2.4, -4.3], [0.2, -1.4], [2.5, 1.9]].forEach(([a, b]) => poly([[a, -17.6 + uy], [a + 0.7, -17.6 + uy], [b + 0.8 + sk * 0.6, w0 + 4.2], [b + sk * 0.6, w0 + 4.2]], C.skirtD));
    // Oberkörper
    poly([[-3.7 + ux, -25 + uy], [3.5 + ux, -25 + uy], [3.1, -17.4 + uy], [-3.3, -17.4 + uy]], C.top);
    poly([[1.2 + ux, -24.8 + uy], [3.5 + ux, -24.8 + uy], [3.1, -17.6 + uy], [1.6, -17.6 + uy]], C.topL);
    poly([[-3.7 + ux, -25 + uy], [-2.4 + ux, -25 + uy], [-2.1, -17.4 + uy], [-3.3, -17.4 + uy]], C.topD);
    // Kragen
    poly([[-0.6 + ux, -25.2 + uy], [2.2 + ux, -25.2 + uy], [1.4 + ux * 0.8, -21.2 + uy], [0.6 + ux * 0.8, -21.4 + uy]], C.collar);
    poly([[0.6 + ux, -25 + uy], [1.6 + ux, -25 + uy], [1.2 + ux * 0.8, -22.4 + uy]], C.red);
    poly([[-0.6 + ux, -25.2 + uy], [0.2 + ux, -25.2 + uy], [0.6 + ux * 0.8, -21.4 + uy]], C.collarS);
    // Obi mit Schleife hinten
    poly([[-3.5 + ux * 0.3, -19.8 + uy], [3.3 + ux * 0.3, -19.8 + uy], [3.2, -17.3 + uy], [-3.4, -17.3 + uy]], C.red);
    poly([[-3.5 + ux * 0.3, -19.8 + uy], [3.3 + ux * 0.3, -19.8 + uy], [3.3 + ux * 0.3, -19.1 + uy], [-3.5 + ux * 0.3, -19.1 + uy]], C.redL);
    poly([[-0.8, -18.6 + uy], [2.2, -18.6 + uy], [2.2, -18 + uy], [-0.8, -18 + uy]], C.gold);
    ell(-4.9, -19.6 + uy, 1.9, 1.2, -0.6, C.red);
    ell(-4.9, -17.6 + uy, 1.8, 1.1, 0.5, C.redD);
    capsule(-4.6, -17.8 + uy, -5.6 + sk * 0.5, -14 + uy, 0.8, 0.6, C.red);
    circle(-3.9, -18.6 + uy, 0.9, C.redL);
  }

  function drawHead(p, blink) {
    const hx = Math.round(p.ux + p.hx), hy = Math.round(p.uy + p.hy);
    bx.save(); bx.translate(hx, hy);
    bx.translate(0.6, -25.5); bx.scale(1.14, 1.14); bx.translate(-0.6, 25.5);
    // Hals
    poly([[-0.7, -26.6], [1.4, -26.6], [1.3, -24.6], [-0.6, -24.6]], C.skinS);
    // Lange Haare hinten
    const hs = p.hair;
    clump(-5.4, -32, -1.8, -27.2, -7.2 - hs, -20.5, 1.2, C.hairD);
    clump(-5, -31.5, -2.4, -27.5, -6 - hs * 0.8, -21.5, 0.8, C.hairS);
    clump(-4, -31, -2.2, -28, -4.4 - hs * 0.6, -22.8, 0.5, C.hair);
    // Hinteres Ohr
    const eb = p.earB;
    poly([[-5.8, -34.2], [-1.2, -37], [-6.2 + eb, -43.4]], C.hairS);
    poly([[-4.9, -35], [-2.3, -36.6], [-5.4 + eb * 0.9, -41.4]], C.earInD);
    // Hinterkopf (Schattierung in drei Stufen)
    ell(-0.2, -30.8, 5.9, 6.3, 0, C.hairD);
    ell(0.1, -31.3, 5.8, 6.1, 0, C.hairS);
    ell(0.6, -32.1, 5.4, 5.4, 0, C.hair);
    // Gesicht
    poly([[-0.4, -33.4], [5.3, -33.4], [5.7, -30.2], [5.6, -28.6], [4.7, -26.6], [2.9, -25.3], [0.7, -25.6], [-0.6, -28]], C.skin);
    poly([[-0.4, -33.4], [5.3, -33.4], [5.5, -32], [-0.5, -31.8]], C.skinS);
    poly([[5.6, -30.2], [6.2, -29.4], [5.6, -28.9]], C.skin);
    // Auge
    if (blink) {
      poly([[2.2, -30.1], [5, -30.4], [5, -29.6], [2.4, -29.5]], C.lash);
    } else {
      ell(2.6, -30.2, 0.55, 1.3, 0, C.white);
      ell(3.75, -30.3, 1.1, 1.6, 0, C.iris);
      ell(3.75, -31.1, 1.05, 0.8, 0, C.irisD);
      ell(3.9, -29.5, 0.7, 0.45, 0, C.irisL);
      circle(3.3, -31.3, 0.5, C.white);
      poly([[2, -32.9], [5, -33.1], [5.1, -32], [2.2, -31.9]], C.lash);
      poly([[4.6, -33], [5.6, -33.5], [5.2, -32.3]], C.lash);
    }
    ell(4.3, -28.3, 0.95, 0.42, 0, C.blush);
    ell(4.9, -26.9, 0.42, 0.26, 0, C.mouth);
    // Pony und Seitensträhne
    poly([[-1.2, -38.2], [4.2, -37.8], [6.1, -34.6], [5.8, -33], [-1, -33]], C.hair);
    clump(-0.8, -34.5, 1.6, -34.5, 0.4, -30.6, 0.3, C.hairS);
    clump(1.2, -35, 3.6, -34.6, 2.4, -31, 0.4, C.hair);
    clump(3.2, -34.6, 5.4, -34.2, 4.6, -31.6, 0.4, C.hairS);
    clump(4.6, -34.4, 6.2, -33.6, 6, -32.1, 0.2, C.hair);
    poly([[1.5, -35.2], [2.1, -35.1], [2.3, -31.6]], C.hairS);
    clump(-1, -33, 0.9, -33, 0.6, -24.8, -0.2, C.hairS);
    clump(-0.6, -33, 0.7, -33, 0.3, -25.8, -0.1, C.hair);
    // Vorderes Ohr
    const ef = p.earF;
    poly([[-1.4, -36.6], [4, -36.4], [0.9 + ef, -44.4]], C.hair);
    poly([[-0.3, -37], [2.9, -36.8], [1 + ef * 0.9, -42.4]], C.earIn);
    poly([[0.2, -37.1], [2, -37], [0.5 + ef * 0.5, -39.2]], C.hair);
    poly([[-1.4, -36.6], [0, -36.8], [0.9 + ef, -44.4]], C.hairS);
    // Glanzlicht im Haar
    capsule(-2.6, -35.4, 0, -36.6, 0.4, 0.4, C.white);
    bx.restore();
  }

  function drawAll(face, p, o) {
    drawTail(o.tail, face);
    drawRibbon(o.ribbon, face, Math.round(p.ux + p.hx), Math.round(p.uy + p.hy));
    drawArm(p.arms[0], true);
    drawLeg(p.legs[0], true);
    drawLeg(p.legs[1], false);
    drawBody(p);
    drawHead(p, o.blink);
    drawArm(p.arms[1], false);
  }

  // ---------- Herunterrechnen auf Pixel + farbiger Umriss ----------
  const keys = new Int32Array(16), cnt = new Int32Array(16);
  const solid = new Uint8Array(BW * BH);
  function downsample() {
    const W2 = BW * SS, src = bx.getImageData(0, 0, W2, BH * SS).data, d = imgData.data;
    d.fill(0); solid.fill(0);
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      let n = 0, op = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const i = ((y * SS + sy) * W2 + x * SS + sx) * 4;
        if (src[i + 3] < 128) continue;
        op++;
        const k = (src[i] << 16) | (src[i + 1] << 8) | src[i + 2];
        let j = 0;
        while (j < n && keys[j] !== k) j++;
        if (j === n) { keys[n] = k; cnt[n] = 1; n++; } else cnt[j]++;
      }
      if (op < 7) continue;
      let best = 0;
      for (let j = 1; j < n; j++) if (cnt[j] > cnt[best]) best = j;
      const k = keys[best], o = (y * BW + x) * 4;
      d[o] = (k >> 16) & 255; d[o + 1] = (k >> 8) & 255; d[o + 2] = k & 255; d[o + 3] = 255;
      solid[y * BW + x] = 1;
    }
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      if (solid[y * BW + x]) continue;
      let src2 = -1;
      if (y + 1 < BH && solid[(y + 1) * BW + x]) src2 = (y + 1) * BW + x;
      else if (x > 0 && solid[y * BW + x - 1]) src2 = y * BW + x - 1;
      else if (x + 1 < BW && solid[y * BW + x + 1]) src2 = y * BW + x + 1;
      else if (y > 0 && solid[(y - 1) * BW + x]) src2 = (y - 1) * BW + x;
      if (src2 < 0) continue;
      const o = (y * BW + x) * 4, s = src2 * 4;
      d[o] = d[s] * 0.26 + 14; d[o + 1] = d[s + 1] * 0.2 + 8; d[o + 2] = d[s + 2] * 0.3 + 28; d[o + 3] = 255;
    }
    out.x.putImageData(imgData, 0, 0);
  }

  // Rendert die Figur; Rückgabe ist eine gemeinsam genutzte Leinwand (sofort zeichnen!).
  G.foxRender = function (face, pose, o = {}) {
    bx.setTransform(1, 0, 0, 1, 0, 0);
    bx.clearRect(0, 0, big.width, big.height);
    bx.setTransform(SS * face, 0, 0, SS, OX * SS + (face < 0 ? SS : 0), OY * SS);
    drawAll(face, pose, o);
    bx.setTransform(1, 0, 0, 1, 0, 0);
    downsample();
    return out.c;
  };
  G.drawFox = function (ctx, ox, oy, face, pose, o) {
    ctx.drawImage(G.foxRender(face, pose, o), Math.round(ox) - OX, Math.round(oy) - OY);
  };
  // Eigene Kopie (für Nachbilder, Titelbild), optional einfarbig
  G.foxCanvas = function (face, pose, o, tint) {
    const src = G.foxRender(face, pose, o || {});
    const k = G.canvas(BW, BH);
    k.x.drawImage(src, 0, 0);
    if (tint) { k.x.globalCompositeOperation = 'source-in'; k.x.fillStyle = tint; k.x.fillRect(0, 0, BW, BH); }
    return k.c;
  };
  G.foxCanvas.OX = OX; G.foxCanvas.OY = OY;

  // Kunai als Pixel-Linie entlang der Flugrichtung.
  G.drawKunai = function (ctx, x, y, dx, dy, alpha = 1) {
    ctx.globalAlpha = alpha;
    const cols = ['#ffffff', '#ffffff', '#d6d9e6', '#a9aec4', '#8d92aa', '#5c6078', '#3b3e52', '#d8283a', '#d8283a', '#ff5a64'];
    for (let i = 0; i < cols.length; i++) {
      ctx.fillStyle = cols[i];
      ctx.fillRect(Math.round(x - dx * i), Math.round(y - dy * i), 1, 1);
    }
    ctx.fillStyle = '#7a1426';
    ctx.fillRect(Math.round(x - dx * 10 - dy), Math.round(y - dy * 10 + dx), 1, 1);
    ctx.fillRect(Math.round(x - dx * 11 + dy), Math.round(y - dy * 11 - dx), 1, 1);
    ctx.globalAlpha = 1;
  };
})();
