'use strict';
// Level: Kacheln, Kollision, Objekte (Laternen, Checkpoints, Schilder, Ausgang).
(function () {
  const T = G.T, C = G.COL;
  const L = G.level = {};

  const SIGNS = [
    'A / D  MOVE|SPACE  JUMP  (HOLD FOR HIGHER)',
    'JUMP INTO A WALL, THEN JUMP AGAIN|TO WALL-JUMP. HOLD TOWARD IT TO SLIDE.',
    'AIM WITH THE MOUSE|LEFT CLICK / J  THROW KUNAI|RIGHT CLICK / K / SHIFT  TELEPORT',
    'THE KUNAI FITS THROUGH SMALL GAPS.|THROW IT THROUGH, THEN TELEPORT.',
    'S + SPACE  DROP THROUGH PLANKS.|TELEPORT MID-FLIGHT TO KEEP MOMENTUM.',
    'AIM AT THE EDGE OF A LEDGE|TO PULL YOURSELF ON TOP.',
  ];

  L.load = function (rows) {
    L.h = rows.length; L.w = rows[0].length; L.grid = []; L.ents = [];
    const signs = [];
    for (let y = 0; y < L.h; y++) {
      const row = [];
      for (let x = 0; x < L.w; x++) {
        let ch = rows[y][x] || ' ';
        const px = x * T + 8, by = (y + 1) * T;
        if (ch === 'P') L.start = { x: x * T + 4, by };
        else if (ch === 'C') L.ents.push({ type: 'check', x: px, y: by, on: false, t: 0 });
        else if (ch === 'S') signs.push({ type: 'sign', x: px, y: by, near: 0 });
        else if (ch === 'L') L.ents.push({ type: 'lantern', x: px, y: by, ph: Math.random() * 6 });
        else if (ch === 'E') L.ents.push({ type: 'exit', x: px, y: by });
        if ('PCSLE'.includes(ch)) ch = ' ';
        row.push(ch);
      }
      L.grid.push(row);
    }
    signs.sort((a, b) => a.x - b.x).forEach((s, i) => { s.lines = (SIGNS[i] || '').split('|'); L.ents.push(s); });
    L.pw = L.w * T; L.ph = L.h * T;
    buildTiles();
  };

  L.at = (tx, ty) => (tx < 0 || tx >= L.w) ? '#' : (ty < 0 || ty >= L.h) ? ' ' : L.grid[ty][tx];
  L.solid = (tx, ty) => L.at(tx, ty) === '#';
  L.solidPx = (x, y) => L.solid(Math.floor(x / T), Math.floor(y / T));
  L.oneWay = (tx, ty) => L.at(tx, ty) === '-';
  L.rectSolid = function (x, y, w, h) {
    const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 0.001) / T);
    const y0 = Math.floor(y / T), y1 = Math.floor((y + h - 0.001) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (L.solid(tx, ty)) return true;
    return false;
  };
  L.hurt = function (x, y, w, h) {
    const x0 = Math.floor(x / T), x1 = Math.floor((x + w) / T);
    const y0 = Math.floor(y / T), y1 = Math.floor((y + h) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (L.at(tx, ty) !== '^') continue;
      const sx = tx * T + 2, sy = ty * T + 9;
      if (x < sx + 12 && x + w > sx && y < sy + 7 && y + h > sy) return true;
    }
    return false;
  };

  // ---------- Kacheln vorab zeichnen ----------
  function buildTiles() {
    // Abstand jeder Steinkachel zur nächsten Luft (für Tiefenschatten)
    L.depth = L.grid.map((row) => row.map((c) => (c === '#' ? 99 : 0)));
    for (let pass = 0; pass < 5; pass++) for (let y = 0; y < L.h; y++) for (let x2 = 0; x2 < L.w; x2++) {
      if (L.depth[y][x2] === 0) continue;
      let m = 99;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x2 + dx;
        if (yy < 0) continue;
        const v = (xx < 0 || xx >= L.w) ? 99 : yy >= L.h ? 99 : L.depth[yy][xx];
        m = Math.min(m, v);
      }
      L.depth[y][x2] = Math.min(L.depth[y][x2], m + 1);
    }
    const k = G.canvas(L.pw, L.ph), x = k.x, r = G.rng(99);
    const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return (h ^ (h >>> 16)) / 4294967296; };
    const BR = ['#272039', '#29223d', '#252037', '#2b2441', '#28213b'];
    const GR = { dk: '#1c3534', md: '#2c5248', hi: '#4a8670', tip: '#6fb08c' };
    // Pass 1: Steinmauerwerk mit einzeln schattierten Steinen
    for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
      if (L.grid[ty][tx] !== '#') continue;
      const px = tx * T, py = ty * T;
      for (let row = 0; row < 2; row++) {
        const gy = ty * 2 + row, y0 = py + row * 8, shift = (gy % 2) * 8;
        for (let sx = 0; sx < T;) {
          const wx = px + sx, id = Math.floor((wx + shift) / 16), bEnd = id * 16 - shift + 16;
          const w = Math.min(T - sx, bEnd - wx);
          const h1 = hash(id, gy);
          x.fillStyle = BR[(h1 * BR.length) | 0]; x.fillRect(wx, y0, w, 8);
          x.fillStyle = 'rgba(150,130,200,0.10)'; x.fillRect(wx, y0, w, 1);
          if (wx === id * 16 - shift) { x.fillStyle = 'rgba(150,130,200,0.08)'; x.fillRect(wx, y0, 1, 7); }
          x.fillStyle = '#130f1f'; x.fillRect(wx, y0 + 7, w, 1);
          if (wx + w === bEnd) { x.fillRect(wx + w - 1, y0, 1, 8); }
          x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(wx, y0 + 6, w, 1);
          if (h1 > 0.86 && w > 6) { // Riss
            x.fillStyle = '#16111f'; const cx0 = wx + 2 + ((h1 * 97) % (w - 4)) | 0;
            x.fillRect(cx0, y0 + 1, 1, 2); x.fillRect(cx0 + 1, y0 + 3, 1, 2); x.fillRect(cx0, y0 + 5, 1, 1);
          }
          if (h1 < 0.025) { x.fillStyle = 'rgba(60,100,90,0.22)'; x.fillRect(wx + 1, y0 + 4, Math.min(4, w - 1), 2); }
          sx += w;
        }
      }
      for (let i = 0; i < 4; i++) { x.fillStyle = r() < 0.5 ? 'rgba(170,150,220,0.10)' : 'rgba(0,0,0,0.22)'; x.fillRect(px + ((r() * 15) | 0), py + ((r() * 15) | 0), 1, 1); }
      const dd = L.depth[ty][tx];
      if (dd >= 2) { x.fillStyle = 'rgba(8,5,16,' + [0, 0, 0.2, 0.36, 0.5][Math.min(4, dd)] + ')'; x.fillRect(px, py, T, T); }
      const up = ty > 0 && !L.solid(tx, ty - 1), dn = ty < L.h - 1 && !L.solid(tx, ty + 1);
      const lf = !L.solid(tx - 1, ty), rt = !L.solid(tx + 1, ty);
      if (lf) { x.fillStyle = '#0d0a16'; x.fillRect(px, py, 1, T); x.fillStyle = 'rgba(170,150,230,0.16)'; x.fillRect(px + 1, py, 1, T); }
      if (rt) { x.fillStyle = '#0d0a16'; x.fillRect(px + T - 1, py, 1, T); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(px + T - 2, py, 1, T); }
      if (dn) { x.fillStyle = '#0d0a16'; x.fillRect(px, py + T - 1, T, 1); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(px, py + T - 3, T, 2); }
    }
    // Pass 2: Bewuchs (Gras oben, Moos unter Decken, Ranken an Wänden)
    for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
      const ch = L.grid[ty][tx], px = tx * T, py = ty * T;
      if (ch === '#') {
        const up = ty > 0 && !L.solid(tx, ty - 1), dn = ty < L.h - 1 && !L.solid(tx, ty + 1);
        const lf = !L.solid(tx - 1, ty), rt = !L.solid(tx + 1, ty);
        if (up) {
          x.fillStyle = GR.dk; x.fillRect(px, py, T, 4);
          x.fillStyle = GR.md; x.fillRect(px, py, T, 2);
          x.fillStyle = GR.hi; for (let i = 0; i < T; i++) if (hash(px + i, 7) < 0.45) x.fillRect(px + i, py, 1, 1);
          // Überhängendes Gras
          x.fillStyle = GR.dk;
          for (let i = 0; i < T; i++) { const hh = (hash(px + i, 11) * 4) | 0; if (hh > 1) x.fillRect(px + i, py + 4, 1, hh - 1); }
          if (lf) { x.fillStyle = GR.md; x.fillRect(px - 1, py, 1, 3); x.fillStyle = GR.dk; x.fillRect(px - 1, py + 3, 1, 3 + ((hash(tx, ty) * 4) | 0)); }
          if (rt) { x.fillStyle = GR.md; x.fillRect(px + T, py, 1, 3); x.fillStyle = GR.dk; x.fillRect(px + T, py + 3, 1, 3 + ((hash(ty, tx) * 4) | 0)); }
          // Hintere Grashalme (statisch, dunkler)
          for (let i = 0; i < 6; i++) {
            const gx = px + ((hash(px + i * 3, ty) * 16) | 0), hh = 1 + ((hash(gx, i) * 4) | 0);
            x.fillStyle = hash(gx, 3) < 0.5 ? '#1f3d3a' : '#284a44'; x.fillRect(gx, py - hh, 1, hh);
          }
          // Rote Spinnenlilien
          if (r() < 0.2) {
            const gx = px + 3 + ((r() * 10) | 0), hh = 5 + ((r() * 3) | 0);
            x.fillStyle = '#1f3a2e'; x.fillRect(gx, py - hh, 1, hh);
            x.fillStyle = '#2c5240'; x.fillRect(gx - 1, py - 2, 1, 2); x.fillRect(gx + 1, py - 3, 1, 2);
            const fy = py - hh - 1;
            x.fillStyle = '#b81e33';
            [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1]].forEach(([a, b]) => x.fillRect(gx + a, fy + b, 1, 1));
            x.fillStyle = '#ff4d5e';
            [[-2, -1], [2, -1], [-3, -2], [3, -2], [0, -2], [-2, 1], [2, 1]].forEach(([a, b]) => x.fillRect(gx + a, fy + b, 1, 1));
            x.fillStyle = '#ffb0b8'; x.fillRect(gx - 3, fy - 3, 1, 1); x.fillRect(gx + 3, fy - 3, 1, 1); x.fillRect(gx, fy - 3, 1, 1);
          }
          if (r() < 0.08) { // kleiner Stein
            const gx = px + 2 + ((r() * 11) | 0);
            x.fillStyle = '#3d3552'; x.fillRect(gx, py - 2, 3, 2); x.fillStyle = '#5a5076'; x.fillRect(gx, py - 2, 2, 1);
          }
        }
        if (dn && ty > 0) {
          for (let i = 0; i < T; i++) {
            const hh = (hash(px + i, ty * 5) * 10) | 0;
            if (hh > 5) { x.fillStyle = '#1b302f'; x.fillRect(px + i, py + T, 1, hh - 4); x.fillStyle = '#2c5248'; x.fillRect(px + i, py + T + hh - 5, 1, 1); }
          }
          if (L.solid(tx, ty - 1) && (tx % 3) !== 0) {
            // Heiliges Seil (Shimenawa) mit Papierstreifen
            for (let i = 0; i < T; i++) {
              const yy = py + T + 1 + Math.round(Math.sin((tx * T + i) / 10) * 1.2 + 1);
              x.fillStyle = '#9c8658'; x.fillRect(px + i, yy, 1, 2);
              if ((tx * T + i) % 3 === 0) { x.fillStyle = '#5e4d32'; x.fillRect(px + i, yy + 1, 1, 1); }
            }
            if (tx % 2 === 0) {
              const sx = px + 7, sy = py + T + 4;
              x.fillStyle = '#efe4cc';
              [[0, 0], [1, 1], [0, 2], [1, 3], [0, 4], [1, 5], [0, 6]].forEach(([a, b]) => x.fillRect(sx + a, sy + b, 2, 1));
            }
          }
        }
        if ((lf || rt) && !up && hash(tx, ty * 3) < 0.25) {
          const vx = lf ? px - 1 : px + T, len = 6 + ((hash(ty, tx * 7) * 14) | 0);
          for (let i = 0; i < len; i++) {
            x.fillStyle = '#1f3a36'; x.fillRect(vx, py + i, 1, 1);
            if (i % 4 === 2) { x.fillStyle = '#3c6e5c'; x.fillRect(vx + (lf ? -1 : 1), py + i, 1, 1); }
          }
        }
      } else if (ch === '-') {
        x.fillStyle = '#3a2028'; x.fillRect(px, py, T, 5);
        x.fillStyle = '#6b3d33'; x.fillRect(px, py, T, 1);
        x.fillStyle = '#52302c'; x.fillRect(px, py + 1, T, 2);
        x.fillStyle = '#8e1f2e'; x.fillRect(px, py + 4, T, 1);
        x.fillStyle = '#241318'; x.fillRect(px + 5, py + 1, 1, 3); x.fillRect(px + 11, py + 1, 1, 3);
        x.fillStyle = '#c9a25c'; x.fillRect(px + 2, py + 2, 1, 1); x.fillRect(px + 13, py + 2, 1, 1);
        if (L.at(tx - 1, ty) !== '-') { x.fillStyle = '#241318'; x.fillRect(px, py + 5, 2, 7); x.fillStyle = '#8e1f2e'; x.fillRect(px, py + 5, 1, 7); }
        if (L.at(tx + 1, ty) !== '-') { x.fillStyle = '#241318'; x.fillRect(px + 14, py + 5, 2, 7); x.fillStyle = '#8e1f2e'; x.fillRect(px + 15, py + 5, 1, 7); }
        x.fillStyle = '#7a6a48';
        for (let i = 0; i < T; i++) x.fillRect(px + i, py + 6 + Math.round(Math.sin(i / 16 * Math.PI) * 2), 1, 1);
      } else if (ch === '^') {
        x.fillStyle = '#100b18'; x.fillRect(px, py + 13, T, 3);
        for (let s = 0; s < 4; s++) {
          const bx = px + s * 4, h = 6 + ((hash(tx * 4 + s, 3) * 3) | 0);
          for (let j = 0; j < h; j++) {
            const w = Math.max(1, Math.round(3 * (1 - j / h)));
            x.fillStyle = j > h - 3 ? '#e8e4f0' : '#8d92aa'; x.fillRect(bx, py + 15 - j, w, 1);
            x.fillStyle = '#3b3e52'; x.fillRect(bx + w, py + 15 - j, 1, 1);
          }
          if (hash(tx, s) < 0.3) { x.fillStyle = '#7a1426'; x.fillRect(bx + 1, py + 15 - h + 2, 1, 2); }
        }
      }
    }
    L.tiles = k.c;
  }

  // ---------- Objekte ----------
  function toro(ctx, cx, by, lit, t, ph) {
    ctx.fillStyle = '#2e2a40'; ctx.fillRect(cx - 4, by - 2, 8, 2);
    ctx.fillStyle = '#3d3854'; ctx.fillRect(cx - 1, by - 7, 3, 5);
    ctx.fillStyle = '#2e2a40'; ctx.fillRect(cx - 3, by - 8, 7, 1);
    ctx.fillStyle = '#3d3854'; ctx.fillRect(cx - 3, by - 13, 7, 5);
    const f = lit ? (Math.sin(t * 13 + ph) > 0.6 ? '#ffd27a' : '#ffb347') : '#1d1a2a';
    ctx.fillStyle = f; ctx.fillRect(cx - 2, by - 12, 5, 3);
    ctx.fillStyle = '#4a4466'; ctx.fillRect(cx - 5, by - 15, 11, 2);
    ctx.fillStyle = '#2e2a40'; ctx.fillRect(cx - 3, by - 16, 7, 1); ctx.fillRect(cx, by - 18, 1, 2);
    ctx.fillStyle = '#5c5580'; ctx.fillRect(cx - 5, by - 15, 11, 1);
  }
  function glow(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  L.drawEnts = function (ctx, t) {
    for (const e of L.ents) {
      if (e.type === 'lantern') toro(ctx, e.x, e.y, true, t, e.ph);
      else if (e.type === 'check') {
        toro(ctx, e.x, e.y, e.on, t, 0);
        if (e.on && e.t < 1) {
          ctx.globalAlpha = 1 - e.t;
          G.text(ctx, 'CHECKPOINT', e.x, e.y - 28 - e.t * 6, C.gold, { align: 'center' });
          ctx.globalAlpha = 1;
        }
      } else if (e.type === 'sign') {
        ctx.fillStyle = C.woodDk; ctx.fillRect(e.x - 1, e.y - 8, 2, 8);
        ctx.fillStyle = C.woodDk; ctx.fillRect(e.x - 7, e.y - 15, 14, 8);
        ctx.fillStyle = e.near > 0.5 ? C.woodHi : C.wood; ctx.fillRect(e.x - 6, e.y - 14, 12, 6);
        ctx.fillStyle = e.near > 0.5 ? C.paper : '#c9a07a';
        ctx.fillRect(e.x - 4, e.y - 12, 3, 1); ctx.fillRect(e.x, e.y - 12, 4, 1); ctx.fillRect(e.x - 4, e.y - 10, 6, 1);
        ctx.fillStyle = C.red; ctx.fillRect(e.x + 3, e.y - 11, 1, 2);
      } else if (e.type === 'exit') {
        const cx = e.x, by = e.y;
        ctx.fillStyle = '#c8223a';
        ctx.fillRect(cx - 12, by - 30, 3, 30); ctx.fillRect(cx + 9, by - 30, 3, 30);
        ctx.fillRect(cx - 13, by - 23, 26, 2);
        ctx.fillRect(cx - 14, by - 31, 28, 3);
        ctx.fillStyle = '#8e1426'; ctx.fillRect(cx - 10, by - 30, 1, 30); ctx.fillRect(cx + 11, by - 30, 1, 30);
        ctx.fillStyle = '#1a0d12'; ctx.fillRect(cx - 17, by - 34, 34, 3);
        ctx.fillRect(cx - 18, by - 35, 2, 1); ctx.fillRect(cx + 16, by - 35, 2, 1);
        ctx.fillStyle = '#2a1418'; ctx.fillRect(cx - 13, by - 2, 4, 2); ctx.fillRect(cx + 8, by - 2, 4, 2);
        ctx.fillStyle = C.gold; ctx.fillRect(cx - 1, by - 30, 2, 2);
      }
    }
  };

  L.drawGlow = function (ctx, t) {
    ctx.globalCompositeOperation = 'lighter';
    for (const e of L.ents) {
      const fl = 0.85 + Math.sin(t * 9 + (e.ph || 0)) * 0.08 + Math.sin(t * 23) * 0.05;
      if (e.type === 'lantern' || (e.type === 'check' && e.on)) glow(ctx, e.x, e.y - 11, 30, 'rgba(255,150,70,A)', 0.28 * fl);
      else if (e.type === 'exit') glow(ctx, e.x, e.y - 14, 34, 'rgba(255,90,110,A)', 0.3 * fl);
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  L.drawSignText = function (ctx) {
    for (const e of L.ents) {
      if (e.type !== 'sign' || e.near <= 0.01) continue;
      const w = Math.max(...e.lines.map((s) => G.textW(s))) + 10;
      const h = e.lines.length * 8 + 6;
      const bx = Math.round(e.x - w / 2), by = Math.round(e.y - 50 - h - (1 - e.near) * 4);
      ctx.globalAlpha = e.near;
      ctx.fillStyle = 'rgba(8,6,16,0.88)'; ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = C.red; ctx.fillRect(bx, by, w, 1); ctx.fillRect(bx, by + h - 1, w, 1);
      ctx.fillStyle = '#3a2a4a'; ctx.fillRect(bx, by + 1, 1, h - 2); ctx.fillRect(bx + w - 1, by + 1, 1, h - 2);
      e.lines.forEach((s, i) => G.text(ctx, s, e.x, by + 4 + i * 8, i === 0 ? C.paper : C.ui, { align: 'center' }));
      ctx.globalAlpha = 1;
    }
  };
})();
