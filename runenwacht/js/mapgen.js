// Runenwacht – Zufallskarten und Nebenmissionen
(function () {
  const PLACES = ['Rabenfels', 'Moorbach', 'Kaltenstein', 'Eichgrund', 'Graufurt', 'Dornheim', 'Wolfsruh', 'Nebelau',
    'Aschental', 'Lindhain', 'Brunnwald', 'Steinmark', 'Krähenwacht', 'Hohenmoor', 'Silberau', 'Düsterbach'];

  RW.BIOMES = {
    dorf: { label: 'Dorf', tree: 'T', pool: ['orc', 'goblin', 'warg', 'skeleton', 'cultist'],
      theme: { sky: [0x0a080c, 0x6a1c14], fog: [0x1e0f0e, 34, 82], hemi: [0xb0a0a0, 0x140c0a, 0.85], sun: [0xff9050, 2.2, [-20, 18, 14]],
        grass: [0.2, 0.16, 0.2], dirt: [0.06, 0.1, 0.2], exposure: 1.05, ambient: 'embers', sound: 'village', border: 'pine' } },
    wald: { label: 'Wald', tree: 'T', pool: ['warg', 'goblin', 'spider', 'troll', 'orc'],
      theme: { sky: [0x161a22, 0x6a5248], fog: [0x26262a, 28, 76], hemi: [0xa8b4c4, 0x161812, 0.9], sun: [0xffd0a8, 1.8, [14, 22, 18]],
        grass: [0.25, 0.16, 0.19], dirt: [0.08, 0.12, 0.22], exposure: 1.1, ambient: 'leaves', sound: 'forest', border: 'mixed' } },
    friedhof: { label: 'Friedhof', tree: 'D', pool: ['skeleton', 'ghost', 'cultist', 'skeleton'],
      theme: { sky: [0x04060e, 0x1d2747], fog: [0x0c1020, 30, 75], hemi: [0x7a8ac0, 0x18161e, 0.85], sun: [0xb0c4ff, 1.7, [16, 26, -10]],
        grass: [0.3, 0.08, 0.17], dirt: [0.7, 0.04, 0.2], exposure: 1.3, ambient: 'fireflies', mist: true, sound: 'night', border: 'dead' } },
    ruinen: { label: 'Ruinen', tree: 'D', pool: ['cultist', 'orc', 'troll', 'ghost', 'goblin'],
      theme: { sky: [0x2a323c, 0x7a848e], fog: [0x4a545e, 28, 78], hemi: [0xb8c4d4, 0x2a2a26, 1.05], sun: [0xd0d8e4, 1.3, [10, 30, 12]],
        grass: [0.22, 0.12, 0.19], dirt: [0.07, 0.1, 0.22], exposure: 1.1, ambient: 'rain', storm: true, sound: 'storm', border: 'dead' } },
    sumpf: { label: 'Sumpf', tree: 'D', pool: ['spider', 'troll', 'ghost', 'goblin', 'spider'],
      theme: { sky: [0x0a120e, 0x3a4a30], fog: [0x14201a, 22, 66], hemi: [0x9ab09a, 0x0c140c, 0.85], sun: [0xc8e0a0, 1.3, [12, 24, -8]],
        grass: [0.28, 0.16, 0.16], dirt: [0.12, 0.14, 0.16], exposure: 1.2, ambient: 'fireflies', mist: true, sound: 'night', border: 'dead' } },
  };

  const TYPES = {
    eliminate: { obj: 'eliminate', text: 'Besiege alle Feinde', name: (p) => 'Säuberung von ' + p,
      desc: (p, b) => 'Eine Horde hat sich bei ' + p + ' festgesetzt. Schleicht euch heran und vernichtet sie.' },
    rescue: { obj: 'rescue', text: 'Befreie alle Dorfbewohner', name: (p) => 'Gefangene von ' + p,
      desc: (p) => 'Dorfbewohner aus ' + p + ' werden gefangen gehalten. Stellt einen Helden neben sie, um sie zu befreien.' },
    artifact: { obj: 'artifact', text: 'Stiehl das Artefakt und bring es zum Runenkreis', name: (p) => 'Das Siegel von ' + p,
      desc: (p) => 'In ' + p + ' liegt ein Runensiegel, das die Horde nicht bekommen darf. Holt es und bringt es zum Runenkreis zurück.' },
    escort: { obj: 'escort', text: 'Bring den Wagen sicher ans Ziel', name: (p) => 'Wagenzug nach ' + p,
      desc: (p) => 'Ein Versorgungswagen muss nach ' + p + '. Er fährt jede Runde 3 Felder. Beschützt ihn bis zum Runenkreis.' },
  };
  RW.MISSION_TYPES = TYPES;

  function generate(opts) {
    const seed = opts.seed >>> 0;
    const type = opts.type || 'eliminate';
    const biomeKey = opts.biome || 'wald';
    const biome = RW.BIOMES[biomeKey];
    const threat = Math.max(1, opts.threat || 1);
    const r = RW.seededRandom(seed);
    const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    const W = type === 'escort' ? 16 : 20;
    const H = type === 'escort' ? 26 : 20;
    const g = [];
    for (let z = 0; z < H; z++) g.push(new Array(W).fill('.'));
    const inside = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
    const cx = Math.floor(W / 2);
    const spawnZone = (x, z) => z >= H - 4 && Math.abs(x - cx) <= 3;
    const free = (x, z) => inside(x, z) && g[z][x] === '.' && !spawnZone(x, z);
    const set = (x, z, ch) => { if (inside(x, z)) g[z][x] = ch; };

    // Weg vom Start nach Norden
    const roadCh = biomeKey === 'friedhof' ? 'v' : ',';
    let rx = cx;
    for (let z = H - 1; z >= 0; z--) {
      set(rx, z, roadCh);
      set(rx - 1, z, roadCh);
      if (type !== 'escort' && r() < 0.25) rx = Math.max(3, Math.min(W - 4, rx + (r() < 0.5 ? -1 : 1)));
    }
    const isRoad = (x, z) => inside(x, z) && g[z][x] === roadCh;

    // Rand mit Bäumen
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const edge = Math.min(x, z, W - 1 - x, H - 1 - z);
      if (edge === 0 && !isRoad(x, z) && !spawnZone(x, z) && r() < 0.55) set(x, z, biome.tree);
    }

    const blob = (ch, size, onlyFree) => {
      let x = ri(2, W - 3);
      let z = ri(2, H - 6);
      for (let k = 0; k < size; k++) {
        if (!onlyFree || free(x, z)) if (!isRoad(x, z) && !spawnZone(x, z)) set(x, z, ch);
        x += ri(-1, 1);
        z += ri(-1, 1);
        x = Math.max(1, Math.min(W - 2, x));
        z = Math.max(1, Math.min(H - 5, z));
      }
    };
    const rect = (ch, w, h) => {
      for (let tries = 0; tries < 30; tries++) {
        const x0 = ri(1, W - w - 1);
        const z0 = ri(1, H - h - 5);
        let ok = true;
        for (let z = z0 - 1; z <= z0 + h && ok; z++) for (let x = x0 - 1; x <= x0 + w && ok; x++) if (inside(x, z) && (g[z][x] !== '.' )) ok = false;
        if (!ok) continue;
        for (let z = z0; z < z0 + h; z++) for (let x = x0; x < x0 + w; x++) set(x, z, ch);
        return { x0, z0 };
      }
      return null;
    };
    const line = (ch, len) => {
      const x0 = ri(2, W - 3);
      const z0 = ri(2, H - 6);
      const horiz = r() < 0.5;
      for (let k = 0; k < len; k++) {
        const x = horiz ? x0 + k : x0;
        const z = horiz ? z0 : z0 + k;
        if (free(x, z) && r() < 0.9) set(x, z, ch);
      }
    };
    const scatter = (chars, n) => {
      for (let k = 0; k < n; k++) {
        const x = ri(1, W - 2);
        const z = ri(1, H - 5);
        if (free(x, z)) set(x, z, chars[ri(0, chars.length - 1)]);
      }
    };

    if (biomeKey === 'dorf') {
      for (let k = 0; k < 4; k++) rect('H', ri(2, 3), 2);
      for (let k = 0; k < 4; k++) line('f', ri(3, 4));
      scatter(['h', 'b', 'k'], 14);
      for (let k = 0; k < 3; k++) blob('T', 4, true);
    } else if (biomeKey === 'wald') {
      for (let k = 0; k < 9; k++) blob('T', ri(4, 7), true);
      for (let k = 0; k < 3; k++) blob('^', ri(3, 5), true);
      scatter(['R', 'R', 'k', 'h'], 8);
      if (r() < 0.5) blob('w', 6, true);
    } else if (biomeKey === 'friedhof') {
      for (let row = 2; row < H - 6; row += 3) for (let x = 2; x < W - 2; x += 2) if (free(x, row) && r() < 0.6) set(x, row, 'g');
      for (let k = 0; k < 3; k++) line('#', ri(3, 5));
      for (let k = 0; k < 4; k++) blob('D', 3, true);
      scatter(['g', 'b'], 6);
    } else if (biomeKey === 'ruinen') {
      for (let k = 0; k < 7; k++) {
        line('#', ri(3, 6));
      }
      scatter(['r', 'r', 'O', 'k'], 14);
      for (let k = 0; k < 3; k++) blob('^', ri(3, 5), true);
      for (let k = 0; k < 2; k++) blob('D', 3, true);
    } else if (biomeKey === 'sumpf') {
      for (let k = 0; k < 4; k++) blob('w', ri(5, 9), true);
      for (let z = 1; z < H - 1; z++) for (let x = 1; x < W - 1; x++) {
        if (g[z][x] !== '.') continue;
        const nearW = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => inside(x + dx, z + dz) && g[z + dz][x + dx] === 'w');
        if (nearW && r() < 0.6 && !spawnZone(x, z)) g[z][x] = 'm';
      }
      for (let k = 0; k < 6; k++) blob('D', 3, true);
      scatter(['R', 'r', 'k'], 10);
    }
    // Mehr Deckung in offenen Bereichen
    scatter(['r', 'k', 'b', 'f'], 10);

    // Startfelder
    const spawns = [[cx - 1, H - 2], [cx, H - 2], [cx - 1, H - 1], [cx, H - 1]];
    for (let z = H - 4; z < H; z++) for (let x = cx - 3; x <= cx + 2; x++) if (inside(x, z) && !isRoad(x, z)) set(x, z, '.');
    spawns.forEach(([x, z]) => set(x, z, 'S'));

    // Ausgang
    if (type === 'artifact') [[cx - 3, H - 1], [cx - 3, H - 2], [cx + 2, H - 1], [cx + 2, H - 2]].forEach(([x, z]) => set(x, z, 'x'));
    if (type === 'escort') for (let x = rx - 1; x <= rx; x++) { set(x, 0, 'x'); set(x, 1, 'x'); }

    connect(g, W, H, spawns[0]);

    // Gegnergruppen
    const walk = (x, z) => inside(x, z) && RW.TILE_TYPES[g[z][x]].walk && g[z][x] !== 'x';
    const pods = [];
    const used = new Set();
    const podCount = type === 'escort' ? 2 + (threat >= 3 ? 1 : 0) : 3 + (threat >= 4 ? 1 : 0);
    const podSize = () => Math.min(4, 2 + (r() < 0.18 * threat ? 1 : 0) + (threat >= 5 && r() < 0.3 ? 1 : 0));
    const pool = biome.pool.filter((c) => (c !== 'troll' && c !== 'cultist') || threat >= 2);
    const centers = [];
    for (let tries = 0; tries < 400 && centers.length < podCount; tries++) {
      const x = ri(1, W - 2);
      const z = ri(1, Math.floor(H * (type === 'escort' ? 0.8 : 0.62)));
      if (!walk(x, z)) continue;
      if (Math.hypot(x - cx, z - (H - 2)) < 10) continue;
      if (centers.some((c) => Math.hypot(c[0] - x, c[1] - z) < 5)) continue;
      centers.push([x, z]);
    }
    centers.forEach(([x, z]) => {
      const pod = [];
      const n = podSize();
      for (let tries = 0; tries < 40 && pod.length < n; tries++) {
        const px = x + ri(-2, 2);
        const pz = z + ri(-2, 2);
        const key = pz * W + px;
        if (!walk(px, pz) || used.has(key)) continue;
        used.add(key);
        pod.push({ cls: pool[ri(0, pool.length - 1)], x: px, z: pz });
      }
      if (pod.length) pods.push(pod);
    });

    // Missionsziele
    const npcs = [];
    let artifact = null;
    const farTile = (minDist) => {
      for (let tries = 0; tries < 300; tries++) {
        const x = ri(1, W - 2);
        const z = ri(1, Math.floor(H * 0.55));
        const key = z * W + x;
        if (walk(x, z) && !used.has(key) && Math.hypot(x - cx, z - (H - 2)) >= minDist) { used.add(key); return { x, z }; }
      }
      return null;
    };
    if (type === 'rescue') for (let k = 0; k < 3; k++) { const t = farTile(9); if (t) npcs.push({ cls: 'villager', x: t.x, z: t.z }); }
    if (type === 'artifact') artifact = farTile(12);
    if (type === 'escort') npcs.push({ cls: 'wagon', x: rx, z: H - 3, path: true });

    const place = PLACES[ri(0, PLACES.length - 1)];
    const T = TYPES[type];
    return {
      id: 'gen-' + seed,
      generated: true,
      name: T.name(place),
      place: place + ' · ' + biome.label,
      desc: T.desc(place, biome),
      objective: T.obj,
      objectiveText: T.text,
      theme: Object.assign({}, biome.theme),
      fires: [],
      layout: g.map((row) => row.join('')),
      pods,
      npcs,
      artifact,
      stealth: true,
      threat,
      reinforcements: type === 'escort' ? { every: 2, waves: 3, active: true, spawns: [{ x: 1, z: Math.floor(H / 2) }, { x: W - 2, z: Math.floor(H / 2) }, { x: 1, z: 4 }, { x: W - 2, z: 4 }],
        units: [[pool[0], pool[1]], [pool[2], pool[0]], [pool[1], pool[3] || pool[0]]] } : null,
    };
  }

  // Sorgt dafür, dass jedes begehbare Feld vom Start aus erreichbar ist
  function connect(g, W, H, start) {
    const walk = (x, z) => RW.TILE_TYPES[g[z][x]].walk;
    for (let round = 0; round < 60; round++) {
      const seen = new Uint8Array(W * H);
      const q = [start];
      seen[start[1] * W + start[0]] = 1;
      while (q.length) {
        const [x, z] = q.shift();
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= W || nz >= H || seen[nz * W + nx] || !walk(nx, nz)) return;
          seen[nz * W + nx] = 1;
          q.push([nx, nz]);
        });
      }
      let lost = null;
      for (let z = 0; z < H && !lost; z++) for (let x = 0; x < W && !lost; x++) if (walk(x, z) && !seen[z * W + x]) lost = [x, z];
      if (!lost) return;
      // kürzester Weg durch alles hindurch zum erreichbaren Bereich, Hindernisse darauf entfernen
      const prev = new Int32Array(W * H).fill(-1);
      const vis = new Uint8Array(W * H);
      const q2 = [lost];
      vis[lost[1] * W + lost[0]] = 1;
      let end = -1;
      while (q2.length && end < 0) {
        const [x, z] = q2.shift();
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nz < 0 || nx >= W || nz >= H || vis[nz * W + nx]) continue;
          vis[nz * W + nx] = 1;
          prev[nz * W + nx] = z * W + x;
          if (seen[nz * W + nx]) { end = nz * W + nx; break; }
          q2.push([nx, nz]);
        }
      }
      for (let k = end; k >= 0; k = prev[k]) {
        const x = k % W;
        const z = Math.floor(k / W);
        if (!walk(x, z)) g[z][x] = g[z][x] === 'w' ? 'B' : '.';
      }
    }
  }

  RW.MapGen = { generate };
})();
