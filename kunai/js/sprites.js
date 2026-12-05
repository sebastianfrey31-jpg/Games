'use strict';
// Pixel-Sprites der Spielfigur (Schattenläuferin mit rotem Stirnband).
(function () {
  const PAL = {
    k: '#0a0912', b: '#262c4e', g: '#3d4c80', d: '#161a33',
    s: '#efc7a0', w: '#fff4dc', r: '#d8283a',
  };
  const TOP = [
    '....kkkk....',
    '...kbbbbk...',
    '..kbbbbbbk..',
    '..kbbsswsk..',
    '..krrrrrrk..',
    '...kddddk...',
    '..kbbgggbk..',
    '.kbbbggbbbk.',
    '.ksbbggbbsk.',
    '..kkrrrrkk..',
  ];
  const LEGS = {
    idle: ['...kbbbbk...', '...kbbkbbk..', '...kbk.kbk..', '...kbk.kbk..', '..kkkk.kkkk.'],
    run1: ['...kbbbbk...', '..kbbkkbbk..', '.kbbk..kbbk.', '.kbk....kbk.', 'kkk.....kkkk'],
    run2: ['...kbbbbk...', '....kbbbk...', '....kbbk....', '....kbbk....', '....kkkkk...'],
    run3: ['...kbbbbk...', '...kbbkbk...', '..kbbk.kbk..', '.kbk...kbk..', '.kkk...kkkk.'],
    jump: ['...kbbbbk...', '..kbbkkbbk..', '..kbk..kbbk.', '...kk...kk..', '............'],
    fall: ['...kbbbbk...', '..kbk..kbk..', '.kbk....kbk.', '.kk......kk.', '............'],
  };
  const FW = 12, FH = 15;

  function compose(legs, off) {
    const grid = [];
    for (let y = 0; y < FH; y++) grid.push('.'.repeat(FW).split(''));
    LEGS[legs].forEach((row, i) => row.padEnd(FW, '.').split('').forEach((ch, x) => { if (ch !== '.') grid[10 + i][x] = ch; }));
    TOP.forEach((row, i) => row.padEnd(FW, '.').split('').forEach((ch, x) => { if (ch !== '.' && i + off < FH) grid[i + off][x] = ch; }));
    return grid;
  }
  function paint(grid, solid) {
    const k = G.canvas(FW, FH);
    grid.forEach((row, y) => row.forEach((ch, x) => {
      if (ch === '.') return;
      k.x.fillStyle = solid || PAL[ch] || '#f0f';
      k.x.fillRect(x, y, 1, 1);
    }));
    return k.c;
  }
  function frame(legs, off) {
    const grid = compose(legs, off);
    return { img: paint(grid), red: paint(grid, '#ff4757'), white: paint(grid, '#fff6e6') };
  }

  G.sprites = {
    FW, FH,
    player: {
      idle: [frame('idle', 0), frame('idle', 1)],
      run: [frame('run1', 1), frame('run2', 0), frame('run3', 1), frame('run2', 0)],
      jump: [frame('jump', 0)],
      fall: [frame('fall', 0)],
      wall: [frame('fall', 0)],
    },
  };

  // Kunai als Pixel-Linie entlang der Flugrichtung.
  G.drawKunai = function (ctx, x, y, dx, dy, alpha = 1) {
    ctx.globalAlpha = alpha;
    const cols = ['#ffffff', '#d6d9e6', '#a9aec4', '#8d92aa', '#5c6078', '#3b3e52', '#d8283a', '#d8283a'];
    for (let i = 0; i < cols.length; i++) {
      ctx.fillStyle = cols[i];
      ctx.fillRect(Math.round(x - dx * i), Math.round(y - dy * i), 1, 1);
    }
    ctx.fillStyle = '#7a1426';
    ctx.fillRect(Math.round(x - dx * 8 - dy), Math.round(y - dy * 8 + dx), 1, 1);
    ctx.globalAlpha = 1;
  };
})();
