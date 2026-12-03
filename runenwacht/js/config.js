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
RW.CLASSES = {
  knight: { label: 'Ritter',        color: 0x8fa8c8, mobility: 5, hp: 7 },
  archer: { label: 'Bogenschützin', color: 0x5f9e4f, mobility: 6, hp: 5 },
  mage:   { label: 'Magier',        color: 0x8a5cc7, mobility: 5, hp: 4 },
  priest: { label: 'Priesterin',    color: 0xe8d9a8, mobility: 5, hp: 5 },
};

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
