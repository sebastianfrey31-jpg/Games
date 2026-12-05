'use strict';
// Parallax-Hintergrund: Nachthimmel, Mond, Berge, Pagoden, Bambus, Blütenblätter.
(function () {
  const B = G.bg = {};
  const LW = 480, LH = 280;

  function ridge(x, waves, base) {
    let y = base;
    for (const w of waves) y += Math.sin((x / LW) * Math.PI * 2 * w[0] + w[1]) * w[2];
    return Math.round(y);
  }
  function pagoda(x, cx, by, tiers, col) {
    let w = 30, y = by;
    x.fillStyle = col;
    for (let t = 0; t < tiers; t++) {
      x.fillRect(cx - w / 2 + 5, y - 9, w - 10, 9);
      x.fillRect(cx - w / 2, y - 11, w, 2);
      x.fillRect(cx - w / 2 + 2, y - 12, w - 4, 1);
      x.fillRect(cx - w / 2 - 2, y - 12, 2, 1); x.fillRect(cx + w / 2, y - 12, 2, 1);
      y -= 12; w -= 6;
    }
    x.fillRect(cx - 1, y - 10, 2, 10);
    x.fillRect(cx - 2, y - 6, 4, 1); x.fillRect(cx - 2, y - 3, 4, 1);
  }
  function torii(x, cx, by, col) {
    x.fillStyle = col;
    x.fillRect(cx - 12, by - 28, 3, 28); x.fillRect(cx + 9, by - 28, 3, 28);
    x.fillRect(cx - 17, by - 31, 34, 3); x.fillRect(cx - 18, by - 32, 3, 1); x.fillRect(cx + 15, by - 32, 3, 1);
    x.fillRect(cx - 14, by - 23, 28, 2);
  }

  B.build = function () {
    const r = G.rng(1337);
    // Himmel
    const s = G.canvas(G.W, G.H);
    const gr = s.x.createLinearGradient(0, 0, 0, G.H);
    gr.addColorStop(0, '#07050f'); gr.addColorStop(0.55, '#170f2b'); gr.addColorStop(1, '#3a1734');
    s.x.fillStyle = gr; s.x.fillRect(0, 0, G.W, G.H);
    for (let i = 0; i < 90; i++) {
      s.x.globalAlpha = 0.25 + r() * 0.7;
      s.x.fillStyle = r() < 0.15 ? '#ffd9e0' : '#e8e4ff';
      s.x.fillRect((r() * G.W) | 0, (r() * G.H * 0.7) | 0, 1, 1);
    }
    s.x.globalAlpha = 1;
    B.sky = s.c;
    B.twinkle = [];
    for (let i = 0; i < 14; i++) B.twinkle.push({ x: (r() * G.W) | 0, y: (r() * 100) | 0, p: r() * 6 });

    // Mond
    const m = G.canvas(80, 80);
    const mg = m.x.createRadialGradient(40, 40, 10, 40, 40, 40);
    mg.addColorStop(0, 'rgba(255,220,200,0.35)'); mg.addColorStop(1, 'rgba(255,120,140,0)');
    m.x.fillStyle = mg; m.x.fillRect(0, 0, 80, 80);
    for (let y = -15; y <= 15; y++) for (let x = -15; x <= 15; x++) {
      const d = x * x + y * y;
      if (d <= 225) {
        m.x.fillStyle = d > 190 ? '#e9cfb0' : '#f6e8cf';
        m.x.fillRect(40 + x, 40 + y, 1, 1);
      }
    }
    m.x.fillStyle = '#e2c9a8';
    [[-5, -4, 4], [4, 3, 3], [-2, 7, 2], [6, -6, 2]].forEach(([cx, cy, cr]) => {
      for (let y = -cr; y <= cr; y++) for (let x = -cr; x <= cr; x++) if (x * x + y * y <= cr * cr) m.x.fillRect(40 + cx + x, 40 + cy + y, 1, 1);
    });
    B.moon = m.c;

    // Ferne Berge
    const far = G.canvas(LW, LH);
    const wf = [[1, 0.3, 14], [3, 1.2, 9], [7, 2.1, 4], [13, 0.7, 2]];
    for (let x = 0; x < LW; x++) {
      const h = ridge(x, wf, 118);
      far.x.fillStyle = '#1f1638'; far.x.fillRect(x, h, 1, LH - h);
      far.x.fillStyle = '#2c2050'; far.x.fillRect(x, h, 1, 2);
    }
    const mist = far.x.createLinearGradient(0, 130, 0, 200);
    mist.addColorStop(0, 'rgba(80,40,90,0)'); mist.addColorStop(1, 'rgba(80,40,90,0.35)');
    far.x.fillStyle = mist; far.x.fillRect(0, 130, LW, 70);

    // Mittlere Ebene mit Pagoden
    const mid = G.canvas(LW, LH);
    const wm = [[2, 2.0, 8], [5, 0.4, 5], [11, 1.3, 2]];
    const midCol = '#150f28';
    for (let x = 0; x < LW; x++) { const h = ridge(x, wm, 160); mid.x.fillStyle = midCol; mid.x.fillRect(x, h, 1, LH - h); }
    [[70, 4], [260, 3], [395, 5]].forEach(([cx, t]) => pagoda(mid.x, cx, ridge(cx, wm, 160) + 2, t, midCol));
    for (let i = 0; i < 40; i++) {
      const cx = (r() * LW) | 0, by = ridge(cx, wm, 160), rr = 4 + ((r() * 5) | 0);
      for (let y = -rr; y <= rr; y++) for (let x = -rr; x <= rr; x++) if (x * x + y * y <= rr * rr) mid.x.fillRect((cx + x + LW) % LW, by + y - rr / 2, 1, 1);
    }
    // Fenster mit Licht in den Pagoden
    mid.x.fillStyle = '#ff9f5a';
    [[70, 4], [260, 3], [395, 5]].forEach(([cx, t]) => { const by = ridge(cx, wm, 160) + 2; for (let k = 0; k < t; k++) if (r() < 0.7) mid.x.fillRect(cx - 1, by - 6 - k * 12, 2, 2); });

    // Nahe Ebene: Bambus und Torii
    const near = G.canvas(LW, LH);
    const nCol = '#0d0918';
    const wn = [[1, 1.0, 5], [4, 2.2, 3]];
    for (let x = 0; x < LW; x++) { const h = ridge(x, wn, 205); near.x.fillStyle = nCol; near.x.fillRect(x, h, 1, LH - h); }
    torii(near.x, 330, ridge(330, wn, 205) + 1, nCol);
    for (let i = 0; i < 26; i++) {
      const cx = (r() * LW) | 0;
      if (Math.abs(cx - 330) < 26) continue;
      const top = 70 + ((r() * 110) | 0);
      near.x.fillStyle = nCol;
      near.x.fillRect(cx, top, 2, LH - top);
      for (let y = top + 8; y < LH; y += 11 + ((r() * 4) | 0)) near.x.fillRect(cx - 1, y, 4, 1);
      for (let k = 0; k < 4; k++) {
        const ly = top + k * 6 + ((r() * 4) | 0), dir = r() < 0.5 ? -1 : 1;
        for (let j = 0; j < 6; j++) near.x.fillRect(cx + 1 + dir * (j + 1), ly + (j >> 1), 1, 1);
      }
    }
    B.layers = [
      { img: far.c, f: 0.08, y: 0, fy: 0.08 },
      { img: mid.c, f: 0.2, y: 0, fy: 0.2 },
      { img: near.c, f: 0.4, y: 0, fy: 0.42 },
    ];

    // Blütenblätter im Wind
    B.petals = [];
    for (let i = 0; i < 34; i++) B.petals.push({ x: r() * G.W, y: r() * G.H, vx: -8 - r() * 14, vy: 6 + r() * 10, p: r() * 6, z: 0.4 + r() * 0.8 });
    B.lastCam = null;

    // Vignette
    const v = G.canvas(G.W, G.H);
    const vg = v.x.createRadialGradient(G.W / 2, G.H / 2, 60, G.W / 2, G.H / 2, 200);
    vg.addColorStop(0, 'rgba(5,3,12,0)'); vg.addColorStop(1, 'rgba(5,3,12,0.6)');
    v.x.fillStyle = vg; v.x.fillRect(0, 0, G.W, G.H);
    B.vignette = v.c;
  };

  B.draw = function (ctx, cam, t) {
    ctx.drawImage(B.sky, 0, 0);
    for (const s of B.twinkle) {
      ctx.globalAlpha = 0.5 + Math.sin(t * 2 + s.p) * 0.5;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(s.x, s.y, 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(B.moon, 222 - Math.round(cam.x * 0.02 % 40), Math.round(-6 - cam.y * 0.03));
    for (const l of B.layers) {
      const ox = -Math.round((cam.x * l.f) % LW);
      const oy = Math.round(l.y - cam.y * l.fy);
      for (let x = ox; x < G.W; x += LW) ctx.drawImage(l.img, x, oy);
    }
  };

  B.updatePetals = function (dt, cam, t) {
    const dx = B.lastCam ? cam.x - B.lastCam.x : 0, dy = B.lastCam ? cam.y - B.lastCam.y : 0;
    B.lastCam = { x: cam.x, y: cam.y };
    for (const p of B.petals) {
      p.x += (p.vx + Math.sin(t * 1.5 + p.p) * 10) * dt - dx * p.z;
      p.y += p.vy * dt - dy * p.z;
      if (p.x < -4) p.x += G.W + 8; if (p.x > G.W + 4) p.x -= G.W + 8;
      if (p.y > G.H + 4) p.y -= G.H + 8; if (p.y < -4) p.y += G.H + 8;
    }
  };
  B.drawPetals = function (ctx, t) {
    for (const p of B.petals) {
      ctx.fillStyle = p.z > 0.9 ? '#ff7d9a' : '#c4506e';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      if (Math.sin(t * 4 + p.p) > 0) ctx.fillRect(Math.round(p.x) + 1, Math.round(p.y), 1, 1);
    }
  };
})();
