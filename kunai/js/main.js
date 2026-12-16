'use strict';
// Spielschleife, Kamera, Zustände (Titel, Spiel, Pause, Ziel) und HUD.
(function () {
  const Dc = G.deco, I = G.input, L = G.level, P = G.player, K = G.kunai, F = G.fx, B = G.bg, C = G.COL;
  const screen = document.getElementById('screen');
  const sctx = screen.getContext('2d');
  const buf = G.canvas(G.W, G.H), ctx = buf.x;
  const view = { s: 1, ox: 0, oy: 0 };
  const cam = G.cam = { x: 0, y: 0 };
  const game = G.game = { state: 'title', t: 0, time: 0, deaths: 0, check: null, clearT: 0, best: null };

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    screen.width = Math.max(1, Math.floor(innerWidth * dpr));
    screen.height = Math.max(1, Math.floor(innerHeight * dpr));
    let s = Math.min(screen.width / G.W, screen.height / G.H);
    if (s >= 2 && Math.floor(s) / s > 0.85) s = Math.floor(s);
    view.s = s;
    view.ox = Math.floor((screen.width - G.W * s) / 2);
    view.oy = Math.floor((screen.height - G.H * s) / 2);
  }
  addEventListener('resize', resize);
  resize();
  I.bind(screen, view);

  B.build();
  L.load(G.MAP_TEST);
  Dc.build();

  game.start = function () {
    game.state = 'play'; game.time = 0; game.deaths = 0; game.clearT = 0;
    for (const e of L.ents) if (e.type === 'check') { e.on = false; e.t = 0; }
    game.check = { x: L.start.x, y: L.start.by - P.h };
    F.reset();
    P.spawn(game.check.x, game.check.y);
    snapCam();
  };
  game.respawn = function () {
    F.ghosts.length = 0;
    P.spawn(game.check.x, game.check.y);
    F.burst(P.cx(), P.y + 7, 16, ['#ff4757', '#ffffff', '#ff8a96'], 70, { life: 0.4, drag: 3, add: true });
    F.flashOn(0.2, '#000000');
  };

  function camTarget() {
    return {
      x: G.clamp(P.cx() - G.W / 2 + P.face * 22 + P.vx * 0.12, 0, L.pw - G.W),
      y: G.clamp(P.y - G.H / 2 + 6, 0, L.ph - G.H),
    };
  }
  function snapCam() { const t = camTarget(); cam.x = t.x; cam.y = t.y; }

  // ---------- Logik ----------
  function tick(dt) {
    game.t += dt;
    if (game.state === 'title') {
      cam.x = (Math.sin(game.t * 0.06) * 0.5 + 0.5) * (L.pw - G.W);
      cam.y = L.ph - G.H - 20;
      if (I.any) game.start();
      B.updatePetals(dt, cam, game.t); F.update(dt);
      return;
    }
    if (game.state === 'pause') {
      if (I.pressed('pause') || I.pressed('confirm')) game.state = 'play';
      return;
    }
    if (game.state === 'clear') {
      game.clearT += dt;
      F.update(dt); B.updatePetals(dt, cam, game.t);
      if (game.clearT > 0.8 && (I.pressed('restart') || I.pressed('confirm'))) game.start();
      if (Math.random() < 0.5) { const e = L.ents.find((q) => q.type === 'exit'); F.p(e.x + (Math.random() - 0.5) * 18, e.y, 0, -30 - Math.random() * 30, 1, G.pick(['#ffd27a', '#ff4757']), { add: true }); }
      return;
    }
    // play
    if (I.pressed('pause')) { game.state = 'pause'; return; }
    if (I.pressed('restart') && !P.dead) { game.respawn(); }
    if (F.stop > 0) { F.stop -= dt; return; }

    game.time += dt;
    P.update(dt);
    K.update(dt);
    F.update(dt);

    for (const e of L.ents) {
      if (e.type === 'check') {
        if (e.on) e.t += dt;
        if (!e.on && !P.dead && Math.abs(P.cx() - e.x) < 12 && Math.abs(P.y + P.h - e.y) < 20) {
          for (const o of L.ents) if (o.type === 'check' && o !== e) o.on = o.on && o.x > e.x;
          e.on = true; e.t = 0;
          game.check = { x: e.x - P.w / 2, y: e.y - P.h };
          F.burst(e.x, e.y - 11, 18, ['#ffd27a', '#ffb347', '#ff7a3a'], 80, { life: 0.5, g: -40, add: true });
        }
      } else if (e.type === 'sign') {
        const near = Math.abs(P.cx() - e.x) < 34 && Math.abs(P.y + P.h - e.y) < 40 && !P.dead;
        e.near = G.approach(e.near, near ? 1 : 0, dt * 6);
      } else if (e.type === 'exit') {
        if (!P.dead && Math.abs(P.cx() - e.x) < 9 && P.y + P.h > e.y - 30 && P.y < e.y) {
          game.state = 'clear'; game.clearT = 0;
          if (game.best === null || game.time < game.best) game.best = game.time;
          F.burst(P.cx(), P.y + 6, 30, ['#ffffff', '#ffd27a', '#ff4757'], 140, { life: 0.7, drag: 2, add: true });
          F.flashOn(0.5, '#ffffff');
        }
      }
    }

    const t = camTarget(), k = 1 - Math.exp(-dt * 7);
    cam.x += (t.x - cam.x) * k; cam.y += (t.y - cam.y) * (1 - Math.exp(-dt * 5));
    B.updatePetals(dt, cam, game.t);
  }

  // ---------- Zeichnen ----------
  function fmtTime(s) {
    const m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
  }

  function render() {
    const sh = F.offset();
    const cx = Math.round(cam.x) - sh.x, cy = Math.round(cam.y) - sh.y;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    B.draw(ctx, cam, game.t);
    Dc.drawRays(ctx, cam, game.t);

    ctx.setTransform(1, 0, 0, 1, -cx, -cy);
    ctx.drawImage(Dc.back, 0, 0);
    Dc.drawHanging(ctx, game.t);
    L.drawGlow(ctx, game.t);
    Dc.drawHangingGlow(ctx, game.t);
    ctx.drawImage(L.tiles, 0, 0);
    L.drawEnts(ctx, game.t);
    const playing = game.state !== 'title';
    if (playing) {
      P.drawAim(ctx);
      F.drawGhosts(ctx);
      K.draw(ctx);
      P.draw(ctx);
    }
    Dc.drawGrass(ctx, game.t, { x: cx, y: cy }, playing ? P : null);
    F.drawParts(ctx);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    Dc.drawLighting(ctx, { x: cx, y: cy }, game.t, playing ? P : null, K, L.ents);
    Dc.drawFlies(ctx, { x: cx, y: cy }, game.t);
    B.drawPetals(ctx, game.t);
    Dc.drawForeground(ctx, { x: cx, y: cy }, game.t);
    ctx.drawImage(B.vignette, 0, 0);
    ctx.setTransform(1, 0, 0, 1, -cx, -cy);
    L.drawSignText(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (F.flash > 0) { ctx.globalAlpha = F.flash * 0.6; ctx.fillStyle = F.flashCol; ctx.fillRect(0, 0, G.W, G.H); ctx.globalAlpha = 1; }

    if (game.state === 'title') drawTitle();
    else drawHud();
    if (game.state === 'pause') drawPause();
    if (game.state === 'clear') drawClear();
    drawCursor();

    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.imageSmoothingEnabled = false;
    sctx.fillStyle = '#05040a'; sctx.fillRect(0, 0, screen.width, screen.height);
    sctx.drawImage(buf.c, view.ox, view.oy, G.W * view.s, G.H * view.s);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,6,16,0.9)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = C.red; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillStyle = '#3a2a4a'; ctx.fillRect(x, y + 1, 1, h - 2); ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
  }

  function drawHud() {
    G.text(ctx, fmtTime(game.time), 6, 6, C.ui);
    G.text(ctx, 'DEATHS ' + game.deaths, 6, 14, C.uiDim);
    G.text(ctx, 'KUNAI  STEP 1', G.W - 6, 6, '#5c5276', { align: 'right' });
    // Kunai-Anzeige
    const ready = K.state === 'none' || K.state === 'drop';
    ctx.fillStyle = ready ? C.red : '#3a2a4a';
    ctx.fillRect(6, 24, 9, 1);
    G.drawKunai(ctx, 14, 24, 1, 0, ready ? 1 : 0.35);
    if (K.state === 'stuck' || K.state === 'fly') G.text(ctx, I.src === 'pad' ? 'B  TELEPORT' : I.src === 'mouse' ? 'RMB  TELEPORT' : 'K  TELEPORT', 20, 22, '#ff8a96');
  }

  function drawTitle() {
    ctx.fillStyle = 'rgba(5,3,12,0.35)'; ctx.fillRect(0, 0, G.W, G.H);
    const bob = Math.round(Math.sin(game.t * 2) * 1);
    const wag = Math.sin(game.t * 2.4) * 0.35;
    const tail = [0, 1, 2, 3, 4, 5].map((i) => ({ x: -4 - 3 * i, y: -14 + 1.0 * i - 0.5 * i * i + wag * i * 0.5 }));
    const ribbon = [0, 1, 2, 3].map((i) => ({ x: -6 - 1.4 * i, y: -28 + 1.7 * i + Math.sin(game.t * 3 + i) * 0.5 }));
    const fox = G.foxCanvas(1, 'idle', game.t);
    ctx.fillStyle = 'rgba(255,90,110,0.08)';
    ctx.beginPath(); ctx.arc(100, 140, 62, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(fox, 100 - G.foxCanvas.OX * 3, 200 - G.foxCanvas.OY * 3 + bob, fox.width * 3, fox.height * 3);
    G.text(ctx, 'KUNAI', G.W / 2 + 60, 70 + bob, C.red, { scale: 7, align: 'center', shadow: '#2a0610' });
    ctx.fillStyle = C.red; ctx.fillRect(G.W / 2 - 10, 116, 140, 1);
    G.text(ctx, 'WORKING TITLE  -  PROTOTYPE', G.W / 2 + 60, 123, C.uiDim, { align: 'center' });
    if (Math.floor(game.t * 2) % 2 === 0) G.text(ctx, 'CLICK OR PRESS ANY KEY', G.W / 2 + 60, 152, C.paper, { align: 'center' });
    G.text(ctx, 'A/D MOVE   SPACE JUMP   MOUSE AIM', G.W / 2 + 60, 200, C.ui, { align: 'center' });
    G.text(ctx, 'LMB / J THROW KUNAI   RMB / K / SHIFT TELEPORT', G.W / 2 + 60, 211, C.ui, { align: 'center' });
    G.text(ctx, 'R RESTART AT CHECKPOINT   ESC PAUSE', G.W / 2 + 60, 222, C.uiDim, { align: 'center' });
  }

  function drawPause() {
    ctx.fillStyle = 'rgba(5,3,12,0.55)'; ctx.fillRect(0, 0, G.W, G.H);
    const px = G.W / 2 - 100, py = G.H / 2 - 54;
    panel(px, py, 200, 108);
    G.text(ctx, 'PAUSED', G.W / 2, py + 8, C.red, { scale: 2, align: 'center' });
    const rows = [
      ['MOVE', 'A / D   LEFT STICK'], ['JUMP', 'SPACE   A'], ['AIM', 'MOUSE   RIGHT STICK   WASD'],
      ['THROW', 'LMB   J   X / RT'], ['TELEPORT', 'RMB   K   SHIFT   B / RB'], ['DROP', 'S + SPACE'], ['RESTART', 'R   Y'],
    ];
    rows.forEach(([a, b], i) => { G.text(ctx, a, px + 12, py + 28 + i * 9, C.gold); G.text(ctx, b, px + 60, py + 28 + i * 9, C.ui); });
    G.text(ctx, 'ESC TO CONTINUE', G.W / 2, py + 96, C.uiDim, { align: 'center' });
  }

  function drawClear() {
    const a = Math.min(1, game.clearT * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(5,3,12,0.6)'; ctx.fillRect(0, 0, G.W, G.H);
    const py = G.H / 2 - 42;
    panel(G.W / 2 - 90, py, 180, 84);
    G.text(ctx, 'STAGE CLEAR', G.W / 2, py + 10, C.red, { scale: 2, align: 'center', shadow: '#2a0610' });
    G.text(ctx, 'TIME    ' + fmtTime(game.time), G.W / 2, py + 34, C.paper, { align: 'center' });
    G.text(ctx, 'DEATHS  ' + game.deaths, G.W / 2, py + 44, C.paper, { align: 'center' });
    if (game.best !== null) G.text(ctx, 'BEST    ' + fmtTime(game.best), G.W / 2, py + 54, C.gold, { align: 'center' });
    if (game.clearT > 0.8 && Math.floor(game.t * 2) % 2 === 0) G.text(ctx, 'PRESS R OR CLICK TO PLAY AGAIN', G.W / 2, py + 70, C.uiDim, { align: 'center' });
    ctx.globalAlpha = 1;
  }

  function drawCursor() {
    if (I.src !== 'mouse' || !I.mouse.inside) return;
    const x = Math.round(I.mouse.x), y = Math.round(I.mouse.y);
    ctx.fillStyle = '#ff4757';
    ctx.fillRect(x - 4, y, 3, 1); ctx.fillRect(x + 2, y, 3, 1);
    ctx.fillRect(x, y - 4, 1, 3); ctx.fillRect(x, y + 2, 1, 3);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
  }

  // ---------- Schleife ----------
  const STEP = 1 / 120;
  let last = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    I.pollPad();
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 12) {
      tick(STEP); acc -= STEP; n++;
      if (n === 1) I.endFrame();
    }
    if (acc > STEP) acc = 0;
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  G.debug = { tick, render, view };
})();
