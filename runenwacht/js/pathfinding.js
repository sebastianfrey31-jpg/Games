// Runenwacht – Wegsuche (Dijkstra mit 8 Richtungen, Diagonale kostet 1,5)
(function () {
  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.5], [1, -1, 1.5], [-1, 1, 1.5], [-1, -1, 1.5],
  ];

  // isBlocked(x, z) meldet Felder, auf denen eine andere Einheit steht.
  // opts.fly: Geister und Fliegende überqueren Hindernisse (landen aber nur auf begehbaren Feldern)
  RW.findReachable = function (map, start, maxCost, isBlocked, opts) {
    const fly = opts && opts.fly;
    const key = (x, z) => z * map.w + x;
    const dist = new Map();
    const prev = new Map();
    const open = [{ x: start.x, z: start.z, d: 0 }];
    dist.set(key(start.x, start.z), 0);

    while (open.length) {
      // kleinstes Element suchen (Karte ist klein, das reicht)
      let best = 0;
      for (let i = 1; i < open.length; i++) if (open[i].d < open[best].d) best = i;
      const cur = open.splice(best, 1)[0];
      if (cur.d > dist.get(key(cur.x, cur.z))) continue;

      for (const [dx, dz, cost] of DIRS) {
        const nx = cur.x + dx;
        const nz = cur.z + dz;
        if (fly) {
          if (!map.inside(nx, nz)) continue;
          if (map.walkable(nx, nz) && isBlocked(nx, nz)) continue;
        } else {
          if (!map.walkable(nx, nz) || isBlocked(nx, nz)) continue;
          // Keine Ecken abschneiden an Mauern, Bäumen usw.
          if (dx !== 0 && dz !== 0 && (!map.walkable(cur.x + dx, cur.z) || !map.walkable(cur.x, cur.z + dz))) continue;
        }
        const t = map.type(nx, nz);
        const nd = cur.d + cost + (fly ? 0 : (t.slow ? 1 : 0) + (t.height && !map.type(cur.x, cur.z).height ? 0.5 : 0));
        if (nd > maxCost + 1e-6) continue;
        const k = key(nx, nz);
        if (!dist.has(k) || nd < dist.get(k) - 1e-6) {
          dist.set(k, nd);
          prev.set(k, key(cur.x, cur.z));
          open.push({ x: nx, z: nz, d: nd });
        }
      }
    }
    if (fly) [...dist.keys()].forEach((k) => { if (!map.walkable(k % map.w, Math.floor(k / map.w))) dist.delete(k); });
    return { dist, prev, start, w: map.w };
  };

  RW.costTo = function (result, x, z) {
    const d = result.dist.get(z * result.w + x);
    return d === undefined ? Infinity : d;
  };

  // Weg vom Start (ohne Startfeld) bis zum Ziel
  RW.buildPath = function (result, x, z) {
    const w = result.w;
    let k = z * w + x;
    if (!result.dist.has(k)) return [];
    const startKey = result.start.z * w + result.start.x;
    const path = [];
    while (k !== startKey) {
      path.push({ x: k % w, z: Math.floor(k / w) });
      k = result.prev.get(k);
      if (k === undefined) return [];
    }
    return path.reverse();
  };
})();
