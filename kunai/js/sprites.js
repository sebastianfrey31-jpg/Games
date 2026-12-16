'use strict';
// Spielfigur: weißes Fuchsmädchen (Kitsune-Kunoichi) als Pixel-Art-Sprite-Sheets.
// Jedes Bild ist 64x64, Blick nach rechts, Füße auf Zeile 55.
(function () {
  const FW = 64, FH = 64, BASE = 55;
  // ax = waagerechte Mitte der Figur im Bild (für stabile Füße), ms = Dauer pro Bild, loop = Wiederholen
  const ANIMS = {
    idle: { file: 'idle', n: 6, ms: 120, loop: true, ax: 32 },
    run: { file: 'run', n: 8, ms: 70, loop: true, ax: 28 },
    jump: { file: 'jump', n: 3, ms: 90, loop: false, ax: 30 },
    fall: { file: 'fall', n: 3, ms: 100, loop: true, ax: 33 },
    wall: { file: 'wall_slide', n: 2, ms: 150, loop: true, ax: 50, h: 68, base: 59 },
    throw: { file: 'throw', n: 6, ms: 60, loop: false, ax: 25 },
  };
  for (const a of Object.values(ANIMS)) {
    a.img = new Image();
    a.img.src = 'art/' + a.file + '.png';
  }
  G.foxAnims = ANIMS;
  G.foxDur = (name) => ANIMS[name].n * ANIMS[name].ms / 1000;

  function frameIndex(a, t) {
    const i = Math.floor((t * 1000) / a.ms);
    return a.loop ? i % a.n : Math.min(i, a.n - 1);
  }

  // Zeichnet die Figur mit den Füßen bei (ox, oy)
  G.drawFox = function (ctx, ox, oy, face, name, t) {
    const a = ANIMS[name] || ANIMS.idle;
    if (!a.img.complete || !a.img.naturalWidth) return;
    const i = frameIndex(a, t), fh = a.h || FH;
    const x = Math.round(ox), y = Math.round(oy) - (a.base || BASE) - 1;
    if (face < 0) {
      ctx.save(); ctx.translate(x + a.ax, y); ctx.scale(-1, 1);
      ctx.drawImage(a.img, i * FW, 0, FW, fh, 0, 0, FW, fh);
      ctx.restore();
    } else ctx.drawImage(a.img, i * FW, 0, FW, fh, x - a.ax, y, FW, fh);
  };
  // Kopie in eigene Leinwand (für Nachbilder/Titel), optional einfarbig. Füße bei (OX, OY).
  const OX = 40, OY = 66;
  G.foxCanvas = function (face, name, t, tint) {
    const k = G.canvas(80, 70);
    G.drawFox(k.x, OX, OY, face, name, t);
    if (tint) { k.x.globalCompositeOperation = 'source-in'; k.x.fillStyle = tint; k.x.fillRect(0, 0, 80, 70); }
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
