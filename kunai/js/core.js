'use strict';
// Grundlagen: Konstanten, Hilfsfunktionen, Farben, Pixel-Schrift.
window.G = {};
G.W = 480; G.H = 270; G.T = 16;

G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
G.lerp = (a, b, t) => a + (b - a) * t;
G.approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));
G.rng = function (seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
};
G.canvas = function (w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return { c, x };
};
G.pick = (arr) => arr[(Math.random() * arr.length) | 0];

G.COL = {
  outline: '#0a0912', red: '#d8283a', redHi: '#ff5a64', redDk: '#7a1426',
  paper: '#f3e6cc', gold: '#ffb347', ui: '#e9dcc4', uiDim: '#8d839c',
  stone: '#221d33', stoneDk: '#171325', stoneHi: '#2f2846', edge: '#0f0c19',
  lip: '#4a2238', lipHi: '#8a2f48', moss: '#3a2346',
  wood: '#6e3526', woodHi: '#a8573a', woodDk: '#3a1a14',
  metal: '#8d92aa', metalHi: '#d6d9e6', metalDk: '#3b3e52',
};

// ---------- 3x5 Pixel-Schrift ----------
(function () {
  const GL = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
    E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
    I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
    Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
    Y: '101101010010010', Z: '111001010100111',
    0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
    4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010',
    8: '111101111101111', 9: '111101111001110',
    '.': '000000000000010', ',': '000000000010100', ':': '000010000010000', '-': '000000111000000',
    '/': '001001010100100', '!': '010010010000010', '?': '110001010000010', '(': '010100100100010',
    ')': '010001001001010', '+': '000010111010000', "'": '010010000000000', '>': '100010001010100',
    '<': '001010100010001', '_': '000000000000111', '=': '000111000111000', ' ': '000000000000000',
  };
  const cache = new Map();
  G.textW = (s, sc = 1) => Math.max(0, String(s).length * 4 - 1) * sc;
  function glyphs(x, str, col, ox, oy, sc) {
    x.fillStyle = col;
    for (let i = 0; i < str.length; i++) {
      const g = GL[str[i]] || GL['?'];
      for (let p = 0; p < 15; p++) {
        if (g[p] === '1') x.fillRect(ox + (i * 4 + (p % 3)) * sc, oy + ((p / 3) | 0) * sc, sc, sc);
      }
    }
  }
  G.text = function (ctx, str, x, y, col, o = {}) {
    str = String(str).toUpperCase();
    const sc = o.scale || 1, sh = o.shadow === undefined ? '#05040a' : o.shadow;
    const key = str + '|' + col + '|' + sc + '|' + sh;
    let c = cache.get(key);
    if (!c) {
      if (cache.size > 400) cache.clear();
      const k = G.canvas(G.textW(str, sc) + sc, 5 * sc + sc);
      if (sh) glyphs(k.x, str, sh, sc, sc, sc);
      glyphs(k.x, str, col, 0, 0, sc);
      c = k.c; cache.set(key, c);
    }
    let dx = x;
    if (o.align === 'center') dx = x - Math.floor(c.width / 2);
    else if (o.align === 'right') dx = x - c.width;
    ctx.drawImage(c, Math.round(dx), Math.round(y));
  };
})();
