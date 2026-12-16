'use strict';
// Spielfigur und Kunai: laufen, springen, Wandsprung, werfen, teleportieren.
(function () {
  const T = G.T, I = G.input, L = G.level, F = G.fx;
  const RUN = 105, JUMP = 272, WALLJUMP_X = 135, WALLJUMP_Y = 252;
  const G_UP = 980, G_DOWN = 1250, MAX_FALL = 330, SLIDE = 55;
  const K_SPEED = 470, K_LIFE = 0.48;

  const P = G.player = { w: 8, h: 34, tail: [], ribbon: [] };
  const K = G.kunai = { state: 'none' };

  P.spawn = function (x, y) {
    Object.assign(P, {
      x, y, vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, buffer: 0, wallDir: 0, wallLock: 0,
      hover: 0, drop: 0, throwCd: 0, jumping: false, dead: false, deadT: 0, anim: 'idle', animT: 0, sliding: false,
    });
    P.throwT = 0; P.aimX = 1; P.aimY = 0; P.blinkT = 2;
    P.tail = []; P.ribbon = [];
    for (let i = 0; i < 6; i++) P.tail.push({ x: -3 - i * 2.3, y: -8, px: -3 - i * 2.3, py: -8 });
    for (let i = 0; i < 4; i++) P.ribbon.push({ x: -5 - i, y: -16 + i, px: -5 - i, py: -16 + i });
    P.resetChains();
    K.state = 'none';
  };

  P.cx = () => P.x + P.w / 2;
  P.cy = () => P.y + 10;

  function moveX(dx) {
    P.x += dx;
    const y0 = Math.floor(P.y / T), y1 = Math.floor((P.y + P.h - 0.001) / T);
    if (dx > 0) {
      const tx = Math.floor((P.x + P.w - 0.001) / T);
      for (let ty = y0; ty <= y1; ty++) if (L.solid(tx, ty)) { P.x = tx * T - P.w; P.vx = 0; return; }
    } else if (dx < 0) {
      const tx = Math.floor(P.x / T);
      for (let ty = y0; ty <= y1; ty++) if (L.solid(tx, ty)) { P.x = (tx + 1) * T; P.vx = 0; return; }
    }
  }
  function moveY(dy) {
    const prevBottom = P.y + P.h;
    P.y += dy;
    const x0 = Math.floor(P.x / T), x1 = Math.floor((P.x + P.w - 0.001) / T);
    if (dy > 0) {
      const ty = Math.floor((P.y + P.h - 0.001) / T);
      for (let tx = x0; tx <= x1; tx++) {
        const solid = L.solid(tx, ty);
        const plank = L.oneWay(tx, ty) && P.drop <= 0 && prevBottom <= ty * T + 0.01;
        if (solid || plank) { P.y = ty * T - P.h; P.vy = 0; P.onGround = true; return; }
      }
    } else if (dy < 0) {
      const ty = Math.floor(P.y / T);
      for (let tx = x0; tx <= x1; tx++) if (L.solid(tx, ty)) { P.y = (ty + 1) * T; P.vy = 0; P.jumping = false; return; }
    }
  }
  function onPlank() {
    const ty = Math.floor((P.y + P.h + 1) / T);
    return L.oneWay(Math.floor(P.x / T), ty) || L.oneWay(Math.floor((P.x + P.w - 0.001) / T), ty);
  }

  P.die = function () {
    if (P.dead) return;
    P.dead = true; P.deadT = 0.75; K.state = 'none';
    F.burst(P.cx(), P.y + 7, 26, ['#d8283a', '#ff5a64', '#f4eef6', '#43397a'], 160, { g: 400, drag: 1.5, life: 0.7, size: 1 });
    F.burst(P.cx(), P.y + 7, 10, ['#d8283a', '#ff5a64'], 90, { g: 300, life: 0.9, size: 2 });
    F.shake(4); F.hitstop(0.08); F.flashOn(0.35, '#ff2a40');
    G.game.deaths++;
  };

  P.update = function (dt) {
    if (P.dead) { P.deadT -= dt; if (P.deadT <= 0) G.game.respawn(); return; }
    const mx = I.moveX();
    const wasGround = P.onGround, prevVy = P.vy;

    P.buffer = I.pressed('jump') ? 0.12 : Math.max(0, P.buffer - dt);
    P.coyote = P.onGround ? 0.09 : Math.max(0, P.coyote - dt);
    P.wallLock = Math.max(0, P.wallLock - dt); P.hover = Math.max(0, P.hover - dt);
    P.drop = Math.max(0, P.drop - dt); P.throwCd = Math.max(0, P.throwCd - dt); P.throwT = Math.max(0, P.throwT - dt);
    P.blinkT -= dt; if (P.blinkT < -0.12) P.blinkT = 2 + Math.random() * 3;

    // Laufen
    if (P.wallLock <= 0) {
      const target = mx * RUN;
      if (!P.onGround && Math.abs(P.vx) > RUN && (mx === 0 || Math.sign(mx) === Math.sign(P.vx))) {
        P.vx = G.approach(P.vx, Math.sign(P.vx) * RUN, 260 * dt);
      } else {
        const acc = P.onGround ? (mx ? 1400 : 1800) : (mx ? 950 : 260);
        P.vx = G.approach(P.vx, target, acc * dt);
      }
      if (mx) P.face = mx;
    }

    // Wandkontakt
    P.wallDir = 0;
    if (!P.onGround) {
      if (L.rectSolid(P.x + P.w, P.y + 2, 2, P.h - 4)) P.wallDir = 1;
      else if (L.rectSolid(P.x - 2, P.y + 2, 2, P.h - 4)) P.wallDir = -1;
    }

    // Springen
    if (P.buffer > 0) {
      if (P.onGround && I.downHeld() && onPlank()) {
        P.drop = 0.22; P.buffer = 0; P.y += 1; P.onGround = false;
      } else if (P.onGround || P.coyote > 0) {
        P.vy = -JUMP; P.buffer = 0; P.coyote = 0; P.onGround = false; P.jumping = true;
        F.dust(P.cx(), P.y + P.h, 5);
      } else if (P.wallDir !== 0) {
        P.vy = -WALLJUMP_Y; P.vx = -P.wallDir * WALLJUMP_X; P.wallLock = 0.15; P.face = -P.wallDir;
        P.buffer = 0; P.jumping = true;
        F.dust(P.wallDir > 0 ? P.x + P.w : P.x, P.y + 8, 6, -P.wallDir);
      }
    }
    if (P.jumping && !I.held('jump') && P.vy < -80) { P.vy *= 0.5; P.jumping = false; }
    if (P.vy >= 0) P.jumping = false;

    // Schwerkraft
    let g = P.vy < 0 ? G_UP : G_DOWN;
    if (P.hover > 0) g *= 0.08;
    P.vy += g * dt;
    P.sliding = !P.onGround && P.wallDir !== 0 && mx === P.wallDir && P.vy > 0;
    if (P.sliding) {
      P.vy = Math.min(P.vy, SLIDE);
      if (Math.random() < 0.25) F.p(P.wallDir > 0 ? P.x + P.w : P.x, P.y + 10, -P.wallDir * 10, -10, 0.3, '#5a5070', { g: 40 });
    }
    P.vy = Math.min(P.vy, MAX_FALL);

    // Bewegen
    P.onGround = false;
    moveX(P.vx * dt);
    moveY(P.vy * dt);
    if (P.onGround && !wasGround && prevVy > 160) F.dust(P.cx(), P.y + P.h, prevVy > 280 ? 8 : 4);

    // Gefahren
    if (L.hurt(P.x + 1, P.y + 2, P.w - 2, P.h - 2) || P.y > L.ph + 30) { P.die(); return; }

    // Kunai
    if (I.pressed('throw') && P.throwCd <= 0) {
      const d = I.aim(P.cx(), P.cy(), P.face, G.cam);
      K.throw(P.cx(), P.cy(), d.x, d.y);
      P.throwCd = 0.12; P.throwT = G.foxDur('throw'); P.aimX = d.x; P.aimY = d.y;
      if (Math.abs(d.x) > 0.2) P.face = Math.sign(d.x);
    }
    if (I.pressed('tele')) K.teleport();

    // Animation
    const prevAnim = P.anim;
    P.anim = P.sliding ? 'wall' : P.onGround ? (Math.abs(P.vx) > 12 ? 'run' : 'idle') : (P.vy < 0 ? 'jump' : 'fall');
    P.animT = prevAnim === P.anim ? P.animT + dt : 0;
    if (P.anim === 'run' && Math.floor(P.animT * 10) !== Math.floor((P.animT - dt) * 10) && Math.floor(P.animT * 10) % 2 === 0) {
      if (Math.random() < 0.6) F.p(P.cx() - P.face * 3, P.y + P.h - 1, -P.face * 15, -8, 0.25, '#463d5c', { g: 30 });
    }

    updateChains(dt);
  };

  // Schweif und Schleifenbänder (Punkte relativ zu den Füßen, Physik in Weltkoordinaten)
  let lastFeet = null;
  function chain(pts, ax, ay, rest, seg, k, grav, dx, dy) {
    pts[0].x = ax; pts[0].y = ay; pts[0].px = ax; pts[0].py = ay;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      p.x -= dx; p.y -= dy; p.px -= dx; p.py -= dy;
      const vx = (p.x - p.px) * 0.82, vy = (p.y - p.py) * 0.82;
      p.px = p.x; p.py = p.y;
      const r = rest(i);
      p.x += vx + (ax + r.x - p.x) * k;
      p.y += vy + (ay + r.y - p.y) * k + grav;
    }
    for (let it = 0; it < 3; it++) for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const ddx = b.x - a.x, ddy = b.y - a.y, d = Math.hypot(ddx, ddy) || 0.001;
      b.x = a.x + ddx / d * seg; b.y = a.y + ddy / d * seg;
    }
  }
  function updateChains() {
    const fx = P.cx(), fy = P.y + P.h;
    const dx = lastFeet ? fx - lastFeet.x : 0, dy = lastFeet ? fy - lastFeet.y : 0;
    lastFeet = { x: fx, y: fy };
    const f = P.drawFace(), run = P.anim === 'run' ? 1 : 0;
    const wag = Math.sin(G.game.t * (run ? 9 : 2.4)) * (run ? 0.6 : 0.35);
    chain(P.tail, -f * 4, -14, (i) => ({ x: -f * 3 * i, y: 1.0 * i - (0.5 - run * 0.22) * i * i + wag * i * 0.5 }), 3, 0.16, 0.02, dx, dy);
    chain(P.ribbon, -f * 6, -28 + (P.anim === 'run' ? -1 : 0), (i) => ({ x: -f * 1.4 * i, y: 1.7 * i }), 1.9, 0.06, 0.05, dx, dy);
  }
  P.resetChains = () => { lastFeet = null; P.spawnChains(); };
  P.spawnChains = () => {
    const f = P.face;
    P.tail.forEach((p, i) => { p.x = p.px = -f * (4 + 3 * i); p.y = p.py = -14 + i - 0.5 * i * i; });
    P.ribbon.forEach((p, i) => { p.x = p.px = -f * (6 + 1.4 * i); p.y = p.py = -28 + 1.7 * i; });
  };

  P.drawFace = () => (P.anim === 'wall' ? P.wallDir : P.face);
  // Welche Animation gerade sichtbar ist (Wurf überlagert Stehen/Laufen)
  P.visual = () => {
    if (P.throwT > 0 && (P.anim === 'idle' || P.anim === 'run')) return { name: 'throw', t: G.foxDur('throw') - P.throwT };
    return { name: P.anim, t: P.animT };
  };
  P.snapshot = (tint) => { const v = P.visual(); return G.foxCanvas(P.drawFace(), v.name, v.t, tint); };

  P.draw = function (ctx) {
    if (P.dead) return;
    const ox = Math.round(P.cx()), oy = Math.round(P.y + P.h);
    if (P.hover > 0.1) {
      const c = P.snapshot('#fff6e6');
      ctx.drawImage(c, ox - G.foxCanvas.OX, oy - G.foxCanvas.OY);
    } else { const v = P.visual(); G.drawFox(ctx, ox, oy, P.drawFace(), v.name, v.t); }
  };

  // ---------- Kunai ----------
  const OFFS = [];
  for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) if (dx * dx + dy * dy <= 196) OFFS.push([dx, dy]);
  OFFS.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
  function findFree(x, y) {
    for (const [dx, dy] of OFFS) {
      const nx = Math.round(x + dx), ny = Math.round(y + dy);
      if (nx < 0 || nx + P.w > L.pw) continue;
      if (!L.rectSolid(nx, ny, P.w, P.h)) return { x: nx, y: ny };
    }
    return null;
  }

  K.throw = function (x, y, dx, dy) {
    Object.assign(K, { state: 'fly', x, y, dx, dy, t: 0, trail: [] });
    F.burst(x + dx * 5, y + dy * 5, 4, ['#ffffff', '#d6d9e6'], 60, { angle: Math.atan2(dy, dx), spread: 0.8, life: 0.15 });
  };

  K.update = function (dt) {
    if (K.state === 'fly') {
      let dist = K_SPEED * dt;
      while (dist > 0 && K.state === 'fly') {
        const st = Math.min(2, dist); dist -= st;
        const nx = K.x + K.dx * st, ny = K.y + K.dy * st;
        if (L.solidPx(nx, ny)) {
          const tx = Math.floor(nx / T), ty = Math.floor(ny / T);
          const otx = Math.floor(K.x / T), oty = Math.floor(K.y / T);
          K.side = (otx !== tx && oty === ty) ? 'side' : (oty !== ty && otx === tx) ? (K.dy > 0 ? 'top' : 'bottom') : 'corner';
          K.hitTx = tx; K.hitTy = ty; K.x = nx; K.y = ny; K.state = 'stuck';
          F.burst(K.x - K.dx * 2, K.y - K.dy * 2, 6, ['#ffffff', '#ffd27a', '#ff9f5a'], 80, { angle: Math.atan2(-K.dy, -K.dx), spread: 1.6, life: 0.2, add: true });
          F.shake(0.8);
        } else { K.x = nx; K.y = ny; }
      }
      K.trail.push({ x: K.x, y: K.y });
      if (K.trail.length > 6) K.trail.shift();
      K.t += dt;
      if (K.state === 'fly' && (K.t > K_LIFE || K.x < 0 || K.x > L.pw || K.y > L.ph + 20)) {
        K.state = 'drop'; K.vy = -50; K.fade = 0.45;
      }
    } else if (K.state === 'drop') {
      K.vy += 700 * dt; K.x += K.dx * 50 * dt; K.y += K.vy * dt; K.fade -= dt;
      if (K.fade <= 0) K.state = 'none';
    } else if (K.state === 'stuck') {
      K.t += dt;
    }
  };

  K.teleport = function () {
    if (K.state !== 'fly' && K.state !== 'stuck') return false;
    const fromX = P.x, fromY = P.y, ghostImg = P.snapshot('#ff4757');
    let spot = null;
    if (K.state === 'stuck') {
      const top = K.hitTy * T;
      // Kantenhilfe: knapp unter einer Kante -> oben drauf stellen
      if (K.side === 'side' && K.y - top < 13 && !L.solid(K.hitTx, K.hitTy - 1)) {
        const sx = K.dx > 0 ? K.hitTx * T + 1 : K.hitTx * T + T - P.w - 1, sy = top - P.h;
        if (!L.rectSolid(sx, sy, P.w, P.h)) spot = { x: sx, y: sy };
      }
      if (!spot && (K.side === 'top' || K.side === 'corner') && !L.solid(K.hitTx, K.hitTy - 1)) {
        const sx = Math.round(G.clamp(K.x - P.w / 2, K.hitTx * T - P.w + 2, K.hitTx * T + T - 2)), sy = top - P.h;
        if (!L.rectSolid(sx, sy, P.w, P.h)) spot = { x: sx, y: sy };
      }
      if (!spot) spot = findFree(K.x - K.dx * 7 - P.w / 2, K.y - K.dy * 7 - P.h / 2);
    } else spot = findFree(K.x - P.w / 2, K.y - P.h / 2);
    if (!spot) { F.burst(K.x, K.y, 5, '#8d839c', 40, { life: 0.2 }); return false; }

    // Nachbilder entlang der Strecke
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      F.ghost(ghostImg, Math.round(fromX + P.w / 2 + (spot.x - fromX) * t) - G.foxCanvas.OX, Math.round(fromY + P.h + (spot.y - fromY) * t) - G.foxCanvas.OY, false, 0.12 + t * 0.2);
    }
    const ax = fromX + P.w / 2, ay = fromY + 6, bx = spot.x + P.w / 2, by = spot.y + 6;
    const len = Math.hypot(bx - ax, by - ay);
    for (let d = 0; d < len; d += 3) {
      const t = d / len;
      F.p(G.lerp(ax, bx, t) + (Math.random() - 0.5) * 3, G.lerp(ay, by, t) + (Math.random() - 0.5) * 3, 0, -6, 0.15 + Math.random() * 0.25, G.pick(['#ff4757', '#ff8a96', '#ffffff']), { add: true });
    }
    F.burst(bx, by, 14, ['#ffffff', '#ff4757', '#ff8a96'], 110, { life: 0.3, drag: 3, add: true });
    F.burst(ax, ay, 8, ['#ff4757', '#7a1426'], 60, { life: 0.3, drag: 3 });

    const flying = K.state === 'fly';
    P.x = spot.x; P.y = spot.y; P.jumping = false; P.wallLock = 0; P.onGround = false;
    if (flying) { P.vx = K.dx * 195; P.vy = K.dy * 195; if (P.vy > 0) P.vy *= 0.6; P.hover = 0.05; }
    else { P.vx = 0; P.vy = 0; P.hover = 0.2; }
    if (Math.abs(K.dx) > 0.2) P.face = Math.sign(K.dx);
    P.resetChains();
    K.state = 'none';
    P.throwCd = 0.05;
    F.hitstop(0.035); F.shake(2); F.flashOn(0.12, '#ffffff');
    return true;
  };

  K.draw = function (ctx) {
    if (K.state === 'none') return;
    if (K.state === 'fly') {
      K.trail.forEach((p, i) => { ctx.globalAlpha = (i + 1) / K.trail.length * 0.4; ctx.fillStyle = '#ff8a96'; ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); });
      ctx.globalAlpha = 1;
    }
    if (K.state === 'stuck') {
      const a = 0.5 + Math.sin(K.t * 10) * 0.3;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.6; ctx.fillStyle = '#ff4757';
      ctx.fillRect(Math.round(K.x - K.dx * 5) - 1, Math.round(K.y - K.dy * 5) - 1, 3, 3);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    G.drawKunai(ctx, K.x, K.y, K.dx, K.dy, K.state === 'drop' ? Math.max(0, K.fade / 0.45) : 1);
  };

  // Ziel-Vorschau (gestrichelte Linie bis zur ersten Wand)
  P.drawAim = function (ctx) {
    if (P.dead || K.state === 'fly' || I.src === 'kb') return;
    const d = I.aim(P.cx(), P.cy(), P.face, G.cam);
    let x = P.cx(), y = P.cy();
    const range = K_SPEED * K_LIFE;
    for (let s = 0; s < range; s += 2) {
      x += d.x * 2; y += d.y * 2;
      if (L.solidPx(x, y)) { ctx.fillStyle = '#ff4757'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); break; }
      if (s > 10 && (s % 8) < 2) { ctx.globalAlpha = 0.45 * (1 - s / range); ctx.fillStyle = '#ff8a96'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); ctx.globalAlpha = 1; }
    }
  };
})();
