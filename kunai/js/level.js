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
    for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
      const ch = L.grid[ty][tx], px = tx * T, py = ty * T;
      if (ch === '#') {
        x.fillStyle = C.stone; x.fillRect(px, py, T, T);
        x.fillStyle = C.stoneDk;
        for (let row = 0; row < 2; row++) {
          x.fillRect(px, py + row * 8 + 7, T, 1);
          const j = ((tx + ty * 2 + row) % 2) ? 4 : 11;
          x.fillRect(px + j, py + row * 8, 1, 7);
        }
        for (let i = 0; i < 3; i++) {
          x.fillStyle = r() < 0.5 ? C.stoneHi : C.stoneDk;
          x.fillRect(px + ((r() * 15) | 0), py + ((r() * 15) | 0), 1, 1);
        }
        const up = ty > 0 && !L.solid(tx, ty - 1), dn = ty < L.h - 1 && !L.solid(tx, ty + 1);
        const lf = !L.solid(tx - 1, ty), rt = !L.solid(tx + 1, ty);
        // Tiefe: je weiter von Luft entfernt, desto dunkler
        const dd = L.depth[ty][tx];
        if (dd >= 2) { x.fillStyle = 'rgba(8,6,16,' + [0, 0, 0.16, 0.3, 0.42][Math.min(4, dd)] + ')'; x.fillRect(px, py, T, T); }
        if (lf) { x.fillStyle = C.edge; x.fillRect(px, py, 1, T); x.fillStyle = C.stoneHi; x.fillRect(px + 1, py, 1, T); }
        if (rt) { x.fillStyle = C.edge; x.fillRect(px + T - 1, py, 1, T); }
        if (dn) {
          x.fillStyle = C.edge; x.fillRect(px, py + T - 2, T, 2);
          // Heilige Seile mit Papierstreifen unter Decken
          if (ty > 0 && L.solid(tx, ty - 1)) {
            x.fillStyle = '#8c7a58';
            for (let i = 0; i < T; i++) { const yy = py + T + Math.round(Math.sin((tx * T + i) / 9) * 1 + 1); x.fillRect(px + i, yy, 1, 2); if ((tx * T + i) % 3 === 0) { x.fillStyle = '#5e5038'; x.fillRect(px + i, yy, 1, 1); x.fillStyle = '#8c7a58'; } }
            if ((tx + ty) % 2 === 0) {
              const sx = px + 6, sy = py + T + 3;
              x.fillStyle = C.paper;
              [[0, 0], [1, 1], [0, 2], [1, 3], [0, 4], [1, 5]].forEach(([a, b]) => x.fillRect(sx + a, sy + b, 2, 1));
            }
          }
        }
        if (up) {
          x.fillStyle = 'rgba(80,60,110,0.25)'; x.fillRect(px, py + 3, T, 4);
          x.fillStyle = C.lip; x.fillRect(px, py, T, 3);
          x.fillStyle = C.lipHi; x.fillRect(px, py, T, 1);
          x.fillStyle = C.lip;
          for (let i = 0; i < 5; i++) x.fillRect(px + ((r() * 16) | 0), py + 3, 1, 1 + ((r() * 2) | 0));
          for (let i = 0; i < 4; i++) {
            const gx = px + ((r() * 15) | 0), hgt = 1 + ((r() * 3) | 0);
            x.fillStyle = r() < 0.5 ? C.moss : '#55305c'; x.fillRect(gx, py - hgt, 1, hgt);
          }
          // Rote Spinnenlilien (Higanbana)
          if (r() < 0.22) {
            const gx = px + 3 + ((r() * 10) | 0), hh = 4 + ((r() * 3) | 0);
            x.fillStyle = '#2f3d32'; x.fillRect(gx, py - hh, 1, hh);
            const fy = py - hh - 1;
            x.fillStyle = '#e0283c';
            [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, -1], [2, -1], [-1, 1], [1, 1]].forEach(([a, b]) => x.fillRect(gx + a, fy + b, 1, 1));
            x.fillStyle = '#ff6a74'; x.fillRect(gx - 2, fy - 2, 1, 1); x.fillRect(gx + 2, fy - 2, 1, 1); x.fillRect(gx, fy - 2, 1, 1);
          }
        }
      } else if (ch === '-') {
        x.fillStyle = C.wood; x.fillRect(px, py, T, 5);
        x.fillStyle = C.woodHi; x.fillRect(px, py, T, 1);
        x.fillStyle = C.woodDk; x.fillRect(px, py + 4, T, 1); x.fillRect(px + 7, py + 1, 1, 3);
        x.fillStyle = '#2a120e'; x.fillRect(px + 3, py + 2, 1, 1); x.fillRect(px + 12, py + 2, 1, 1);
        if (L.at(tx - 1, ty) !== '-') { x.fillStyle = C.woodDk; x.fillRect(px + 1, py + 5, 2, 4); x.fillRect(px + 2, py + 9, 1, 3); }
        if (L.at(tx + 1, ty) !== '-') { x.fillStyle = C.woodDk; x.fillRect(px + 13, py + 5, 2, 4); x.fillRect(px + 13, py + 9, 1, 3); }
      } else if (ch === '^') {
        x.fillStyle = C.metalDk; x.fillRect(px, py + 15, T, 1);
        const hs = [3, 7, 6, 2], cs = [C.metalDk, C.metalHi, C.metal, C.metalDk];
        for (let s = 0; s < 4; s++) for (let j = 0; j < 4; j++) {
          x.fillStyle = cs[j]; x.fillRect(px + s * 4 + j, py + 16 - hs[j], 1, hs[j]);
        }
        x.fillStyle = '#9e2033'; x.fillRect(px + 1 + ((r() * 14) | 0), py + 10, 1, 1);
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
