// Runenwacht – Grundeinstellungen und Kartendaten
window.RW = window.RW || {};

// Größe eines Feldes in Welteinheiten
RW.TILE = 2;

// Legende:
//  .  Gras        ,  Weg          S  Startfeld (Gras)
//  #  Steinmauer (volle Deckung)  T  Baum (volle Deckung)
//  b  Fass (halbe Deckung)        f  Zaun (halbe Deckung)
//  r  Geröll (halbe Deckung)      w  Wasser (nicht begehbar)
RW.MAP_LAYOUT = [
  'TTT....T.......TTTTT',
  'TT.......,,......TTT',
  'T...###..,,..b....TT',
  '....#....,,.......T.',
  '....#..b.,,...###...',
  '....###..,,...#.....',
  '..f......,,...#..r..',
  '..f..r...,,.........',
  '..f......,,,,,,,,,,,',
  ',,,,,,,,,,,,,,,,,,,,',
  '........b,,.........',
  '..###...,,...ffff...',
  '..#.....,,..........',
  '..#..b..,,...#####..',
  '........,,.......#..',
  '.r......,,...b...#..',
  '...ww...,,.........T',
  '..www...,,....r...TT',
  'SS.ww...,,.......TTT',
  'SS......,,......TTTT',
];

// cover: 0 = keine, 1 = halbe, 2 = volle Deckung
RW.TILE_TYPES = {
  '.': { name: 'Gras', walk: true, cover: 0 },
  'S': { name: 'Gras', walk: true, cover: 0 },
  ',': { name: 'Weg', walk: true, cover: 0 },
  '#': { name: 'Steinmauer', walk: false, cover: 2 },
  'T': { name: 'Baum', walk: false, cover: 2 },
  'b': { name: 'Fass', walk: false, cover: 1 },
  'f': { name: 'Zaun', walk: false, cover: 1 },
  'r': { name: 'Geröll', walk: false, cover: 1 },
  'w': { name: 'Wasser', walk: false, cover: 0 },
};

// Klassen der Runenwacht. mobility = Felder pro Aktionspunkt
// attack: aim = Grundtrefferchance, range = Reichweite in Feldern, dmg = Schaden [min, max]
RW.CLASSES = {
  knight: { label: 'Ritter', color: 0x8fa8c8, mobility: 5, hp: 7,
    attack: { name: 'Schwerthieb', melee: true, range: 1.5, aim: 90, crit: 15, dmg: [3, 5] } },
  archer: { label: 'Bogenschützin', color: 0x5f9e4f, mobility: 6, hp: 5,
    attack: { name: 'Pfeilschuss', range: 13, aim: 75, crit: 20, dmg: [2, 4], projectile: 'arrow' } },
  mage: { label: 'Magier', color: 0x8a5cc7, mobility: 5, hp: 4,
    attack: { name: 'Arkaner Blitz', range: 9, aim: 70, crit: 10, dmg: [2, 4], projectile: 'bolt' } },
  priest: { label: 'Priesterin', color: 0xe8d9a8, mobility: 5, hp: 5,
    attack: { name: 'Heiliges Licht', range: 8, aim: 65, crit: 10, dmg: [1, 3], projectile: 'light' } },
};

// Gegnertypen (handeln ab Schritt 3)
RW.ENEMY_TYPES = {
  skeleton: { label: 'Skelett', color: 0xd9d4c3, mobility: 5, hp: 3 },
  orc:      { label: 'Ork-Krieger', color: 0x5d8a3a, mobility: 5, hp: 6 },
  goblin:   { label: 'Goblin-Schütze', color: 0x8a9a3a, mobility: 6, hp: 3 },
};

// Gegner der ersten Mission: x/z = Feld auf der Karte
RW.ENEMIES = [
  { name: 'Skelett', cls: 'skeleton', x: 5, z: 3 },
  { name: 'Skelett', cls: 'skeleton', x: 8, z: 4 },
  { name: 'Ork-Krieger', cls: 'orc', x: 12, z: 3 },
  { name: 'Ork-Krieger', cls: 'orc', x: 6, z: 7 },
  { name: 'Goblin-Schütze', cls: 'goblin', x: 15, z: 5 },
  { name: 'Goblin-Schütze', cls: 'goblin', x: 17, z: 5 },
];

RW.HEROES = [
  { name: 'Aldric', cls: 'knight' },
  { name: 'Sera',   cls: 'archer' },
  { name: 'Morwen', cls: 'mage' },
  { name: 'Elia',   cls: 'priest' },
];

// Kleiner fester Zufallsgenerator, damit die Karte immer gleich aussieht
RW.seededRandom = function (seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
