'use strict';
// Effekte: Partikel, Nachbilder, Screenshake, Hitstop, Blitz.
(function () {
  const F = G.fx = { parts: [], ghosts: [], shakeAmt: 0, stop: 0, flash: 0, flashCol: '#ffffff' };

  F.reset = () => { F.parts.length = 0; F.ghosts.length = 0; F.shakeAmt = 0; F.stop = 0; };
  F.p = function (x, y, vx, vy, life, col, o = {}) {
    if (F.parts.length > 700) return;
    F.parts.push({ x, y, vx, vy, life, max: life, col, g: o.g || 0, drag: o.drag || 0, size: o.size || 1, add: !!o.add });
  };
  F.burst = function (x, y, n, cols, speed, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + (Math.random() - 0.5) * (o.spread || 1) : Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      F.p(x, y, Math.cos(a) * s, Math.sin(a) * s, (o.life || 0.4) * (0.6 + Math.random() * 0.6),
        Array.isArray(cols) ? G.pick(cols) : cols, o);
    }
  };
  F.dust = function (x, y, n = 6, dir = 0) {
    for (let i = 0; i < n; i++) {
      F.p(x + (Math.random() - 0.5) * 6, y - Math.random() * 2,
        (dir || (Math.random() - 0.5)) * (20 + Math.random() * 40), -Math.random() * 25,
        0.3 + Math.random() * 0.25, G.pick(['#5a5070', '#463d5c', '#6e6488']), { drag: 4, g: 30 });
    }
  };
  F.shake = (a) => { F.shakeAmt = Math.max(F.shakeAmt, a); };
  F.hitstop = (t) => { F.stop = Math.max(F.stop, t); };
  F.flashOn = (a, col) => { F.flash = Math.max(F.flash, a); F.flashCol = col || '#ffffff'; };
  F.ghost = (img, x, y, flip, life) => F.ghosts.push({ img, x, y, flip, life, max: life });

  F.update = function (dt) {
    for (let i = F.parts.length - 1; i >= 0; i--) {
      const p = F.parts[i];
      p.vx *= Math.max(0, 1 - p.drag * dt); p.vy *= Math.max(0, 1 - p.drag * dt);
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) F.parts.splice(i, 1);
    }
    for (let i = F.ghosts.length - 1; i >= 0; i--) {
      F.ghosts[i].life -= dt;
      if (F.ghosts[i].life <= 0) F.ghosts.splice(i, 1);
    }
    F.shakeAmt = Math.max(0, F.shakeAmt - dt * 14);
    F.flash = Math.max(0, F.flash - dt * 4);
  };

  F.offset = function () {
    if (F.shakeAmt <= 0.05) return { x: 0, y: 0 };
    return { x: Math.round((Math.random() - 0.5) * 2 * F.shakeAmt), y: Math.round((Math.random() - 0.5) * 2 * F.shakeAmt) };
  };

  F.drawGhosts = function (ctx) {
    for (const g of F.ghosts) {
      ctx.globalAlpha = (g.life / g.max) * 0.45;
      if (g.flip) {
        ctx.save(); ctx.translate(Math.round(g.x) + g.img.width, Math.round(g.y)); ctx.scale(-1, 1);
        ctx.drawImage(g.img, 0, 0); ctx.restore();
      } else ctx.drawImage(g.img, Math.round(g.x), Math.round(g.y));
    }
    ctx.globalAlpha = 1;
  };
  F.drawParts = function (ctx) {
    for (const p of F.parts) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.5);
      if (p.add) ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      if (p.add) ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  };
})();
