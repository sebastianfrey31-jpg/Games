// Runenwacht – Kampfregeln: Sichtlinie, Deckung, Trefferchance, Schaden, Geschosse
(function () {
  // Sichtlinie: Mauern, Häuser, Bäume, Felsen (volle Deckung) blockieren, halbe Deckung nicht.
  // Der Schütze darf um Ecken "spähen" (kleiner Versatz vom eigenen Feld).
  const PEEK = [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]];

  RW.lineOfSight = function (map, a, b) {
    return PEEK.some(([ox, oz]) => clearLine(map, a.x + ox, a.z + oz, b.x, b.z, a, b));
  };

  function clearLine(map, ax, az, bx, bz, a, b) {
    const sx = Math.round(ax);
    const sz = Math.round(az);
    if ((sx !== a.x || sz !== a.z) && map.cover(sx, sz) === 2) return false;
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(len / 0.12);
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

  // Beste Deckung eines Feldes überhaupt (für Anzeige/KI)
  RW.bestCover = function (map, x, z) {
    return Math.max(map.cover(x + 1, z), map.cover(x - 1, z), map.cover(x, z + 1), map.cover(x, z - 1));
  };

  RW.distance = function (a, b) { return Math.hypot(a.x - b.x, a.z - b.z); };

  // opts.overwatch: Reaktionsschuss (−15, kein Krit). attacker kann ein Platzhalter {x,z,attack,aimBonus} sein.
  RW.hitChance = function (map, attacker, target, opts) {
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

    const aim = atk.aim + (attacker.aimBonus || 0);
    let chance = aim;
    res.parts.push({ label: 'Zielen', value: aim, base: true });
    if (attacker.rally) {
      chance += attacker.rally;
      res.parts.push({ label: 'Kriegsschrei', value: attacker.rally });
    }
    const ha = map.heightAt ? map.heightAt(attacker.x, attacker.z) : 0;
    const ht = map.heightAt ? map.heightAt(target.x, target.z) : 0;
    if (ha > ht && !atk.melee) {
      chance += 10;
      res.parts.push({ label: 'Anhöhe', value: 10 });
    }
    const sa = RW.statusAim(attacker);
    if (sa) {
      chance += sa;
      res.parts.push({ label: sa > 0 ? 'Segen' : 'Geschwächt', value: sa });
    }
    if (target.defense) {
      chance -= target.defense;
      res.parts.push({ label: target.side === 'enemy' ? 'Ausweichen' : 'Rüstung', value: -target.defense });
    }
    if (map.isSmoke && map.isSmoke(target.x, target.z)) {
      chance -= 20;
      res.parts.push({ label: 'Rauch', value: -20 });
    }
    if (opts && opts.bonus) {
      chance += opts.bonus;
      res.parts.push({ label: opts.bonusLabel || 'Bonus', value: opts.bonus });
    }

    const cover = RW.coverAgainst(map, target, attacker);
    res.cover = cover;
    if (cover) {
      let pen = cover === 2 ? 40 : 20;
      if (atk.melee) pen = Math.round(pen / 2);
      chance -= pen;
      res.parts.push({ label: cover === 2 ? 'Volle Deckung' : 'Halbe Deckung', value: -pen });
      if (target.hunkered) {
        chance -= pen;
        res.parts.push({ label: 'Abgeduckt', value: -pen });
      }
    }
    if (target.shieldwall) {
      chance -= 30;
      res.parts.push({ label: 'Schildwall', value: -30 });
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
    if (opts && opts.overwatch) {
      chance -= RW.OVERWATCH_PENALTY;
      res.parts.push({ label: 'Reaktionsschuss', value: -RW.OVERWATCH_PENALTY });
    }

    res.chance = Math.max(5, Math.min(95, Math.round(chance)));
    res.crit = opts && opts.overwatch ? 0 : atk.crit + (attacker.critBonus || 0);
    if (!cover && !(opts && opts.overwatch)) {
      res.crit += 30;
      res.flanked = true;
    }
    res.crit = Math.min(100, res.crit);
    let plus = (attacker.dmgBonus || 0) + ((opts && opts.dmgBonus) || 0) + (res.flanked ? attacker.flankDmg || 0 : 0);
    if (plus) res.dmg = [atk.dmg[0] + plus, atk.dmg[1] + plus];
    res.ok = true;
    return res;
  };

  // Zielbonus/-malus durch Statuseffekte
  RW.statusAim = function (u) {
    if (!u.status) return 0;
    let a = 0;
    Object.keys(u.status).forEach((k) => { if (u.status[k] > 0 && RW.STATUS[k].aim) a += RW.STATUS[k].aim; });
    return a;
  };

  RW.rollAttack = function (info) {
    const hit = Math.random() * 100 < info.chance;
    if (!hit) return { hit: false, crit: false, dmg: 0 };
    const crit = Math.random() * 100 < info.crit;
    const [lo, hi] = info.dmg;
    let dmg = lo + Math.floor(Math.random() * (hi - lo + 1));
    if (crit) dmg += 2;
    return { hit: true, crit, dmg };
  };

  RW.rollDamage = function (range) {
    return range[0] + Math.floor(Math.random() * (range[1] - range[0] + 1));
  };

  // Felder im Feuerball-Bereich
  RW.aoeTiles = function (map, cx, cz, radius) {
    const out = [];
    const r = Math.ceil(radius);
    for (let z = cz - r; z <= cz + r; z++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (map.inside(x, z) && Math.hypot(x - cx, z - cz) <= radius + 0.01) out.push({ x, z });
      }
    }
    return out;
  };

  // Geschoss-Optik
  RW.makeProjectile = function (kind) {
    const g = new THREE.Group();
    if (kind === 'arrow') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5), new THREE.MeshStandardMaterial({ color: 0x8a6a44 }));
      shaft.rotation.x = Math.PI / 2;
      g.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.8 }));
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.5;
      g.add(tip);
      return g;
    }
    if (kind === 'bomb' || kind === 'shot') {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(kind === 'bomb' ? 0.22 : 0.12, 10, 8), new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.6, roughness: 0.4 })));
      return g;
    }
    if (kind === 'thorn') {
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 5), new THREE.MeshStandardMaterial({ color: 0x4a7a2a }));
      m.rotation.x = Math.PI / 2;
      g.add(m);
      return g;
    }
    const color = { bolt: 0x7fe8ff, light: 0xffe08a, dark: 0xb070ff, fireball: 0xff7a20, frost: 0xa8dcff, fire: 0xff6a10 }[kind] || 0xffffff;
    const size = kind === 'fireball' || kind === 'fire' ? 0.4 : 0.17;
    g.add(new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), new THREE.MeshBasicMaterial({ color, toneMapped: false })));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(size * 1.8, 12, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false })));
    g.userData.lightColor = color;
    return g;
  };
})();
