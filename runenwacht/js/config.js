// Runenwacht – Grundeinstellungen, Klassen, Gegner, Fähigkeiten
window.RW = window.RW || {};

// Größe eines Feldes in Welteinheiten
RW.TILE = 2;
RW.SIGHT = 12;          // Sichtweite in Feldern
RW.OVERWATCH_PENALTY = 15;

// Feldtypen. cover: 0 keine, 1 halbe, 2 volle Deckung. destroy: Feuerball zerstört es
RW.TILE_TYPES = {
  '.': { name: 'Gras', walk: true, cover: 0 },
  'S': { name: 'Gras', walk: true, cover: 0 },
  ',': { name: 'Weg', walk: true, cover: 0 },
  'v': { name: 'Kiesweg', walk: true, cover: 0 },
  'x': { name: 'Ausgang', walk: true, cover: 0 },
  'B': { name: 'Brücke', walk: true, cover: 0 },
  '#': { name: 'Steinmauer', walk: false, cover: 2 },
  'H': { name: 'Haus', walk: false, cover: 2 },
  'c': { name: 'Gruft', walk: false, cover: 2 },
  'T': { name: 'Baum', walk: false, cover: 2 },
  'D': { name: 'Toter Baum', walk: false, cover: 2 },
  'R': { name: 'Felsen', walk: false, cover: 2 },
  'b': { name: 'Fass', walk: false, cover: 1, destroy: true },
  'k': { name: 'Kisten', walk: false, cover: 1, destroy: true },
  'h': { name: 'Heuballen', walk: false, cover: 1, destroy: true },
  'f': { name: 'Zaun', walk: false, cover: 1, destroy: true },
  'g': { name: 'Grabstein', walk: false, cover: 1, destroy: true },
  'r': { name: 'Geröll', walk: false, cover: 1 },
  'F': { name: 'Feuerschale', walk: false, cover: 1 },
  'P': { name: 'Palisade', walk: false, cover: 2 },
  'Z': { name: 'Zelt', walk: false, cover: 2 },
  'w': { name: 'Wasser', walk: false, cover: 0 },
};

// Fähigkeiten. end: beendet den Zug, cost: Aktionspunkte, cd: Abklingzeit in Runden
RW.ABILITIES = {
  attack:     { key: '1', end: true },
  overwatch:  { key: '2', name: 'Wache', icon: 'eye', end: true,
    desc: 'Schießt im feindlichen Zug auf den ersten Gegner, der sich in Sicht bewegt (−15 Zielen).' },
  shieldwall: { key: '2', name: 'Schildwall', icon: 'shield', end: true,
    desc: 'Bis zum nächsten Zug: Gegner haben −30 Zielen gegen den Ritter.' },
  fireball:   { key: '3', name: 'Feuerball', icon: 'fire', end: true, cd: 3, range: 8, radius: 1.5, dmg: [2, 3],
    desc: 'Trifft immer alle Einheiten im 3×3-Bereich (2–3 Schaden) und zerstört halbe Deckung. Vorsicht: trifft auch Verbündete.' },
  heal:       { key: '3', name: 'Heilen', icon: 'heal', cost: 1, cd: 2, range: 1.5, amount: 3,
    desc: 'Heilt einen Verbündeten neben der Priesterin (oder sie selbst) um 3 LP. Kostet nur 1 Aktion.' },
  hunker:     { key: '4', name: 'Abducken', icon: 'hunker', end: true,
    desc: 'Deckung zählt doppelt bis zum nächsten Zug.' },
  // Ab Rang Veteran
  charge:     { name: 'Ansturm', icon: 'charge', end: true, cd: 3, range: 6, bonus: 10, promo: true,
    desc: 'Stürmt bis zu 6 Felder weit zu einem sichtbaren Gegner und schlägt sofort zu (+10 Zielen).' },
  aimed:      { name: 'Gezielter Schuss', icon: 'target', end: true, cd: 2, bonus: 25, dmgBonus: 1, promo: true,
    desc: 'Ein sorgfältig gezielter Pfeil: +25 Zielen und +1 Schaden.' },
  chain:      { name: 'Kettenblitz', icon: 'chain', end: true, cd: 3, range: 9, jump: 3.5, dmg: [2, 3], jumpDmg: [1, 2], promo: true,
    desc: 'Ein Blitz trifft sicher (2–3 Schaden) und springt auf bis zu 2 weitere Gegner in der Nähe (1–2 Schaden).' },
  ward:       { name: 'Lichtschild', icon: 'ward', cost: 1, cd: 2, range: 6, amount: 3, promo: true,
    desc: 'Ein Verbündeter in bis zu 6 Feldern erhält einen Schild, der 3 Schaden abfängt (bis zum nächsten Zug). Kostet 1 Aktion.' },
};

// Ränge: Erfahrung (XP) kommt von besiegten Feinden und gewonnenen Missionen
RW.RANKS = [
  { name: 'Rekrut', xp: 0, hp: 0, aim: 0, crit: 0 },
  { name: 'Veteran', xp: 3, hp: 1, aim: 5, crit: 0 },
  { name: 'Meister', xp: 7, hp: 2, aim: 10, crit: 10 },
];
RW.rankFor = (xp) => RW.RANKS.reduce((r, k, i) => (xp >= k.xp ? i : r), 0);

// Klassen der Runenwacht. mobility = Felder pro Aktionspunkt
RW.CLASSES = {
  knight: { label: 'Ritter', color: 0x6f8fc0, mobility: 5, hp: 9, icon: 'sword',
    abilities: ['attack', 'shieldwall', 'hunker'], promo: 'charge',
    attack: { name: 'Schwerthieb', icon: 'sword', melee: true, range: 1.5, aim: 90, crit: 15, dmg: [3, 5], sound: 'sword',
      desc: 'Nahkampf gegen einen Gegner direkt daneben. Deckung zählt nur halb.' } },
  archer: { label: 'Bogenschützin', color: 0x5f9e4f, mobility: 6, hp: 6, icon: 'bow',
    abilities: ['attack', 'overwatch', 'hunker'], promo: 'aimed',
    attack: { name: 'Pfeilschuss', icon: 'bow', range: 13, aim: 75, crit: 20, dmg: [2, 4], projectile: 'arrow', sound: 'arrow',
      desc: 'Fernkampf mit großer Reichweite.' } },
  mage: { label: 'Magier', color: 0x8a5cc7, mobility: 5, hp: 5, icon: 'staff',
    abilities: ['attack', 'fireball', 'overwatch', 'hunker'], promo: 'chain',
    attack: { name: 'Arkaner Blitz', icon: 'bolt', range: 9, aim: 70, crit: 10, dmg: [2, 4], projectile: 'bolt', sound: 'bolt',
      desc: 'Magisches Geschoss auf mittlere Entfernung.' } },
  priest: { label: 'Priesterin', color: 0xe0cf9a, mobility: 5, hp: 6, icon: 'sun',
    abilities: ['attack', 'heal', 'overwatch', 'hunker'], promo: 'ward',
    attack: { name: 'Heiliges Licht', icon: 'sun', range: 8, aim: 65, crit: 10, dmg: [1, 3], projectile: 'light', sound: 'light',
      desc: 'Strahl aus heiligem Licht.' } },
};

RW.HEROES = [
  { name: 'Aldric', cls: 'knight' },
  { name: 'Sera', cls: 'archer' },
  { name: 'Morwen', cls: 'mage' },
  { name: 'Elia', cls: 'priest' },
];

// Gegnertypen
RW.ENEMY_TYPES = {
  skeleton: { label: 'Skelett', color: 0xd9d4c3, mobility: 5, hp: 3, undead: true,
    attack: { name: 'Rostklinge', melee: true, range: 1.5, aim: 65, crit: 10, dmg: [1, 3], sound: 'sword' } },
  orc: { label: 'Ork-Krieger', color: 0x5d8a3a, mobility: 5, hp: 6,
    attack: { name: 'Axthieb', melee: true, range: 1.5, aim: 70, crit: 10, dmg: [2, 4], sound: 'sword' } },
  goblin: { label: 'Goblin-Schütze', color: 0x8a9a3a, mobility: 6, hp: 3,
    attack: { name: 'Kurzbogen', range: 10, aim: 55, crit: 10, dmg: [1, 3], projectile: 'arrow', sound: 'arrow' } },
  warg: { label: 'Warg', color: 0x4a4440, mobility: 7, hp: 4,
    attack: { name: 'Biss', melee: true, range: 1.5, aim: 70, crit: 15, dmg: [2, 3], sound: 'bite' } },
  warchief: { label: 'Ork-Häuptling', color: 0x4a7a2a, mobility: 5, hp: 12, boss: true,
    attack: { name: 'Kriegsaxt', melee: true, range: 1.5, aim: 75, crit: 15, dmg: [3, 5], sound: 'sword' } },
  necromancer: { label: 'Nekromant', color: 0x3a2a4a, mobility: 4, hp: 10, boss: true, undead: true,
    attack: { name: 'Seelenblitz', range: 9, aim: 65, crit: 10, dmg: [2, 4], projectile: 'dark', sound: 'bolt' } },
};

RW.DIFFICULTY = {
  normal: { label: 'Normal', aim: -5, hp: 0 },
  hard:   { label: 'Schwer', aim: 5, hp: 1 },
};

// Kleiner fester Zufallsgenerator, damit Karten immer gleich aussehen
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

RW.wait = (ms) => new Promise((r) => setTimeout(r, ms));
