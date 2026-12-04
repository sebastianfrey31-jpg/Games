// Runenwacht – Gegner-KI: sucht Deckung, flankiert, greift das beste Ziel an
(function () {
  function proxy(enemy, t) { return RW.at(enemy, t.x, t.z); }

  // Wie gut ist ein Feld gegen die Helden geschützt? (0 = schlecht)
  function defenseScore(map, tile, heroes) {
    let score = 0;
    let threats = 0;
    heroes.forEach((h) => {
      if (RW.distance(tile, h) > RW.SIGHT || !RW.lineOfSight(map, h, tile)) return;
      threats++;
      const c = RW.coverAgainst(map, tile, h);
      score += c === 2 ? 30 : c === 1 ? 16 : -22;
    });
    return threats ? score / threats : 12;
  }

  function nearestHeroDist(tile, heroes) {
    return heroes.reduce((m, h) => Math.min(m, RW.distance(tile, h)), Infinity);
  }

  function candidates(game, enemy, maxCost) {
    const reach = RW.findReachable(game.map, { x: enemy.x, z: enemy.z }, maxCost,
      (x, z) => { const u = game.unitAt(x, z); return u && u !== enemy; }, { fly: enemy.fly });
    const list = [];
    reach.dist.forEach((d, k) => list.push({ x: k % game.map.w, z: Math.floor(k / game.map.w), cost: d }));
    return { reach, list };
  }

  RW.AI = {
    // Freie Bewegung in Deckung, wenn eine Gruppe entdeckt wird
    scamper(game, enemy) {
      const heroes = game.enemyTargets();
      const { reach, list } = candidates(game, enemy, enemy.mobility);
      let best = null;
      let bestScore = -Infinity;
      list.forEach((t) => {
        const s = defenseScore(game.map, t, heroes) - t.cost * 0.5 + Math.random() * 4;
        if (s > bestScore) { bestScore = s; best = t; }
      });
      if (!best || best.cost === 0) return null;
      return RW.buildPath(reach, best.x, best.z);
    },

    // Plan für einen Zug: { path, target } – target = Held, der danach angegriffen wird
    decide(game, enemy) {
      const map = game.map;
      let heroes = game.enemyTargets();
      if (enemy.tauntBy && enemy.tauntBy.alive && enemy.has('taunt')) heroes = [enemy.tauntBy];
      if (!heroes.length) return { path: null, target: null };
      const { reach, list } = candidates(game, enemy, enemy.mobility * 2);
      const atk = enemy.attack;
      const killBonus = (h) => (h.hp <= atk.dmg[1] ? 10 : 0) + (h.hunkered ? -15 : 0) + (h.cls === 'wagon' ? -4 : 0) + (h.carry ? 10 : 0) + (h.summoned ? -8 : 0);

      let best = null;
      let bestScore = -Infinity;
      list.forEach((t) => {
        if (t.cost > enemy.mobility + 1e-6) return; // danach muss noch eine Aktion übrig sein
        const p = proxy(enemy, t);
        heroes.forEach((h) => {
          const hc = RW.hitChance(map, p, h);
          if (!hc.ok) return;
          let s = hc.chance + killBonus(h) + (hc.flanked ? 12 : 0) - t.cost * 0.8;
          if (!atk.melee) s += defenseScore(map, t, heroes) * 0.8;
          if (map.isFire(t.x, t.z) && !enemy.fly) s -= 25;
          if (s > bestScore) { bestScore = s; best = { tile: t, target: h }; }
        });
      });

      if (best) {
        const path = best.tile.cost > 0 ? RW.buildPath(reach, best.tile.x, best.tile.z) : null;
        return { path, target: best.target };
      }

      // Kein Angriff möglich: näher heran, möglichst in Deckung (2 Aktionen)
      const want = atk.melee ? 1 : Math.max(3, atk.range * 0.6);
      let move = null;
      let moveScore = -Infinity;
      list.forEach((t) => {
        const d = nearestHeroDist(t, heroes);
        const s = -Math.abs(d - want) * 6 + (atk.melee ? 0 : defenseScore(map, t, heroes) * 0.6) - t.cost * 0.2 - (map.isFire(t.x, t.z) && !enemy.fly ? 25 : 0);
        if (s > moveScore) { moveScore = s; move = t; }
      });
      if (!move || move.cost === 0) return { path: null, target: null };
      return { path: RW.buildPath(reach, move.x, move.z), target: null };
    },
  };
})();
