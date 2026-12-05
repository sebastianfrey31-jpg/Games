'use strict';
// Spielfigur: weißes Fuchsmädchen. Kopf und Körper sind Pixel-Sprites,
// Arme und Beine werden pro Pose gezeichnet, Schweif und Schleife sind Physik-Ketten.
(function () {
  const PAL = {
    k: '#1b1326', H: '#f4eef6', h: '#bcb2d0', e: '#e8708e', s: '#f9dcc8', S: '#dca892',
    r: '#e0283c', w: '#ffffff', b: '#43397a', B: '#2e2658', l: '#6152a0', R: '#d8283a', D: '#8e1a2c',
    W: '#ebe5f1', g: '#b3a9c6',
  };
  const OUT = PAL.k;
  // Kopf 12x13, Blick nach rechts
  const HEAD = [
    '.k......k...',
    'kek....kHk..',
    'kHek..kHek..',
    'kHHek.kHHek.',
    '.kHHHkkHHHk.',
    'kHHHHHHHHHHk',
    'khHHHHHHHHHk',
    'khHHHHhHHhHk',
    'khHHHhssHshk',
    'khHHhsswrssk',
    'khHHhsssrsk.',
    '.khHhkssSk..',
    '..kkk.kkk...',
  ];
  const BLINK = HEAD.map((row, i) => i === 9 ? 'khHHhssssssk' : i === 10 ? 'khHHhssksk..'.padEnd(12, '.') : row);
  BLINK[10] = 'khHHhsssksk.';
  const TORSO = [
    '..kWWk..',
    '.kbWWbk.',
    'kbbllbbk',
    'kbbbbbbk',
    'kRRRRRRk',
    'kDRRRRDk',
  ];
  const SKIRT = [
    '.kbbbbbbk.',
    'kbBbbbBbbk',
    'kkkkkkkkkk',
  ];

  function img(rows) {
    const w = rows[0].length, h = rows.length;
    const a = G.canvas(w, h), b = G.canvas(w, h);
    rows.forEach((row, y) => row.split('').forEach((ch, x) => {
      if (ch === '.') return;
      a.x.fillStyle = PAL[ch] || '#f0f'; a.x.fillRect(x, y, 1, 1);
      b.x.fillStyle = PAL[ch] || '#f0f'; b.x.fillRect(w - 1 - x, y, 1, 1);
    }));
    return [a.c, b.c];
  }
  const IMG = { head: img(HEAD), blink: img(BLINK), torso: img(TORSO), skirt: img(SKIRT) };

  // ---------- Posen ----------
  const TAU = Math.PI * 2;
  function ik(hx, hy, fx, fy, len, bend) {
    const dx = fx - hx, dy = fy - hy, d = Math.min(Math.hypot(dx, dy), len * 2 - 0.01);
    const mx = hx + dx / 2, my = hy + dy / 2;
    const h = Math.sqrt(Math.max(0, len * len - (d / 2) * (d / 2)));
    const l = Math.hypot(dx, dy) || 1;
    return { x: mx - (dy / l) * h * bend, y: my + (dx / l) * h * bend };
  }

  G.foxPose = function (anim, t, o = {}) {
    const p = { bob: 0, lean: 0, legs: [], arms: [] };
    const hip = (i) => ({ x: i ? 1.5 : -1.5, y: -8 });
    let feet, hands;
    if (anim === 'run') {
      const ph = t * TAU * 2.3;
      p.bob = Math.abs(Math.cos(ph)) > 0.6 ? 0 : -1; p.lean = 1;
      feet = [0, 1].map((i) => { const a = ph + i * Math.PI; return { x: Math.sin(a) * 4.2, y: -Math.max(0, -Math.cos(a)) * 3.2 }; });
      hands = [0, 1].map((i) => { const a = ph + (1 - i) * Math.PI; return { x: Math.sin(a) * 3.2 + 0.5, y: -9 + Math.abs(Math.sin(a)) * -1.2 }; });
    } else if (anim === 'jump') {
      p.bob = -1;
      feet = [{ x: -3, y: -3 }, { x: 2.5, y: -4 }];
      hands = [{ x: -5, y: -16 }, { x: 4, y: -14 }];
    } else if (anim === 'fall') {
      feet = [{ x: -2.5, y: 0 }, { x: 3, y: -1.5 }];
      hands = [{ x: -5, y: -15 }, { x: 5, y: -15 }];
    } else if (anim === 'wall') {
      feet = [{ x: -4, y: -3 }, { x: 0, y: 0 }];
      hands = [{ x: -5, y: -14 }, { x: 3, y: -11 }];
    } else {
      const br = Math.sin(t * 2.6) > 0.2 ? 0 : 1;
      p.bob = br ? 0 : 0; p.breath = br;
      feet = [{ x: -2, y: 0 }, { x: 2, y: 0 }];
      hands = [{ x: -3, y: -9 + br * 0 }, { x: 3, y: -9 }];
    }
    for (let i = 0; i < 2; i++) {
      const hp = hip(i); hp.y += p.bob; hp.x += p.lean * 0.5;
      const f = feet[i];
      p.legs.push({ hip: hp, knee: ik(hp.x, hp.y, f.x, f.y, 4.6, 1), foot: f });
      const sh = { x: (i ? 2 : -2) + p.lean, y: -13 + p.bob + (p.breath ? 1 : 0) };
      let hd = { x: hands[i].x + p.lean, y: hands[i].y + p.bob };
      if (i === 1 && o.throwT > 0) hd = { x: sh.x + o.aimX * 6, y: sh.y + o.aimY * 6 };
      p.arms.push({ sh, el: ik(sh.x, sh.y, hd.x, hd.y, 3.2, -1), hand: hd });
    }
    return p;
  };

  // ---------- Zeichnen ----------
  function line(ctx, ax, ay, bx, by, fn) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 1.5));
    for (let i = 0; i <= n; i++) fn(Math.round(G.lerp(ax, bx, i / n)), Math.round(G.lerp(ay, by, i / n)));
  }
  function limb(ctx, X, Y, pts, w, fill, tipCol) {
    ctx.fillStyle = OUT;
    for (let i = 1; i < pts.length; i++) line(ctx, X(pts[i - 1].x), Y(pts[i - 1].y), X(pts[i].x), Y(pts[i].y), (x, y) => ctx.fillRect(x - 1, y - 1, w + 2, w + 2));
    ctx.fillStyle = fill;
    for (let i = 1; i < pts.length; i++) line(ctx, X(pts[i - 1].x), Y(pts[i - 1].y), X(pts[i].x), Y(pts[i].y), (x, y) => ctx.fillRect(x, y, w, w));
    if (tipCol) { const e = pts[pts.length - 1]; ctx.fillStyle = tipCol; ctx.fillRect(X(e.x), Y(e.y), w, w); }
  }
  function blob(ctx, cx, cy, r, col) {
    ctx.fillStyle = col;
    const ri = Math.ceil(r);
    for (let y = -ri; y <= ri; y++) for (let x = -ri; x <= ri; x++) if (x * x + y * y <= r * r) ctx.fillRect(cx + x, cy + y, 1, 1);
  }

  // Zeichnet die Figur mit den Füßen bei (ox, oy). tail/ribbon: Punkte relativ zu den Füßen.
  G.drawFox = function (ctx, ox, oy, face, pose, o = {}) {
    const X = (x) => Math.round(ox + x * face - (face < 0 ? 1 : 0));
    const Y = (y) => Math.round(oy + y);
    const fl = face < 0 ? 1 : 0;
    // Schweif
    if (o.tail) {
      const R = [1.6, 2.6, 3.1, 3.3, 3, 2.1];
      o.tail.forEach((p, i) => blob(ctx, Math.round(ox + p.x), Math.round(oy + p.y), R[i] + 1, OUT));
      o.tail.forEach((p, i) => blob(ctx, Math.round(ox + p.x), Math.round(oy + p.y), R[i], PAL.H));
      { const p = o.tail[5]; blob(ctx, Math.round(ox + p.x), Math.round(oy + p.y), 1.5, PAL.e); }
      o.tail.forEach((p, i) => { if (i < 5) { ctx.fillStyle = PAL.h; ctx.fillRect(Math.round(ox + p.x) - 1, Math.round(oy + p.y + R[i] - 1), 3, 1); } });
    }
    // Schleifenbänder
    if (o.ribbon) {
      ctx.fillStyle = PAL.R;
      o.ribbon.forEach((p, i) => ctx.fillRect(Math.round(ox + p.x), Math.round(oy + p.y), i < 2 ? 2 : 1, 1));
    }
    const [bl, fr] = [0, 1].map((i) => pose.legs[i]);
    const [ba, fa] = [0, 1].map((i) => pose.arms[i]);
    limb(ctx, X, Y, [ba.sh, ba.el, ba.hand], 1, PAL.B, PAL.S);
    limb(ctx, X, Y, [bl.hip, bl.knee, bl.foot], 2, PAL.B);
    ctx.fillStyle = PAL.D; ctx.fillRect(X(bl.foot.x) + (face > 0 ? 0 : -1), Y(bl.foot.y) + 1, 3, 1);
    limb(ctx, X, Y, [fr.hip, fr.knee, fr.foot], 2, PAL.B);
    ctx.fillStyle = PAL.R; ctx.fillRect(X(fr.foot.x) + (face > 0 ? 0 : -1), Y(fr.foot.y) + 1, 3, 1);
    const lx = pose.lean * face, by = pose.bob;
    ctx.drawImage(IMG.skirt[fl], Math.round(ox - 5 + lx * 0.5), Y(-9 + by));
    ctx.drawImage(IMG.torso[fl], Math.round(ox - 4 + lx), Y(-14 + by + (pose.breath ? 1 : 0)));
    const head = o.blink ? IMG.blink : IMG.head;
    ctx.drawImage(head[fl], Math.round(ox - 6 + lx + (face > 0 ? 0 : 0)), Y(-26 + by + (pose.breath ? 1 : 0)));
    // Schleife am Hinterkopf
    ctx.fillStyle = PAL.R;
    const rx = X(-5 + pose.lean), ry = Y(-17 + by);
    ctx.fillRect(rx - 1, ry, 3, 2);
    ctx.fillStyle = PAL.D; ctx.fillRect(rx, ry, 1, 2);
    limb(ctx, X, Y, [fa.sh, fa.el, fa.hand], 1, PAL.b, PAL.s);
  };

  // Figur in eine kleine Leinwand rendern (für Nachbilder und Blitz-Effekte)
  const BOX = 44, OX = 22, OY = 38;
  G.foxCanvas = function (face, pose, o, tint) {
    const k = G.canvas(BOX, BOX);
    G.drawFox(k.x, OX, OY, face, pose, o);
    if (tint) { k.x.globalCompositeOperation = 'source-in'; k.x.fillStyle = tint; k.x.fillRect(0, 0, BOX, BOX); }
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
