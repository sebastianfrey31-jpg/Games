// Runenwacht – Kampfregeln: Sichtlinie, Deckung, Trefferchance, Schaden
(function () {
  // Sichtlinie: Mauern und Bäume (volle Deckung) blockieren, halbe Deckung nicht.
  // Der Schütze darf um Ecken "spähen" (kleiner Versatz vom eigenen Feld).
  RW.lineOfSight = function (map, a, b) {
    const offsets = [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]];
    return offsets.some(([ox, oz]) => clearLine(map, a.x + ox, a.z + oz, b.x, b.z, a, b));
  };

  function clearLine(map, ax, az, bx, bz, a, b) {
    // Startpunkt darf nicht in einem blockierenden Feld liegen
    const sx = Math.round(ax);
    const sz = Math.round(az);
    if ((sx !== a.x || sz !== a.z) && map.cover(sx, sz) === 2) return false;
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(len / 0.1);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = Math.round(ax + (bx - ax) * t);
      const z = Math.round(az + (bz - az) * t);
      if ((x === a.x && z === a.z) || (x === b.x && z === b.z)) continue;
      if (map.cover(x, z) === 2) return false;
    }
    return true;
  }

  // Deckung des Ziels auf der Seite, die zum Angreifer zeigt (0, 1 oder 2)
  RW.coverAgainst = function (map, target, from) {
    const dx = Math.sign(from.x - target.x);
    const dz = Math.sign(from.z - target.z);
    let c = 0;
    if (dx) c = Math.max(c, map.cover(target.x + dx, target.z));
    if (dz) c = Math.max(c, map.cover(target.x, target.z + dz));
    return c;
  };

  RW.distance = function (a, b) { return Math.hypot(a.x - b.x, a.z - b.z); };

  // Berechnet alles, was der Spieler vor dem Angriff sieht
  RW.hitChance = function (map, attacker, target) {
    const atk = attacker.attack;
    const d = RW.distance(attacker, target);
    const res = { chance: 0, crit: 0, parts: [], cover: 0, dmg: atk.dmg, ok: false, reason: '' };

    if (atk.melee) {
      if (Math.max(Math.abs(attacker.x - target.x), Math.abs(attacker.z - target.z)) > 1) {
        res.reason = 'Nur Nahkampf – direkt daneben stehen';
        return res;
      }
    } else if (d > atk.range + 0.01) {
      res.reason = 'Außer Reichweite';
      return res;
    }
    if (!RW.lineOfSight(map, attacker, target)) {
      res.reason = 'Keine Sichtlinie';
      return res;
    }

    let chance = atk.aim;
    res.parts.push({ label: 'Zielen', value: atk.aim });

    const cover = RW.coverAgainst(map, target, attacker);
    res.cover = cover;
    if (cover) {
      let pen = cover === 2 ? 40 : 20;
      if (atk.melee) pen = Math.round(pen / 2);
      if (target.hunkered) pen *= 2;
      chance -= pen;
      res.parts.push({ label: cover === 2 ? 'Volle Deckung' : 'Halbe Deckung', value: -pen });
    }

    if (!atk.melee) {
      if (d <= 3) {
        chance += 10;
        res.parts.push({ label: 'Nah dran', value: 10 });
      } else if (d > atk.range * 0.6) {
        const pen = Math.round((d - atk.range * 0.6) * 4);
        chance -= pen;
        res.parts.push({ label: 'Entfernung', value: -pen });
      }
    }

    res.chance = Math.max(5, Math.min(95, Math.round(chance)));
    res.crit = atk.crit;
    if (!cover) {
      res.crit += 30;
      res.parts.push({ label: 'Ungedeckt (Krit)', value: 30 });
    }
    res.crit = Math.min(100, res.crit);
    res.ok = true;
    return res;
  };

  // Würfelt den Angriff aus
  RW.rollAttack = function (info) {
    const hit = Math.random() * 100 < info.chance;
    if (!hit) return { hit: false, crit: false, dmg: 0 };
    const crit = Math.random() * 100 < info.crit;
    const [lo, hi] = info.dmg;
    let dmg = lo + Math.floor(Math.random() * (hi - lo + 1));
    if (crit) dmg += 2;
    return { hit: true, crit, dmg };
  };

  // Geschoss-Optik je nach Angriff
  RW.makeProjectile = function (kind) {
    if (kind === 'arrow') {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 5),
        new THREE.MeshStandardMaterial({ color: 0x8a6a44 }));
      shaft.rotation.x = Math.PI / 2;
      g.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.15, 5), new THREE.MeshStandardMaterial({ color: 0xcccccc }));
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.45;
      g.add(tip);
      return g;
    }
    const color = kind === 'bolt' ? 0x7fe8ff : 0xffe08a;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshBasicMaterial({ color, toneMapped: false })));
    const glow = new THREE.PointLight(color, 6, 6);
    g.add(glow);
    return g;
  };
})();
