'use strict';
// Kulisse und Atmosphäre: Tempelbauten im Hintergrund, hängende Papierlaternen,
// Licht und Dunkelheit, Glühwürmchen, Mondstrahlen, Gras im Vordergrund, Zweige am Bildrand.
(function () {
  const T = G.T, L = G.level;
  const D = G.deco = { lights: [], hanging: [], grass: [], flies: [], branches: [] };
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return (h ^ (h >>> 16)) / 4294967296; };

  const BC = {
    pillar: '#3d1526', pillarHi: '#5a2234', wall: '#181223', beam: '#2a1020',
    paper: '#6b4634', paperHi: '#8a5c40', grid: '#2a1820',
    roof: '#140f22', roofHi: '#2e2546', roofTile: '#1d1730', gold: '#8a6a32',
  };

  // ---------- Bauteile (pixelgenau, ohne Kantenglättung) ----------
  function roof(x, left, right, eaveY, rise, thick) {
    for (let px = Math.floor(left); px <= Math.ceil(right); px++) {
      const u = Math.abs(((px - left) / (right - left)) * 2 - 1);
      let top = eaveY - rise * (1 - Math.pow(u, 0.55));
      let curl = u > 0.9 ? (u - 0.9) * 10 * 4 : 0;
      top -= curl;
      const bot = eaveY + thick - curl * 0.8;
      x.fillStyle = BC.roof; x.fillRect(px, Math.round(top), 1, Math.max(1, Math.round(bot - top)));
      x.fillStyle = BC.roofHi; x.fillRect(px, Math.round(top), 1, 1);
      x.fillStyle = BC.roofTile;
      for (let y = Math.round(top) + 3; y < bot - 1; y += 3) x.fillRect(px, y, 1, 1);
      if (px % 4 === 0) { x.fillStyle = '#0c0816'; x.fillRect(px, Math.round(bot) - 1, 1, 1); }
    }
    x.fillStyle = BC.gold;
    x.fillRect(Math.round(left) - 1, Math.round(eaveY - 4 - rise * 0.05), 2, 2);
    x.fillRect(Math.round(right), Math.round(eaveY - 4 - rise * 0.05), 2, 2);
  }
  function shoji(x, sx, sy, w, h) {
    x.fillStyle = BC.paper; x.fillRect(sx, sy, w, h);
    x.fillStyle = BC.paperHi; x.fillRect(sx + 1, sy + 1, w - 2, Math.floor(h / 2));
    x.fillStyle = BC.grid;
    for (let gx = sx; gx < sx + w; gx += 5) x.fillRect(gx, sy, 1, h);
    for (let gy = sy; gy < sy + h; gy += 6) x.fillRect(sx, gy, w, 1);
    x.fillRect(sx, sy + h - 1, w, 1); x.fillRect(sx + w - 1, sy, 1, h);
    D.lights.push({ x: sx + w / 2, y: sy + h / 2, r: Math.max(w, h) * 1.4, a: 0.55, warm: 0.12 });
  }
  function shrine(x, cx, gy, w, h) {
    const l = cx - w / 2;
    x.fillStyle = '#1f1830'; x.fillRect(l - 6, gy - 6, w + 12, 6);
    x.fillStyle = '#2f2646'; x.fillRect(l - 6, gy - 6, w + 12, 1);
    for (let i = 0; i < 4; i++) { x.fillStyle = '#2a223c'; x.fillRect(cx - 10 + i * 0, gy - 2 - i * 0, 20, 2); }
    x.fillStyle = BC.wall; x.fillRect(l, gy - 6 - h, w, h);
    const n = Math.max(2, Math.round(w / 34));
    for (let i = 0; i <= n; i++) {
      const px = Math.round(l + (w - 4) * i / n);
      x.fillStyle = BC.pillar; x.fillRect(px, gy - 6 - h, 4, h);
      x.fillStyle = BC.pillarHi; x.fillRect(px, gy - 6 - h, 1, h);
      if (i < n) {
        const nx = Math.round(l + (w - 4) * (i + 1) / n);
        shoji(x, px + 6, gy - 6 - h + 8, nx - px - 8, h - 14);
      }
    }
    x.fillStyle = BC.beam; x.fillRect(l - 2, gy - 10 - h, w + 4, 4);
    x.fillStyle = '#4a1a2a'; x.fillRect(l - 2, gy - 10 - h, w + 4, 1);
    roof(x, l - 20, l + w + 20, gy - 10 - h, 22, 6);
    roof(x, l + w * 0.2, l + w * 0.8, gy - 34 - h, 12, 4);
  }
  function torii(x, cx, gy, w, h) {
    const c = '#521624', ch = '#6e1e30', top = '#120a14';
    x.fillStyle = c; x.fillRect(cx - w / 2 + 6, gy - h, 5, h); x.fillRect(cx + w / 2 - 11, gy - h, 5, h);
    x.fillStyle = ch; x.fillRect(cx - w / 2 + 6, gy - h, 1, h); x.fillRect(cx + w / 2 - 11, gy - h, 1, h);
    x.fillStyle = c; x.fillRect(cx - w / 2 + 2, gy - h + 12, w - 4, 4);
    x.fillStyle = top;
    for (let px = cx - w / 2 - 6; px <= cx + w / 2 + 6; px++) {
      const u = Math.abs((px - cx) / (w / 2 + 6));
      const lift = u > 0.85 ? Math.round((u - 0.85) * 20) : 0;
      x.fillRect(px, gy - h - 4 - lift, 1, 5);
    }
    x.fillStyle = c; x.fillRect(cx - w / 2 - 2, gy - h + 1, w + 4, 3);
    x.fillStyle = '#2a1018'; x.fillRect(cx - 3, gy - h + 4, 6, 8);
    x.fillStyle = BC.gold; x.fillRect(cx - 2, gy - h + 6, 4, 4);
  }
  function pagoda(x, cx, gy, tiers) {
    let w = 64, y = gy;
    for (let t = 0; t < tiers; t++) {
      const bh = t === 0 ? 22 : 14;
      x.fillStyle = BC.wall; x.fillRect(cx - w / 2 + 8, y - bh, w - 16, bh);
      x.fillStyle = BC.pillar; x.fillRect(cx - w / 2 + 8, y - bh, 3, bh); x.fillRect(cx + w / 2 - 11, y - bh, 3, bh);
      if (t % 2 === 0) shoji(x, cx - 6, y - bh + 4, 12, bh - 8);
      roof(x, cx - w / 2 - 6, cx + w / 2 + 6, y - bh - 2, 8, 4);
      y -= bh + 10; w -= 10;
    }
    x.fillStyle = BC.gold; x.fillRect(cx - 1, y - 14, 2, 14);
    for (let i = 0; i < 4; i++) x.fillRect(cx - 3, y - 12 + i * 3, 6, 1);
  }
  function interior(x, l, r, top, bot) {
    x.fillStyle = '#150f20'; x.fillRect(l, top, r - l, bot - top);
    for (let px = l; px < r; px += 48) {
      x.fillStyle = BC.pillar; x.fillRect(px, top, 5, bot - top);
      x.fillStyle = BC.pillarHi; x.fillRect(px, top, 1, bot - top);
      if (px + 48 <= r) shoji(x, px + 10, top + 14, 30, bot - top - 24);
    }
    x.fillStyle = BC.beam; x.fillRect(l, top + 6, r - l, 4);
    x.fillStyle = '#4a1a2a'; x.fillRect(l, top + 6, r - l, 1);
  }
  function sakura(x, cx, gy, size) {
    const rnd = G.rng(cx * 7 + gy);
    x.fillStyle = '#1a0f1c';
    for (let y = 0; y < size * 1.6; y++) {
      const w = Math.max(2, Math.round(7 - y / (size * 0.35)));
      x.fillRect(Math.round(cx + Math.sin(y / 14) * 4 - w / 2), gy - y, w, 1);
    }
    const top = gy - size * 1.6;
    for (let k = 0; k < 5; k++) {
      const dir = k % 2 ? 1 : -1, len = size * (0.5 + rnd() * 0.5), sy = top + 10 + k * 8;
      for (let j = 0; j < len; j++) x.fillRect(Math.round(cx + dir * j), Math.round(sy - j * 0.5 + Math.sin(j / 6) * 2), 2, 1);
    }
    const cols = ['#4a1f40', '#5e2850', '#7a3666', '#9a4a7e'];
    for (let n = 0; n < 16; n++) {
      const bx = cx + (rnd() - 0.5) * size * 2.2, by = top + (rnd() - 0.4) * size * 0.9, rr = size * (0.2 + rnd() * 0.18);
      for (let yy = -rr; yy <= rr; yy++) for (let xx = -rr; xx <= rr; xx++) {
        if (xx * xx + yy * yy * 1.5 > rr * rr) continue;
        const v = (-yy / rr) * 0.6 + (-xx / rr) * 0.2 + (rnd() - 0.5) * 0.5;
        x.fillStyle = cols[Math.max(0, Math.min(3, Math.round(1.2 + v * 1.6)))];
        x.fillRect(Math.round(bx + xx), Math.round(by + yy), 1, 1);
      }
    }
  }

  // ---------- Aufbau ----------
  D.build = function () {
    D.lights = []; D.hanging = []; D.grass = []; D.flies = []; D.branches = [];
    const k = G.canvas(L.pw, L.ph), x = k.x;
    // Standorte passend zum Testlevel (Kachel-Koordinaten)
    shrine(x, 9.5 * T, 18 * T, 150, 52);
    torii(x, 26 * T, 18 * T, 70, 84);
    pagoda(x, 40 * T, 7 * T, 3);
    interior(x, 57 * T, 66 * T, 3 * T, 8 * T);
    interior(x, 67 * T, 72 * T, 3 * T, 8 * T);
    sakura(x, 88.5 * T, 8 * T, 46);
    torii(x, 51 * T, 21 * T, 90, 130);
    D.back = k.c;

    // Hängende Papierlaternen (dynamisch)
    const hang = (tx, anchorY, len) => D.hanging.push({ x: tx * T, y: anchorY, len, ph: hash(tx, len) * 6 });
    hang(4.2, 18 * T - 62 + 4, 8); hang(14.8, 18 * T - 62 + 4, 8);
    hang(60, 3 * T + 10, 14); hang(64.5, 3 * T + 10, 20); hang(69.5, 3 * T, 16);
    hang(74.5, 3 * T, 40); hang(78.5, 3 * T, 26); hang(82.5, 3 * T, 46);

    // Grashalme im Vordergrund
    for (let ty = 1; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
      if (!L.solid(tx, ty) || L.solid(tx, ty - 1)) continue;
      for (let i = 0; i < 5; i++) {
        const gx = tx * T + ((hash(tx * 5 + i, ty) * 16) | 0);
        D.grass.push({ x: gx, y: ty * T, h: 2 + ((hash(gx, ty * 3) * 4) | 0), ph: hash(gx, 9) * 6, c: hash(gx, 1) < 0.5 ? '#3c6e5c' : '#2c5248' });
      }
    }
    // Glühwürmchen
    const r = G.rng(4242);
    for (let i = 0; i < 70; i++) D.flies.push({ x: r() * L.pw, y: 40 + r() * (L.ph - 80), ph: r() * 6, sp: 0.4 + r() * 0.8, bl: r() * 6 });
    // Zweige am oberen Bildrand (Vordergrund)
    for (let bx = 120; bx < L.pw * 1.3 + 400; bx += 380 + r() * 260) D.branches.push({ x: bx, len: 60 + r() * 70, dir: r() < 0.5 ? -1 : 1, seed: (r() * 9999) | 0 });
  };

  // ---------- Zeichnen ----------
  D.drawRays = function (ctx, cam, t) {
    const mx = 380, my = Math.round(34 - cam.y * 0.03);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const a = (0.025 + Math.sin(t * 0.4 + i * 1.7) * 0.012);
      const ang = 2.05 + i * 0.13, spread = 0.05;
      const len = 420;
      ctx.fillStyle = 'rgba(210,180,255,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(ang - spread) * len, my + Math.sin(ang - spread) * len);
      ctx.lineTo(mx + Math.cos(ang + spread) * len, my + Math.sin(ang + spread) * len);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  function lanternPos(h, t) {
    const sw = Math.sin(t * 1.3 + h.ph) * 0.09;
    return { x: h.x + Math.sin(sw) * h.len, y: h.y + Math.cos(sw) * h.len };
  }
  D.drawHanging = function (ctx, t) {
    for (const h of D.hanging) {
      const p = lanternPos(h, t);
      ctx.fillStyle = '#2a1c20';
      const n = Math.ceil(h.len);
      for (let i = 0; i < n; i++) ctx.fillRect(Math.round(G.lerp(h.x, p.x, i / n)), Math.round(G.lerp(h.y, p.y, i / n)), 1, 1);
      const cx = Math.round(p.x), cy = Math.round(p.y);
      const rows = [3, 5, 7, 7, 7, 7, 7, 5, 3];
      ctx.fillStyle = '#1a1018'; ctx.fillRect(cx - 2, cy, 5, 1); ctx.fillRect(cx - 2, cy + 10, 5, 1);
      rows.forEach((w, i) => {
        const y = cy + 1 + i;
        ctx.fillStyle = i % 2 ? '#c43a2c' : '#d8492e'; ctx.fillRect(cx - (w >> 1), y, w, 1);
        ctx.fillStyle = '#ffb35a'; ctx.fillRect(cx - 1, y, 2, 1);
        if (w >= 7) { ctx.fillStyle = '#8e1f2e'; ctx.fillRect(cx - 3, y, 1, 1); }
      });
      ctx.fillStyle = '#ffe0a0'; ctx.fillRect(cx, cy + 4, 1, 2);
      ctx.fillStyle = '#c9a25c'; ctx.fillRect(cx, cy + 11, 1, 2);
    }
  };
  D.drawHangingGlow = function (ctx, t) {
    ctx.globalCompositeOperation = 'lighter';
    for (const h of D.hanging) {
      const p = lanternPos(h, t), f = 0.9 + Math.sin(t * 11 + h.ph) * 0.06;
      const g = ctx.createRadialGradient(p.x, p.y + 5, 0, p.x, p.y + 5, 34);
      g.addColorStop(0, 'rgba(255,140,60,' + (0.32 * f) + ')'); g.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = g; ctx.fillRect(p.x - 34, p.y - 29, 68, 68);
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  D.drawGrass = function (ctx, t, cam, P) {
    const x0 = cam.x - 8, x1 = cam.x + G.W + 8, y0 = cam.y - 8, y1 = cam.y + G.H + 8;
    const pcx = P && !P.dead ? P.cx() : -999, pfy = P ? P.y + P.h : -999;
    for (const g of D.grass) {
      if (g.x < x0 || g.x > x1 || g.y < y0 || g.y > y1) continue;
      let bend = Math.sin(t * 2.2 + g.ph + g.x * 0.05) * 0.8;
      const d = g.x - pcx;
      if (Math.abs(d) < 7 && Math.abs(pfy - g.y) < 4) bend += d > 0 ? 2 : -2;
      ctx.fillStyle = g.c;
      for (let i = 0; i < g.h; i++) ctx.fillRect(Math.round(g.x + bend * (i / g.h)), g.y - 1 - i, 1, 1);
    }
  };

  // Dunkelheit mit Lichtern
  const dk = G.canvas(G.W, G.H);
  D.drawLighting = function (ctx, cam, t, P, K, ents) {
    const x = dk.x;
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, G.W, G.H);
    x.fillStyle = 'rgba(6,3,18,0.5)'; x.fillRect(0, 0, G.W, G.H);
    x.globalCompositeOperation = 'destination-out';
    const hole = (wx, wy, r, a) => {
      const sx = wx - cam.x, sy = wy - cam.y;
      if (!isFinite(sx + sy)) return;
      if (sx < -r || sy < -r || sx > G.W + r || sy > G.H + r) return;
      const g = x.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(0.45, 'rgba(0,0,0,' + (a * 0.55) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(sx - r, sy - r, r * 2, r * 2);
    };
    // Mond
    const mg = x.createRadialGradient(380, 34, 0, 380, 34, 170);
    mg.addColorStop(0, 'rgba(0,0,0,0.9)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = mg; x.fillRect(200, 0, 280, 210);
    for (const l of D.lights) hole(l.x, l.y, l.r, l.a);
    for (const h of D.hanging) { const p = lanternPos(h, t); hole(p.x, p.y + 5, 62, 0.95); }
    for (const e of ents) {
      if (e.type === 'lantern' || (e.type === 'check' && e.on)) hole(e.x, e.y - 11, 70, 0.95);
      else if (e.type === 'exit') hole(e.x, e.y - 16, 90, 1);
    }
    if (P && !P.dead) hole(P.cx(), P.y + 14, 64, 0.75);
    if (K && (K.state === 'fly' || K.state === 'stuck')) hole(K.x, K.y, 26, 0.8);
    ctx.drawImage(dk.c, 0, 0);
  };

  D.drawFlies = function (ctx, cam, t) {
    ctx.globalCompositeOperation = 'lighter';
    for (const f of D.flies) {
      const fx = f.x + Math.sin(t * f.sp + f.ph) * 18 - cam.x, fy = f.y + Math.sin(t * f.sp * 1.3 + f.ph * 2) * 10 - cam.y;
      if (fx < -4 || fy < -4 || fx > G.W + 4 || fy > G.H + 4) continue;
      const b = Math.max(0, Math.sin(t * 2.5 + f.bl));
      if (b < 0.05) continue;
      ctx.globalAlpha = b * 0.35; ctx.fillStyle = '#b8ff7a'; ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 3, 3);
      ctx.globalAlpha = b; ctx.fillStyle = '#efffc0'; ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  D.drawForeground = function (ctx, cam, t) {
    for (const b of D.branches) {
      const sx = Math.round(b.x - cam.x * 1.3), sy = Math.round(-6 - cam.y * 0.25);
      if (sx < -b.len - 30 || sx > G.W + b.len + 30) continue;
      const r = G.rng(b.seed);
      ctx.fillStyle = '#07050d';
      for (let j = 0; j < b.len; j++) {
        const y = sy + Math.round(j * 0.35 + Math.sin(j / 9) * 3), w = Math.max(1, Math.round(4 - j / b.len * 3));
        ctx.fillRect(sx + b.dir * j, y, 1, w);
      }
      for (let n = 0; n < 9; n++) {
        const j = (r() * b.len) | 0, y = sy + Math.round(j * 0.35 + Math.sin(j / 9) * 3) + 2;
        const sway = Math.round(Math.sin(t * 1.5 + n) * 1);
        const bx = sx + b.dir * j + sway;
        ctx.fillStyle = '#07050d'; ctx.fillRect(bx - 3, y, 7, 4); ctx.fillRect(bx - 2, y + 4, 5, 2);
        ctx.fillStyle = r() < 0.5 ? '#3a1530' : '#4e1c3e'; ctx.fillRect(bx - 1, y + 1, 2, 1); ctx.fillRect(bx + 1, y + 3, 1, 1);
      }
    }
    const fg = ctx.createLinearGradient(0, G.H - 70, 0, G.H);
    fg.addColorStop(0, 'rgba(70,40,100,0)'); fg.addColorStop(1, 'rgba(70,40,100,' + (0.18 + Math.sin(t * 0.5) * 0.03) + ')');
    ctx.fillStyle = fg; ctx.fillRect(0, G.H - 70, G.W, 70);
  };
})();
