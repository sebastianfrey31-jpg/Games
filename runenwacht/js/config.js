// Runenwacht – Grundeinstellungen, Klassen, Fähigkeiten, Gegner, Ausrüstung, Statuseffekte
window.RW = window.RW || {};

RW.TILE = 2;
RW.SIGHT = 12;            // Sichtweite der Helden in Feldern
RW.DETECT = 4;            // Entdeckungsweite unaufmerksamer Gegner (Tarnung)
RW.OVERWATCH_PENALTY = 15;
RW.HILL_HEIGHT = 0.7;     // Höhe einer Anhöhe in Welteinheiten

// Feldtypen. cover: 0 keine, 1 halbe, 2 volle Deckung. destroy: Explosionen zerstören es. wall: Mauer, wird zu Geröll
RW.TILE_TYPES = {
  '.': { name: 'Gras', walk: true, cover: 0 },
  'S': { name: 'Gras', walk: true, cover: 0 },
  ',': { name: 'Weg', walk: true, cover: 0 },
  'v': { name: 'Kiesweg', walk: true, cover: 0 },
  'x': { name: 'Runenkreis', walk: true, cover: 0 },
  'B': { name: 'Brücke', walk: true, cover: 0 },
  '^': { name: 'Anhöhe', walk: true, cover: 0, height: 1 },
  'm': { name: 'Sumpf', walk: true, cover: 0, slow: true },
  '#': { name: 'Steinmauer', walk: false, cover: 2, wall: true },
  'H': { name: 'Haus', walk: false, cover: 2 },
  'c': { name: 'Gruft', walk: false, cover: 2 },
  'T': { name: 'Baum', walk: false, cover: 2 },
  'D': { name: 'Toter Baum', walk: false, cover: 2 },
  'R': { name: 'Felsen', walk: false, cover: 2 },
  'P': { name: 'Palisade', walk: false, cover: 2, wall: true },
  'Z': { name: 'Zelt', walk: false, cover: 2 },
  'O': { name: 'Obelisk', walk: false, cover: 2 },
  'b': { name: 'Fass', walk: false, cover: 1, destroy: true },
  'k': { name: 'Kisten', walk: false, cover: 1, destroy: true },
  'h': { name: 'Heuballen', walk: false, cover: 1, destroy: true },
  'f': { name: 'Zaun', walk: false, cover: 1, destroy: true },
  'g': { name: 'Grabstein', walk: false, cover: 1, destroy: true },
  'r': { name: 'Geröll', walk: false, cover: 1 },
  'F': { name: 'Feuerschale', walk: false, cover: 1 },
  'w': { name: 'Wasser', walk: false, cover: 0 },
  'l': { name: 'Lava', walk: false, cover: 0 },
};

// ---------- Statuseffekte ----------
RW.STATUS = {
  burn:   { name: 'Brennt', icon: 'fire', dot: 2, desc: '2 Schaden pro Runde' },
  poison: { name: 'Vergiftet', icon: 'drop', dot: 1, aim: -10, desc: '1 Schaden pro Runde, −10 Zielen' },
  stun:   { name: 'Betäubt', icon: 'stun', desc: 'Verliert den nächsten Zug' },
  fear:   { name: 'Angst', icon: 'fear', aim: -20, desc: '−20 Zielen' },
  root:   { name: 'Gefesselt', icon: 'root', desc: 'Kann sich nicht bewegen' },
  bless:  { name: 'Gesegnet', icon: 'sun', aim: 20, desc: '+20 Zielen' },
  regen:  { name: 'Regeneration', icon: 'heal', heal: 2, desc: 'Heilt 2 LP pro Runde' },
  taunt:  { name: 'Verspottet', icon: 'taunt', desc: 'Muss den Ritter angreifen' },
};

// ---------- Fähigkeiten ----------
// kind: attack (Einzelangriff), charge (hinlaufen/springen + Angriff), chain, smite (sicherer Einzeltreffer),
//       ally (Verbündeten unterstützen), tile (Zielfeld/Bereich), self (sofort), passive
// cost: Aktionspunkte (fehlt = beendet den Zug), cd: Abklingzeit in Runden
RW.ABILITIES = {
  attack:     { kind: 'attack' },
  overwatch:  { kind: 'self', effect: 'overwatch', name: 'Wache', icon: 'eye',
    desc: 'Schießt im feindlichen Zug auf den ersten Gegner, der sich in Sicht bewegt (−15 Zielen, kein Krit).' },
  shieldwall: { kind: 'self', effect: 'shieldwall', name: 'Schildwall', icon: 'shield',
    desc: 'Bis zum nächsten Zug: Gegner haben −30 Zielen gegen den Ritter.' },
  hunker:     { kind: 'self', effect: 'hunker', name: 'Abducken', icon: 'hunker',
    desc: 'Deckung zählt doppelt bis zum nächsten Zug.' },
  fireball:   { kind: 'tile', name: 'Feuerball', icon: 'fire', cd: 3, range: 8, radius: 1.5, dmg: [2, 3], alwaysHit: true, friendly: true,
    destroy: true, walls: true, fire: 2, projectile: 'fireball', sound: 'fireballCast',
    desc: 'Trifft alle Einheiten im 3×3-Bereich (2–3), zerstört Deckung und Mauern und setzt den Boden in Brand. Trifft auch Verbündete.' },
  heal:       { kind: 'ally', name: 'Heilen', icon: 'heal', cost: 1, cd: 2, range: 1.5, heal: 3, needHurt: true, self: true,
    desc: 'Heilt einen Verbündeten neben der Priesterin (oder sie selbst) um 3 LP und beendet Gift und Brand.' },

  // Ritter
  charge:     { kind: 'charge', name: 'Ansturm', icon: 'charge', cd: 3, range: 6, bonus: 10,
    desc: 'Stürmt bis zu 6 Felder weit zu einem sichtbaren Gegner und schlägt sofort zu (+10 Zielen).' },
  taunt:      { kind: 'self', effect: 'taunt', name: 'Spott', icon: 'taunt', cd: 3, radius: 6,
    desc: 'Alle Gegner in 6 Feldern, die den Ritter sehen, müssen ihn in ihrem nächsten Zug angreifen.' },
  ironSkin:   { kind: 'passive', name: 'Eiserne Haut', icon: 'shield', hp: 2, reduce: 1,
    desc: 'Passiv: +2 LP und jeder Treffer macht 1 Schaden weniger.' },
  whirl:      { kind: 'self', effect: 'whirl', name: 'Klingenwirbel', icon: 'whirl', cd: 3,
    desc: 'Greift alle Gegner direkt neben dem Ritter gleichzeitig an.' },
  // Bogenschützin
  aimed:      { kind: 'attack', name: 'Gezielter Schuss', icon: 'target', cd: 2, bonus: 25, dmgBonus: 1,
    desc: 'Ein sorgfältig gezielter Pfeil: +25 Zielen und +1 Schaden.' },
  quickshot:  { kind: 'attack', name: 'Schnellschuss', icon: 'quick', cost: 1, cd: 2, bonus: -5,
    desc: 'Ein schneller Schuss, der nur 1 Aktion kostet (−5 Zielen).' },
  sniper:     { kind: 'passive', name: 'Scharfschützin', icon: 'target', aim: 10, crit: 15,
    desc: 'Passiv: +10 Zielen und +15 % Krit.' },
  volley:     { kind: 'tile', name: 'Pfeilhagel', icon: 'volley', cd: 3, range: 12, radius: 1.5, dmg: [1, 2], alwaysHit: true, projectile: 'arrow', sound: 'arrow',
    desc: 'Ein Pfeilregen trifft alle Gegner im 3×3-Bereich (1–2 Schaden).' },
  // Magier
  chain:      { kind: 'chain', name: 'Kettenblitz', icon: 'chain', cd: 3, range: 9, jump: 3.5, dmg: [2, 3], jumpDmg: [1, 2],
    desc: 'Ein Blitz trifft sicher (2–3) und springt auf bis zu 2 weitere Gegner in der Nähe (1–2).' },
  frostnova:  { kind: 'self', effect: 'nova', name: 'Frostnova', icon: 'frost', cd: 3, radius: 1.5, dmg: [1, 1], status: { stun: 1 },
    desc: 'Alle Gegner direkt neben dem Magier erleiden 1 Schaden und sind 1 Runde betäubt.' },
  arcane:     { kind: 'passive', name: 'Arkane Macht', icon: 'staff', dmg: 1,
    desc: 'Passiv: +1 Schaden für alle Angriffe und Zauber.' },
  teleport:   { kind: 'tile', name: 'Teleport', icon: 'teleport', cost: 1, cd: 3, range: 8, move: true,
    desc: 'Springt auf ein sichtbares freies Feld in bis zu 8 Feldern. Kostet 1 Aktion.' },
  // Priesterin
  ward:       { kind: 'ally', name: 'Lichtschild', icon: 'ward', cost: 1, cd: 2, range: 6, shield: 3, self: true,
    desc: 'Ein Verbündeter in 6 Feldern erhält einen Schild, der 3 Schaden abfängt. Kostet 1 Aktion.' },
  bless:      { kind: 'ally', name: 'Segen', icon: 'sun', cost: 1, cd: 2, range: 6, status: { bless: 1 },
    desc: 'Ein Verbündeter erhält +20 Zielen bis zum Ende der Runde. Kostet 1 Aktion.' },
  massheal:   { kind: 'self', effect: 'massheal', name: 'Massenheilung', icon: 'heal', cost: 1, cd: 3, radius: 4, heal: 2,
    desc: 'Alle Verbündeten in 4 Feldern heilen 2 LP. Kostet 1 Aktion.' },
  wrath:      { kind: 'self', effect: 'wrath', name: 'Heiliger Zorn', icon: 'sun', cd: 3, radius: 2.5, dmg: [2, 2], undead: 2,
    desc: 'Alle Gegner in 2 Feldern erleiden 2 Schaden, Untote doppelt so viel.' },
  // Assassine
  shadow:     { kind: 'self', effect: 'hide', name: 'Schatten', icon: 'hidden', cost: 1, cd: 3,
    desc: 'Die Assassine verschwindet: Gegner sehen sie nicht, bis sie angreift. Kostet 1 Aktion.' },
  poisonblade:{ kind: 'attack', name: 'Giftklinge', icon: 'drop', cd: 2, status: { poison: 3 },
    desc: 'Ein Stich, der das Ziel für 3 Runden vergiftet.' },
  ambusher:   { kind: 'passive', name: 'Hinterhältig', icon: 'dagger', flankDmg: 2,
    desc: 'Passiv: +2 Schaden gegen flankierte Gegner.' },
  deathblow:  { kind: 'attack', name: 'Todesstoß', icon: 'skull', cd: 3, bonus: 20, execute: 4,
    desc: '+20 Zielen. Ein Treffer tötet Gegner mit 4 LP oder weniger sofort.' },
  shadowstep: { kind: 'charge', name: 'Schattenschritt', icon: 'teleport', cd: 3, range: 8, bonus: 15, teleport: true,
    desc: 'Springt hinter einen Gegner in bis zu 8 Feldern und sticht sofort zu (+15 Zielen).' },
  // Kanonier
  grenade:    { kind: 'tile', name: 'Sprengladung', icon: 'bomb', cd: 3, range: 7, radius: 1.5, dmg: [2, 3], alwaysHit: true, friendly: true,
    destroy: true, walls: true, projectile: 'bomb', sound: 'click',
    desc: 'Explodiert im 3×3-Bereich (2–3) und zerstört Deckung und Mauern. Trifft auch Verbündete.' },
  bulwark:    { kind: 'tile', name: 'Bollwerk', icon: 'crate', cost: 1, cd: 2, range: 1.5, cover: true,
    desc: 'Stellt Kisten als halbe Deckung auf ein freies Nachbarfeld. Kostet 1 Aktion.' },
  heavyLoad:  { kind: 'passive', name: 'Schwere Ladung', icon: 'cannon', dmg: 1,
    desc: 'Passiv: +1 Schaden.' },
  mortar:     { kind: 'tile', name: 'Mörser', icon: 'bomb', cd: 4, range: 14, radius: 1.5, dmg: [3, 4], alwaysHit: true, friendly: true,
    destroy: true, walls: true, projectile: 'bomb', noLos: true, arc: 6, sound: 'click',
    desc: 'Beschießt ein sichtbares Feld in bis zu 14 Feldern, auch über Hindernisse (3×3, 3–4 Schaden).' },
  steady:     { kind: 'passive', name: 'Ruhige Hand', icon: 'target', aim: 10, dmg: 1,
    desc: 'Passiv: +10 Zielen und +1 Schaden.' },
  // Druidin
  summon:     { kind: 'tile', name: 'Wolf rufen', icon: 'paw', cost: 1, cd: 5, range: 1.5, summon: 'wolf',
    desc: 'Ruft einen Wolf auf ein freies Nachbarfeld, der für dich kämpft. Kostet 1 Aktion.' },
  regen:      { kind: 'ally', name: 'Regeneration', icon: 'leaf', cost: 1, cd: 3, range: 6, status: { regen: 3 }, self: true,
    desc: 'Ein Verbündeter heilt 3 Runden lang je 2 LP. Kostet 1 Aktion.' },
  roots:      { kind: 'tile', name: 'Wurzelgriff', icon: 'root', cd: 3, range: 8, radius: 1.5, dmg: [1, 1], alwaysHit: true, status: { root: 2 }, projectile: 'thorn',
    desc: 'Wurzeln fesseln alle Gegner im 3×3-Bereich 2 Runden lang (1 Schaden).' },
  packLeader: { kind: 'passive', name: 'Rudelführerin', icon: 'paw', wolfBuff: true,
    desc: 'Passiv: Gerufene Wölfe haben +3 LP und +10 Zielen.' },
  storm:      { kind: 'smite', name: 'Sturmruf', icon: 'bolt', cd: 3, range: 10, dmg: [3, 5],
    desc: 'Ein Blitz aus dem Himmel trifft einen sichtbaren Gegner sicher (3–5 Schaden).' },
  barkskin:   { kind: 'passive', name: 'Borkenhaut', icon: 'leaf', hp: 2, reduce: 1,
    desc: 'Passiv: +2 LP und jeder Treffer macht 1 Schaden weniger.' },

  // Verbrauchsgegenstände (aus dem Lager)
  potion:     { kind: 'ally', item: true, name: 'Heiltrank', icon: 'potion', cost: 1, range: 1.5, heal: 4, needHurt: true, self: true, price: 40,
    desc: 'Heilt einen Verbündeten neben dir (oder dich) um 4 LP. Kostet 1 Aktion. Wird verbraucht.' },
  firebomb:   { kind: 'tile', item: true, name: 'Feuerbombe', icon: 'fire', range: 6, radius: 1.5, dmg: [2, 2], alwaysHit: true, friendly: true,
    fire: 2, status: { burn: 2 }, projectile: 'bomb', price: 60,
    desc: 'Setzt einen 3×3-Bereich in Brand (2 Schaden, Brennen). Wird verbraucht.' },
  smokebomb:  { kind: 'tile', item: true, name: 'Rauchbombe', icon: 'smoke', cost: 1, range: 6, radius: 1.5, smoke: 2, projectile: 'bomb', price: 40,
    desc: 'Dichter Rauch im 3×3-Bereich: −20 Zielen gegen alle darin, 2 Runden. Kostet 1 Aktion. Wird verbraucht.' },
};

// ---------- Ränge ----------
RW.RANKS = [
  { name: 'Rekrut', xp: 0, hp: 0, aim: 0, crit: 0 },
  { name: 'Veteran', xp: 3, hp: 1, aim: 5, crit: 0 },
  { name: 'Meister', xp: 7, hp: 2, aim: 10, crit: 10 },
];
RW.rankFor = (xp) => RW.RANKS.reduce((r, k, i) => (xp >= k.xp ? i : r), 0);

// ---------- Klassen ----------
// perks: je Rang (Veteran, Meister) zwei Fähigkeiten zur Wahl
RW.CLASSES = {
  knight: { label: 'Ritter', color: 0x6f8fc0, mobility: 5, hp: 9, icon: 'sword',
    abilities: ['attack', 'shieldwall', 'hunker'], perks: [['charge', 'taunt'], ['ironSkin', 'whirl']],
    attack: { name: 'Schwerthieb', icon: 'sword', melee: true, range: 1.5, aim: 90, crit: 15, dmg: [3, 5], sound: 'sword',
      desc: 'Nahkampf gegen einen Gegner direkt daneben. Deckung zählt nur halb.' } },
  archer: { label: 'Bogenschützin', color: 0x5f9e4f, mobility: 6, hp: 6, icon: 'bow',
    abilities: ['attack', 'overwatch', 'hunker'], perks: [['aimed', 'quickshot'], ['sniper', 'volley']],
    attack: { name: 'Pfeilschuss', icon: 'bow', range: 13, aim: 75, crit: 20, dmg: [2, 4], projectile: 'arrow', sound: 'arrow',
      desc: 'Fernkampf mit großer Reichweite.' } },
  mage: { label: 'Magier', color: 0x8a5cc7, mobility: 5, hp: 5, icon: 'staff',
    abilities: ['attack', 'fireball', 'overwatch', 'hunker'], perks: [['chain', 'frostnova'], ['arcane', 'teleport']],
    attack: { name: 'Arkaner Blitz', icon: 'bolt', range: 9, aim: 70, crit: 10, dmg: [2, 4], projectile: 'bolt', sound: 'bolt',
      desc: 'Magisches Geschoss auf mittlere Entfernung.' } },
  priest: { label: 'Priesterin', color: 0xe0cf9a, mobility: 5, hp: 6, icon: 'sun',
    abilities: ['attack', 'heal', 'overwatch', 'hunker'], perks: [['ward', 'bless'], ['massheal', 'wrath']],
    attack: { name: 'Heiliges Licht', icon: 'sun', range: 8, aim: 65, crit: 10, dmg: [1, 3], projectile: 'light', sound: 'light',
      desc: 'Strahl aus heiligem Licht.' } },
  assassin: { label: 'Assassine', color: 0x9a3040, mobility: 7, hp: 5, icon: 'dagger',
    abilities: ['attack', 'shadow', 'hunker'], perks: [['poisonblade', 'ambusher'], ['deathblow', 'shadowstep']],
    attack: { name: 'Dolchstoß', icon: 'dagger', melee: true, range: 1.5, aim: 85, crit: 25, dmg: [2, 4], sound: 'sword',
      desc: 'Schneller Nahkampfangriff mit hoher Krit-Chance.' } },
  gunner: { label: 'Kanonier', color: 0xb07a3a, mobility: 4, hp: 8, icon: 'cannon',
    abilities: ['attack', 'grenade', 'overwatch', 'hunker'], perks: [['bulwark', 'heavyLoad'], ['mortar', 'steady']],
    attack: { name: 'Handkanone', icon: 'cannon', range: 8, aim: 65, crit: 10, dmg: [3, 5], projectile: 'shot', sound: 'cannon',
      desc: 'Ein schwerer Schuss aus der Zwergenkanone.' } },
  druid: { label: 'Druidin', color: 0x4a9a5a, mobility: 5, hp: 6, icon: 'leaf',
    abilities: ['attack', 'summon', 'regen', 'hunker'], perks: [['roots', 'packLeader'], ['storm', 'barkskin']],
    attack: { name: 'Dornenranke', icon: 'leaf', range: 8, aim: 70, crit: 10, dmg: [1, 3], projectile: 'thorn', sound: 'light', status: { root: 1 },
      desc: 'Dornen treffen das Ziel und fesseln es 1 Runde.' } },
  wolf: { label: 'Wolf', color: 0x8a8478, mobility: 7, hp: 5, icon: 'paw', summon: true,
    abilities: ['attack', 'hunker'],
    attack: { name: 'Biss', icon: 'paw', melee: true, range: 1.5, aim: 75, crit: 15, dmg: [2, 3], sound: 'bite',
      desc: 'Beißt einen Gegner direkt daneben.' } },
};

RW.HEROES = [
  { name: 'Aldric', cls: 'knight' },
  { name: 'Sera', cls: 'archer' },
  { name: 'Morwen', cls: 'mage' },
  { name: 'Elia', cls: 'priest' },
];

RW.RECRUIT_NAMES = ['Brann', 'Ylva', 'Torvald', 'Mira', 'Kael', 'Runa', 'Odo', 'Senna', 'Hagen', 'Liv', 'Bjarn', 'Inga',
  'Falk', 'Nessa', 'Ulrich', 'Edda', 'Gunnar', 'Thea', 'Rolf', 'Svea', 'Wendel', 'Asta', 'Lorin', 'Maren'];

// ---------- Ausrüstung ----------
RW.WEAPONS = [
  { name: 'Gewöhnlich', aim: 0, dmg: 0, price: 0 },
  { name: 'Meisterhaft', aim: 5, dmg: 1, price: 120 },
  { name: 'Runengeschmiedet', aim: 10, dmg: 2, price: 280 },
];
RW.ARMORS = {
  none:    { name: 'Reisekleidung', hp: 0, def: 0, mob: 0, reduce: 0, price: 0, desc: 'Keine Rüstung.' },
  leather: { name: 'Lederwams', hp: 1, def: 5, mob: 0, reduce: 0, price: 60, desc: '+1 LP, −5 Zielen für Gegner.' },
  chain:   { name: 'Kettenhemd', hp: 3, def: 0, mob: 0, reduce: 0, price: 140, desc: '+3 LP.' },
  plate:   { name: 'Plattenpanzer', hp: 5, def: 0, mob: -1, reduce: 1, price: 260, desc: '+5 LP, −1 Schaden pro Treffer, −1 Bewegung.' },
  shadow:  { name: 'Schattenmantel', hp: 0, def: 15, mob: 1, reduce: 0, price: 200, desc: '−15 Zielen für Gegner, +1 Bewegung.' },
};
RW.ITEMS = ['potion', 'firebomb', 'smokebomb'];
RW.PRICES = { recruit: 80, healPerMission: 30 };

// Werte eines Helden aus Klasse, Rang, Ausrüstung und gewählten Fähigkeiten
RW.heroStats = function (rec) {
  const cls = RW.CLASSES[rec.cls];
  const rk = RW.RANKS[rec.rank || 0];
  const w = RW.WEAPONS[rec.weapon || 0];
  const a = RW.ARMORS[rec.armor || 'none'];
  const st = {
    maxHp: cls.hp + rk.hp + a.hp, aimBonus: rk.aim + w.aim, critBonus: rk.crit, dmgBonus: w.dmg,
    defense: a.def, mobility: cls.mobility + a.mob, dmgReduce: a.reduce, flankDmg: 0, wolfBuff: false,
    abilities: cls.abilities.slice(), items: (rec.items || []).slice(),
  };
  const active = [];
  (rec.perks || []).forEach((k) => {
    if (!k) return;
    const p = RW.ABILITIES[k];
    if (p.kind === 'passive') {
      st.maxHp += p.hp || 0;
      st.aimBonus += p.aim || 0;
      st.critBonus += p.crit || 0;
      st.dmgBonus += p.dmg || 0;
      st.dmgReduce += p.reduce || 0;
      st.flankDmg += p.flankDmg || 0;
      if (p.wolfBuff) st.wolfBuff = true;
    } else active.push(k);
  });
  st.abilities.splice(1, 0, ...active);
  return st;
};

// ---------- Gegner ----------
RW.ENEMY_TYPES = {
  skeleton: { label: 'Skelett', color: 0xd9d4c3, mobility: 5, hp: 3, undead: true,
    attack: { name: 'Rostklinge', melee: true, range: 1.5, aim: 65, crit: 10, dmg: [1, 3], sound: 'sword' } },
  orc: { label: 'Ork-Krieger', color: 0x5d8a3a, mobility: 5, hp: 6,
    attack: { name: 'Axthieb', melee: true, range: 1.5, aim: 70, crit: 10, dmg: [2, 4], sound: 'sword' } },
  goblin: { label: 'Goblin-Schütze', color: 0x8a9a3a, mobility: 6, hp: 3,
    attack: { name: 'Kurzbogen', range: 10, aim: 55, crit: 10, dmg: [1, 3], projectile: 'arrow', sound: 'arrow' } },
  warg: { label: 'Warg', color: 0x4a4440, mobility: 7, hp: 4,
    attack: { name: 'Biss', melee: true, range: 1.5, aim: 70, crit: 15, dmg: [2, 3], sound: 'bite' } },
  troll: { label: 'Troll', color: 0x5a6a5a, mobility: 4, hp: 10, regen: 2,
    attack: { name: 'Keulenschlag', melee: true, range: 1.5, aim: 70, crit: 10, dmg: [3, 5], sound: 'hit' } },
  spider: { label: 'Riesenspinne', color: 0x2a2228, mobility: 6, hp: 4, web: { range: 6, cd: 2 },
    attack: { name: 'Giftbiss', melee: true, range: 1.5, aim: 70, crit: 10, dmg: [1, 2], status: { poison: 3 }, sound: 'bite' } },
  ghost: { label: 'Geist', color: 0x9ab0c8, mobility: 6, hp: 4, ghost: true, defense: 15, undead: true,
    attack: { name: 'Kältegriff', melee: true, range: 1.5, aim: 75, crit: 5, dmg: [2, 3], status: { fear: 2 }, sound: 'raise' } },
  cultist: { label: 'Kultist', color: 0x5a1a2a, mobility: 5, hp: 5, darkShield: { range: 6, amount: 3, cd: 2 },
    attack: { name: 'Blutblitz', range: 8, aim: 65, crit: 10, dmg: [1, 3], projectile: 'dark', sound: 'bolt' } },
  warchief: { label: 'Ork-Häuptling', name: 'Grumak', color: 0x4a7a2a, mobility: 5, hp: 12, boss: true, rally: true,
    attack: { name: 'Kriegsaxt', melee: true, range: 1.5, aim: 75, crit: 15, dmg: [3, 5], sound: 'sword' } },
  necromancer: { label: 'Nekromant', color: 0x3a2a4a, mobility: 4, hp: 10, boss: true, undead: true, raise: true,
    attack: { name: 'Seelenblitz', range: 9, aim: 65, crit: 10, dmg: [2, 4], projectile: 'dark', sound: 'bolt' } },
  dragon: { label: 'Drache', name: 'Vyrnax', color: 0x3a1a14, mobility: 5, hp: 26, boss: true, flying: true,
    breath: { range: 6, radius: 1.5, dmg: 3, cd: 2 },
    attack: { name: 'Klauen', melee: true, range: 1.5, aim: 75, crit: 15, dmg: [4, 6], sound: 'bite' } },
  lich: { label: 'Lich-König', name: 'Morgath', color: 0x2a3040, mobility: 4, hp: 24, boss: true, undead: true, raise: true,
    frost: { range: 9, radius: 1.5, dmg: 2, cd: 3 },
    attack: { name: 'Seelenfrost', range: 10, aim: 70, crit: 10, dmg: [3, 5], projectile: 'frost', sound: 'bolt' } },
};

// Nicht spielbare Einheiten auf eurer Seite
RW.NPC_TYPES = {
  villager: { label: 'Dorfbewohner', color: 0xa89a80, mobility: 0, hp: 3 },
  wagon: { label: 'Versorgungswagen', color: 0x6a4a2a, mobility: 3, hp: 18 },
};

RW.DIFFICULTY = {
  normal: { label: 'Normal', aim: -5, hp: 0 },
  hard:   { label: 'Schwer', aim: 5, hp: 1 },
};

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
