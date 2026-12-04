// Runenwacht – Kampagne: Weltkarte, Truppe, Lager, Belohnungen, Spielstand
(function () {
  const SAVE_KEY = 'kampagne';

  // Hauptgeschichte: eine Mission pro Kapitel. x/y = Position auf der Weltkarte (0–1000 × 0–600)
  const STORY = [
    { mission: 'dorf', title: 'Glut über Hagenau', x: 160, y: 470, biomes: ['dorf', 'wald'],
      intro: 'Rauch steigt über Hagenau auf. Orks und Untote ziehen gemeinsam durch die Grenzlande – das hat es noch nie gegeben. Die Runenwacht reitet los.' },
    { mission: 'wald', title: 'Flucht in den Dunkelwald', x: 300, y: 330, biomes: ['wald', 'dorf'],
      intro: 'Hinter Hagenau wartete eine ganze Horde. Ihr müsst durch den Dunkelwald entkommen, um die anderen Dörfer zu warnen.' },
    { mission: 'friedhof', title: 'Die Toten erwachen', x: 470, y: 430, biomes: ['friedhof', 'sumpf'],
      intro: 'Ein Nekromant erweckt die Toten von Grauweiler. Jemand befehligt ihn – ein Name fällt immer wieder: Morgath.' },
    { mission: 'festung', title: 'Grumaks Horde', x: 610, y: 250, biomes: ['ruinen', 'wald'],
      intro: 'Der Ork-Häuptling Grumak hat sich mit Morgath verbündet. Zerschlagt sein Lager, bevor die Horde weiterzieht.' },
    { mission: 'bruecke', title: 'Die letzte Brücke', x: 720, y: 450, biomes: ['dorf', 'ruinen'],
      intro: 'Die Reste der Horde stürmen auf Aldenfurt zu. Nur die alte Steinbrücke trennt sie vom Herzland.' },
    { mission: 'drache', title: 'Feuer am Aschegrat', x: 840, y: 290, biomes: ['sumpf', 'ruinen'],
      intro: 'Morgath hat einen Drachen geweckt. Vyrnax brennt ganze Wälder nieder. Ohne ihn ist der Lich-König verwundbar.' },
    { mission: 'thron', title: 'Der Thron des Lich-Königs', x: 900, y: 110, biomes: ['friedhof'], final: true,
      intro: 'Der Weg zur Totenhalle ist frei. Morgath wartet auf seinem Thron aus Eis. Hier endet es.' },
  ];

  const missionIndex = (id) => RW.MISSIONS.findIndex((m) => m.id === id);

  function newHero(state, name, cls) {
    return { id: 'h' + (state.nextId++), name, cls, xp: 0, rank: 0, kills: 0, missions: 0, perks: [null, null],
      weapon: 0, armor: 'none', items: [], wounded: 0 };
  }

  function rng(state) {
    const r = RW.seededRandom(state.seed)();
    state.seed = (state.seed + 0x9E3779B9) >>> 0;
    return r;
  }

  function create(difficulty) {
    const state = {
      v: 1, created: Date.now(), difficulty: difficulty || 'normal', gold: 120, day: 1, chapter: 0, nextId: 1,
      seed: (Date.now() & 0xffffff) + 7, roster: [], fallen: [], stash: { potion: 2, firebomb: 1, smokebomb: 1 },
      nodes: [], log: [], finished: false, stats: { missions: 0, won: 0, kills: 0, lost: 0 },
    };
    RW.HEROES.forEach((h) => state.roster.push(newHero(state, h.name, h.cls)));
    state.roster[1].items = ['potion'];
    state.stash.potion = 1;
    openChapter(state);
    return state;
  }

  function threat(state) { return Math.min(6, 1 + state.chapter + Math.floor(state.day / 4)); }

  // Neue Knoten für das aktuelle Kapitel: Story-Mission und Nebenmissionen
  function openChapter(state) {
    const st = STORY[state.chapter];
    if (!st) return;
    state.nodes.push({ id: 'n' + (state.nextId++), kind: 'story', mission: st.mission, chapter: state.chapter, x: st.x, y: st.y,
      name: st.title, done: false, reward: { gold: 150 + 30 * state.chapter } });
    if (st.final) return;
    const sides = state.nodes.filter((n) => n.kind === 'side' && !n.done);
    while (sides.length > 2) { const old = sides.shift(); state.nodes.splice(state.nodes.indexOf(old), 1); }
    const types = ['eliminate', 'rescue', 'artifact', 'escort'];
    for (let k = 0; k < 2; k++) {
      const t = types[Math.floor(rng(state) * types.length)];
      const biome = st.biomes[Math.floor(rng(state) * st.biomes.length)];
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 30; tries++) {
        x = Math.round(st.x - 160 + rng(state) * 300);
        y = Math.round(st.y - 140 + rng(state) * 260);
        x = Math.max(60, Math.min(940, x));
        y = Math.max(70, Math.min(560, y));
        if (state.nodes.every((n) => Math.hypot(n.x - x, (n.y - y) * 1.4) > 130)) break;
      }
      const th = threat(state);
      const gen = { type: t, biome, seed: Math.floor(rng(state) * 1e9), threat: th };
      const m = RW.MapGen.generate(gen);
      state.nodes.push({ id: 'n' + (state.nextId++), kind: 'side', gen, x, y, name: m.name, done: false,
        reward: { gold: 70 + 20 * th, item: rng(state) < 0.6 ? RW.ITEMS[Math.floor(rng(state) * RW.ITEMS.length)] : null } });
    }
  }

  function missionFor(node) {
    if (node.kind === 'story') return RW.MISSIONS[missionIndex(node.mission)];
    return RW.MapGen.generate(node.gen);
  }

  function available(state) { return state.roster.filter((h) => !h.wounded); }

  function slots(h) { return h.rank >= 2 ? 2 : 1; }

  // Ergebnis einer Mission verbuchen. result: { win, heroes: [{ id, hp, maxHp, dead, kills, items }] }
  function applyResult(state, node, result) {
    const rep = { win: result.win, gold: 0, item: null, xp: [], promotions: [], dead: [], wounded: [], chapterDone: false, finished: false };
    state.day++;
    state.stats.missions++;
    const took = new Set(result.heroes.map((h) => h.id));
    state.roster.forEach((h) => { if (!took.has(h.id) && h.wounded > 0) h.wounded--; });
    result.heroes.forEach((r) => {
      const h = state.roster.find((x) => x.id === r.id);
      if (!h) return;
      h.items = r.items || [];
      if (r.dead) {
        state.roster.splice(state.roster.indexOf(h), 1);
        state.fallen.push({ name: h.name, cls: h.cls, rank: h.rank, kills: h.kills + r.kills, day: state.day });
        state.stats.lost++;
        rep.dead.push(h.name);
        return;
      }
      h.missions++;
      h.kills += r.kills;
      state.stats.kills += r.kills;
      const gain = r.kills + (result.win ? 1 : 0);
      h.xp += gain;
      rep.xp.push({ name: h.name, gain });
      const nr = RW.rankFor(h.xp);
      if (nr > h.rank) {
        h.rank = nr;
        rep.promotions.push(h.name + ' ist jetzt ' + RW.RANKS[nr].name + ' – wähle im Lager eine neue Fähigkeit');
      }
      const missing = r.maxHp - r.hp;
      h.wounded = missing <= 0 ? 0 : missing >= r.maxHp / 2 ? 2 : 1;
      if (h.wounded) rep.wounded.push(h.name + ' (' + h.wounded + (h.wounded === 1 ? ' Mission' : ' Missionen') + ')');
    });
    if (result.win) {
      state.stats.won++;
      node.done = true;
      rep.gold = node.reward.gold;
      state.gold += rep.gold;
      if (node.reward.item) {
        state.stash[node.reward.item] = (state.stash[node.reward.item] || 0) + 1;
        rep.item = RW.ABILITIES[node.reward.item].name;
      }
      if (node.kind === 'story') {
        rep.chapterDone = true;
        if (STORY[state.chapter].final) { state.finished = true; rep.finished = true; }
        else { state.chapter++; openChapter(state); }
      }
    } else if (node.kind === 'side') {
      state.nodes.splice(state.nodes.indexOf(node), 1);
    }
    // Nie ohne Truppe festhängen: Notfall-Rekruten
    if (available(state).length < 2 && state.gold < RW.PRICES.recruit) {
      for (let k = 0; k < 2; k++) recruitFree(state);
      rep.reinforced = true;
    }
    return rep;
  }

  function recruitFree(state) {
    const classes = Object.keys(RW.CLASSES).filter((c) => !RW.CLASSES[c].summon);
    const cls = classes[Math.floor(rng(state) * classes.length)];
    const used = new Set(state.roster.map((h) => h.name).concat(state.fallen.map((h) => h.name)));
    const names = RW.RECRUIT_NAMES.filter((n) => !used.has(n));
    const name = names.length ? names[Math.floor(rng(state) * names.length)] : 'Rekrut ' + state.nextId;
    const h = newHero(state, name, cls);
    state.roster.push(h);
    return h;
  }

  // ---------- Lager ----------
  const shop = {
    recruit(state, cls) {
      if (state.gold < RW.PRICES.recruit) return 'Nicht genug Gold.';
      if (state.roster.length >= 10) return 'Die Truppe ist voll (10 Helden).';
      state.gold -= RW.PRICES.recruit;
      const h = recruitFree(state);
      if (cls && RW.CLASSES[cls]) h.cls = cls;
      return h;
    },
    buyItem(state, key) {
      const ab = RW.ABILITIES[key];
      if (state.gold < ab.price) return 'Nicht genug Gold.';
      state.gold -= ab.price;
      state.stash[key] = (state.stash[key] || 0) + 1;
      return true;
    },
    upgradeWeapon(state, h) {
      const next = RW.WEAPONS[h.weapon + 1];
      if (!next) return 'Bereits die beste Waffe.';
      if (state.gold < next.price) return 'Nicht genug Gold.';
      state.gold -= next.price;
      h.weapon++;
      return true;
    },
    buyArmor(state, h, key) {
      const a = RW.ARMORS[key];
      if (h.armor === key) return 'Trägt sie schon.';
      if (state.gold < a.price) return 'Nicht genug Gold.';
      state.gold -= a.price;
      h.armor = key;
      return true;
    },
    heal(state, h) {
      const cost = RW.PRICES.healPerMission * h.wounded;
      if (!h.wounded) return 'Nicht verwundet.';
      if (state.gold < cost) return 'Nicht genug Gold.';
      state.gold -= cost;
      h.wounded = 0;
      return true;
    },
    equipItem(state, h, key) {
      if (h.items.length >= slots(h)) return 'Kein freier Platz (Meister tragen 2 Gegenstände).';
      if (!state.stash[key]) return 'Nicht im Lager.';
      state.stash[key]--;
      h.items.push(key);
      return true;
    },
    unequipItem(state, h, i) {
      const key = h.items.splice(i, 1)[0];
      if (key) state.stash[key] = (state.stash[key] || 0) + 1;
      return true;
    },
    choosePerk(state, h, tier, key) {
      if (h.rank < tier + 1 || h.perks[tier]) return 'Nicht möglich.';
      if (!RW.CLASSES[h.cls].perks[tier].includes(key)) return 'Nicht möglich.';
      h.perks[tier] = key;
      return true;
    },
  };

  function pendingPerk(h) {
    if (h.rank >= 1 && !h.perks[0]) return 0;
    if (h.rank >= 2 && !h.perks[1]) return 1;
    return -1;
  }

  RW.Campaign = {
    STORY, create, missionFor, available, applyResult, shop, slots, pendingPerk, threat, missionIndex,
    storyFor: (node) => STORY[node.chapter],
    async save(state) { return RW.Storage.save(SAVE_KEY, state); },
    async load() {
      const s = await RW.Storage.load(SAVE_KEY);
      return s && s.v === 1 && Array.isArray(s.roster) ? s : null;
    },
    validate(s) {
      if (!s || s.v !== 1 || !Array.isArray(s.roster) || !Array.isArray(s.nodes)) throw new Error('Der Spielstand passt nicht zu Runenwacht.');
      return s;
    },
  };
})();
