'use strict';
// Eingabe: Tastatur, Maus und Controller.
(function () {
  const I = G.input = {
    down: new Set(), hit: new Set(), any: false, src: 'kb',
    mouse: { x: G.W / 2, y: G.H / 2, inside: false },
    pad: { ax: 0, ay: 0, rx: 0, ry: 0, btn: [] },
  };
  const KEYS = {
    left: ['KeyA', 'ArrowLeft', 'pad14'], right: ['KeyD', 'ArrowRight', 'pad15'],
    up: ['KeyW', 'ArrowUp', 'pad12'], down: ['KeyS', 'ArrowDown', 'pad13'],
    jump: ['Space', 'pad0'],
    throw: ['KeyJ', 'mouse0', 'pad2', 'pad7'],
    tele: ['KeyK', 'ShiftLeft', 'ShiftRight', 'mouse2', 'pad1', 'pad5', 'pad6'],
    restart: ['KeyR', 'pad3'], pause: ['Escape', 'KeyP', 'pad9'],
    confirm: ['Enter', 'Space', 'pad0', 'pad9', 'mouse0'],
  };
  const BLOCK = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];

  addEventListener('keydown', (e) => {
    if (BLOCK.includes(e.code)) e.preventDefault();
    if (!e.repeat) { I.hit.add(e.code); I.any = true; }
    I.down.add(e.code);
    if (['KeyJ', 'KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(e.code)) I.src = 'kb';
  });
  addEventListener('keyup', (e) => I.down.delete(e.code));
  addEventListener('blur', () => I.down.clear());

  I.held = (a) => KEYS[a].some((k) => I.down.has(k));
  I.pressed = (a) => KEYS[a].some((k) => I.hit.has(k));

  I.bind = function (canvas, view) {
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      const sx = (e.clientX - r.left) * (canvas.width / r.width);
      const sy = (e.clientY - r.top) * (canvas.height / r.height);
      I.mouse.x = (sx - view.ox) / view.s;
      I.mouse.y = (sy - view.oy) / view.s;
    };
    canvas.addEventListener('mousemove', (e) => { pos(e); I.src = 'mouse'; I.mouse.inside = true; });
    canvas.addEventListener('mouseleave', () => { I.mouse.inside = false; });
    canvas.addEventListener('mousedown', (e) => {
      pos(e); I.src = 'mouse'; I.mouse.inside = true;
      const k = 'mouse' + e.button; I.hit.add(k); I.down.add(k); I.any = true;
      e.preventDefault();
    });
    addEventListener('mouseup', (e) => I.down.delete('mouse' + e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  I.pollPad = function () {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null;
    for (const q of pads) if (q && q.connected) { p = q; break; }
    if (!p) return;
    const dz = (v) => (Math.abs(v) < 0.25 ? 0 : v);
    I.pad.ax = dz(p.axes[0] || 0); I.pad.ay = dz(p.axes[1] || 0);
    I.pad.rx = dz(p.axes[2] || 0); I.pad.ry = dz(p.axes[3] || 0);
    p.buttons.forEach((b, i) => {
      const on = b.pressed || b.value > 0.5, k = 'pad' + i;
      if (on && !I.down.has(k)) { I.hit.add(k); I.any = true; I.src = 'pad'; }
      if (on) I.down.add(k); else I.down.delete(k);
    });
    if (Math.hypot(I.pad.ax, I.pad.ay) > 0.5 || Math.hypot(I.pad.rx, I.pad.ry) > 0.5) I.src = 'pad';
  };

  I.moveX = function () {
    const k = (I.held('right') ? 1 : 0) - (I.held('left') ? 1 : 0);
    if (k) return k;
    return Math.abs(I.pad.ax) > 0.3 ? Math.sign(I.pad.ax) : 0;
  };
  I.downHeld = () => I.held('down') || I.pad.ay > 0.6;

  // Zielrichtung für den Kunai (normalisiert).
  I.aim = function (px, py, face, cam) {
    let dx = 0, dy = 0;
    if (I.src === 'mouse') {
      dx = I.mouse.x + cam.x - px; dy = I.mouse.y + cam.y - py;
    } else if (I.src === 'pad') {
      if (Math.hypot(I.pad.rx, I.pad.ry) > 0.35) { dx = I.pad.rx; dy = I.pad.ry; }
      else if (Math.hypot(I.pad.ax, I.pad.ay) > 0.35) { dx = I.pad.ax; dy = I.pad.ay; }
    } else {
      dx = (I.held('right') ? 1 : 0) - (I.held('left') ? 1 : 0);
      dy = (I.held('down') ? 1 : 0) - (I.held('up') ? 1 : 0);
    }
    const l = Math.hypot(dx, dy);
    if (l < 0.001) return { x: face, y: 0 };
    return { x: dx / l, y: dy / l };
  };

  I.endFrame = function () { I.hit.clear(); I.any = false; };
})();
