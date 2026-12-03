// Runenwacht – Eine laufende Mission: Züge, Eingabe, Fähigkeiten, KI-Ablauf, Ziele
(function () {
  const T = RW.TILE;
  const COL_ONE = 0x9cc8ff;
  const COL_TWO = 0xe0a040;
  const COL_BAD = 0xff5a48;
  const $ = (id) => document.getElementById(id);
  const A = () => RW.Audio;
  const TARGET_MODES = ['attack', 'aimed', 'charge', 'chain', 'heal', 'ward'];

  function basic(color, opacity, extra) {
    return new THREE.MeshBasicMaterial(Object.assign({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }, extra || {}));
  }

  // Flache Bänder auf dem Boden (für Umrisse und Pfade)
  function ribbonGeometry(segments, width, y) {
    const pos = [];
    segments.forEach(([a, b]) => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len * width / 2;
      const nz = dx / len * width / 2;
      pos.push(a.x + nx, y, a.z + nz, b.x + nx, y, b.z + nz, b.x - nx, y, b.z - nz);
      pos.push(a.x + nx, y, a.z + nz, b.x - nx, y, b.z - nz, a.x - nx, y, a.z - nz);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }

  RW.Game = class {
    constructor(app, missionIndex) {
      this.app = app;
      this.missionIndex = missionIndex;
      this.mission = RW.MISSIONS[missionIndex];
      this.settings = app.settings;
      this.diff = RW.DIFFICULTY[app.settings.difficulty];
      this.camera = app.camera;
      this.world = new RW.World(this.mission, app.settings);
      this.scene = this.world.scene;
      this.map = this.world.map;
      this.fx = this.world.fx;
      this.map.activateFow(true);
      this.rig = new RW.CameraRig(this.camera, this.map);

      this.heroes = app.roster.map((r, i) => {
        const s = this.map.spawns[i];
        return new RW.Unit({ name: r.name, cls: r.cls, rank: r.rank }, this.map, this.scene, s.x, s.z, 'hero');
      });
      this.heroKills = {};
      this.marks = new Map();
      this.enemies = [];
      this.mission.pods.forEach((pod, pi) => pod.forEach((e) => this.spawnEnemy(e.cls, e.x, e.z, pi, false)));
      this.corpses = [];
      this.projectiles = [];
      this.stats = { kills: 0, lost: 0, turns: 0, evacuated: 0 };
      this.waves = 0;

      this.turn = 0;
      this.phase = 'player';
      this.selected = null;
      this.reach = null;
      this.busy = false;
      this.mode = 'move';
      this.targeting = null;
      this.hoverTile = null;
      this.over = false;
      this.vis = new Float32Array(this.map.w * this.map.h);

      this.buildOverlays();
      this.buildHud();
      this.bindInput();
      this.labels = new Map();
      this.floats = [];

      this.rig.focus(this.heroes[0].pos, true);
      this.rig.goalDist = this.rig.dist = 24;
      this.computeVisibility(true);
      this.startPlayerTurn(true);
    }

    // ---------- Einheiten ----------
    spawnEnemy(cls, x, z, pod, active) {
      const e = new RW.Unit({ cls, pod }, this.map, this.scene, x, z, 'enemy', this.diff);
      e.active = !!active;
      if (this.settings.fastEnemy) e.speedMul = 1.8;
      e.setVisible(false);
      if (cls === 'necromancer') e.cooldowns.raise = 1;
      this.enemies.push(e);
      return e;
    }

    livingHeroes() { return this.heroes.filter((h) => h.alive); }

    wait(ms) { return RW.wait(this.phase === 'enemy' && this.settings.fastEnemy ? ms * 0.45 : ms); }

    isTargetMode() { return TARGET_MODES.includes(this.mode); }

    // Tipps nur in der ersten Mission und nur einmal
    tip(key, text) {
      if (this.missionIndex !== 0 || this.app.tips.has(key)) return;
      this.app.tips.add(key);
      const box = $('tipbox');
      box.querySelector('.tip-text').textContent = text;
      box.classList.add('show');
    }

    // Schaden mit Schild verrechnen
    dealDamage(u, dmg) {
      const absorbed = Math.min(u.shield || 0, dmg);
      u.shield -= absorbed;
      u.hp = Math.max(0, u.hp - (dmg - absorbed));
      if (absorbed) this.fx.burst('shield', u.pos);
      return { absorbed, taken: dmg - absorbed };
    }

    unitAt(x, z) {
      return this.heroes.find((u) => u.alive && u.x === x && u.z === z) ||
        this.enemies.find((u) => u.alive && u.x === x && u.z === z) || null;
    }

    isVisible(x, z) { return this.vis[z * this.map.w + x] > 0.5; }

    // ---------- Sicht und Nebel ----------
    computeVisibility(instant) {
      const map = this.map;
      const vis = this.vis;
      vis.fill(0);
      const heroes = this.livingHeroes();
      const R = RW.SIGHT;
      heroes.forEach((h) => {
        for (let z = Math.max(0, h.z - R); z <= Math.min(map.h - 1, h.z + R); z++) {
          for (let x = Math.max(0, h.x - R); x <= Math.min(map.w - 1, h.x + R); x++) {
            const i = z * map.w + x;
            if (vis[i] || Math.hypot(x - h.x, z - h.z) > R + 0.3) continue;
            if (RW.lineOfSight(map, h, { x, z })) vis[i] = 1;
          }
        }
      });
      map.setVisibility(vis);
      if (instant) { map.fowCur.set(vis); map.fowCur.forEach((v, i) => { map.fowData[i * 4] = map.fowData[i * 4 + 1] = map.fowData[i * 4 + 2] = v * 255; }); map.fowTex.needsUpdate = true; }
      const newlySeen = [];
      this.enemies.forEach((e) => {
        if (!e.alive) return;
        const seen = this.isVisible(e.x, e.z);
        e.setVisible(seen);
        if (seen && !e.active) newlySeen.push(e);
      });
      return newlySeen;
    }

    // Entdeckte Gruppen werden aktiv und gehen in Deckung
    async activatePods(seen) {
      if (!seen.length) return;
      const pods = [...new Set(seen.map((e) => e.pod))];
      const units = this.enemies.filter((e) => e.alive && !e.active && pods.includes(e.pod));
      units.forEach((e) => { e.active = true; });
      A().play('spotted');
      this.tip('cover', 'Feinde entdeckt! Stelle deine Helden hinter Deckung – die Schilde am Zielfeld zeigen, wie gut sie geschützt sind. Rote Augen über Gegnern warnen: dort wärst du ungedeckt.');
      const boss = units.find((u) => u.info.boss);
      const bossSub = boss && boss.cls === 'necromancer' ? 'Tötet ihn, dann zerfallen seine Diener' : 'Orks in seiner Nähe kämpfen besser';
      this.banner(boss ? boss.name + '!' : 'Feind gesichtet!', boss ? bossSub : units.length + ' Gegner werden aktiv', 'enemy');
      const c = units.reduce((a, u) => a.add(u.pos), new THREE.Vector3()).multiplyScalar(1 / units.length);
      this.rig.focus(c);
      await this.wait(700);
      for (const e of units) {
        const path = RW.AI.scamper(this, e);
        if (path && path.length) {
          e.setVisible(true);
          await e.moveAlong(path);
          e.setVisible(this.isVisible(e.x, e.z));
        }
      }
      await this.wait(300);
      this.updateObjective();
    }

    // ---------- Zugablauf ----------
    startPlayerTurn(first) {
      this.turn++;
      this.stats.turns = this.turn;
      this.phase = 'player';
      this.livingHeroes().forEach((h) => {
        h.ap = 2;
        h.hunkered = false;
        h.shieldwall = false;
        h.overwatch = false;
        h.shield = 0;
        Object.keys(h.cooldowns).forEach((k) => { if (h.cooldowns[k] > 0) h.cooldowns[k]--; });
      });
      if (this.mission.objective === 'survive' && this.turn > this.mission.survive) {
        this.updateObjective();
        this.win = true;
        this.checkEnd();
        return;
      }
      if (first) {
        this.banner(this.mission.name, this.mission.objectiveText, 'player');
        setTimeout(() => this.tip('move', 'Willkommen, Kommandant! Wähle einen Helden und klicke ein Feld: blau umrandet kostet 1 Aktion, gelb 2. Mit Q/E drehst du die Kamera.'), 1800);
      } else if (this.turn === 2) {
        this.tip('overwatch', 'Tipp: „Wache“ (Auge) lässt einen Helden im feindlichen Zug auf heranstürmende Gegner schießen. Abducken verdoppelt die Deckung.');
      }
      else { this.banner('Euer Zug', 'Runde ' + this.turn, 'player'); A().play('turnPlayer'); }
      this.updateObjective();
      this.selectNext(true);
    }

    endTurn() {
      if (this.busy || this.phase !== 'player' || this.over) return;
      A().play('click');
      this.cancelMode(true);
      this.select(null);
      this.phase = 'enemy';
      this.runEnemyTurn();
    }

    async runEnemyTurn() {
      this.busy = true;
      this.updateHud();
      this.banner('Feindlicher Zug', 'Runde ' + this.turn, 'enemy');
      A().play('turnEnemy');
      await this.wait(900);

      await this.reinforce();

      const order = this.enemies.filter((e) => e.alive && e.active);
      for (const e of order) {
        if (this.over || !e.alive) continue;
        if (!this.livingHeroes().length) break;
        e.ap = 2;
        const chief = this.enemies.find((c) => c.alive && c.cls === 'warchief');
        e.rally = chief && chief !== e && RW.distance(chief, e) <= 5 ? 10 : 0;
        const shown = this.isVisible(e.x, e.z);
        if (shown) { this.rig.focus(e.pos); await this.wait(350); }

        if (e.cls === 'necromancer') await this.necromancerRaise(e);
        if (!e.alive || this.over) continue;

        const plan = RW.AI.decide(this, e);
        if (plan.path && plan.path.length) await this.moveUnit(e, plan.path);
        if (!e.alive || this.over) continue;
        if (plan.target && plan.target.alive) {
          const hc = RW.hitChance(this.map, e, plan.target);
          if (hc.ok) {
            if (!this.isVisible(e.x, e.z)) e.setVisible(true);
            this.rig.focus(e.pos.clone().lerp(plan.target.pos, 0.5));
            await this.wait(300);
            await this.performAttack(e, plan.target, hc);
            if (e.alive) e.setVisible(this.isVisible(e.x, e.z));
          }
        }
        await this.wait(200);
      }
      if (this.over) return;
      this.busy = false;
      this.startPlayerTurn(false);
    }

    async reinforce() {
      const rf = this.mission.reinforcements;
      if (!rf || this.waves >= rf.waves || this.turn % rf.every !== 0) return;
      const group = rf.units[this.waves % rf.units.length];
      this.waves++;
      let k = 0;
      const spawned = [];
      for (const cls of group) {
        const s = rf.spawns.find((sp, i) => i >= k && !this.unitAt(sp.x, sp.z)) || rf.spawns.find((sp) => !this.unitAt(sp.x, sp.z));
        k++;
        if (!s) continue;
        const e = this.spawnEnemy(cls, s.x, s.z, 100 + this.waves, true);
        if (cls === 'skeleton') e.rise();
        spawned.push(e);
      }
      if (spawned.length) {
        this.banner('Verfolger!', spawned.length + ' Gegner sind euch auf den Fersen', 'enemy');
        A().play('spotted');
        spawned.forEach((e) => { e.setVisible(this.isVisible(e.x, e.z)); this.fx.burst('dust', e.pos); });
        await this.wait(900);
      }
      this.updateObjective();
    }

    async necromancerRaise(n) {
      if (n.cooldowns.raise > 0) { n.cooldowns.raise--; return; }
      const spots = [];
      const add = (x, z) => { if (this.map.walkable(x, z) && !this.unitAt(x, z) && !spots.some((s) => s.x === x && s.z === z)) spots.push({ x, z }); };
      this.corpses.forEach((c) => add(c.x, c.z));
      for (let z = 0; z < this.map.h; z++) for (let x = 0; x < this.map.w; x++) {
        if (this.map.char(x, z) === 'g' && RW.distance({ x, z }, n) < 9) add(x, z + 1);
      }
      spots.sort((a, b) => RW.distance(a, n) - RW.distance(b, n));
      const pick = spots.slice(0, 2);
      if (!pick.length) return;
      n.cooldowns.raise = 2;
      if (this.isVisible(n.x, n.z)) { this.rig.focus(n.pos); await this.wait(300); }
      this.floatText(n.headPos, 'Erhebt euch!', 'enemy');
      A().play('raise');
      this.fx.burst('dark', n.chestPos, 40);
      for (const s of pick) {
        const e = this.spawnEnemy('skeleton', s.x, s.z, n.pod, true);
        e.rise();
        e.setVisible(this.isVisible(s.x, s.z));
        this.fx.burst('rise', this.map.toWorld(s.x, s.z));
        this.corpses = this.corpses.filter((c) => c.x !== s.x || c.z !== s.z);
      }
      await this.wait(1300);
      this.updateObjective();
    }

    // ---------- Bewegung mit Reaktionsschüssen ----------
    moveUnit(unit, path) {
      const isEnemy = unit.side === 'enemy';
      if (isEnemy && !this.isVisible(unit.x, unit.z) && !path.some((p) => this.isVisible(p.x, p.z))) {
        const last = path[path.length - 1];
        unit.x = last.x;
        unit.z = last.z;
        unit.pos.copy(this.map.toWorld(last.x, last.z));
        return Promise.resolve();
      }
      if (isEnemy) unit.setVisible(true);
      return unit.moveAlong(path, (tile) => {
        if (!isEnemy) {
          if (Math.random() < 0.6) A().play('step');
          this.computeVisibility();
          return null;
        }
        const seen = this.isVisible(tile.x, tile.z);
        unit.setVisible(seen);
        if (seen) this.rig.focus(unit.pos);
        const watcher = this.livingHeroes().find((h) => h.overwatch && RW.hitChance(this.map, h, unit, { overwatch: true }).ok);
        if (!watcher || !seen) return null;
        watcher.overwatch = false;
        return (async () => {
          const hc = RW.hitChance(this.map, watcher, unit, { overwatch: true });
          this.floatText(watcher.headPos, 'Wache!', 'info');
          A().play('overwatch');
          await this.wait(250);
          await this.performAttack(watcher, unit, hc);
          return unit.alive ? null : 'stop';
        })();
      }).then(() => { if (isEnemy) unit.setVisible(unit.alive && this.isVisible(unit.x, unit.z)); });
    }

    // ---------- Angriffe ----------
    async performAttack(attacker, target, hc) {
      const res = RW.rollAttack(hc);
      attacker.faceTo(target.x, target.z);
      const atk = attacker.attack;
      const cine = this.settings.actionCam && (attacker.side === 'hero' || this.isVisible(attacker.x, attacker.z));
      if (cine) { this.rig.cine(attacker.pos, target.pos); await this.wait(450); }
      A().play(atk.sound);
      if (atk.melee) {
        await attacker.lunge(target);
      } else {
        attacker.recoil();
        const from = attacker.chestPos.clone().setY(1.3);
        let to = target.chestPos.clone();
        if (!res.hit) {
          const dir = to.clone().sub(from).normalize();
          const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((Math.random() < 0.5 ? -1 : 1) * 1.1);
          to = to.add(side).addScaledVector(dir, 3);
        }
        await this.shoot(from, to, atk.projectile, 0.4);
      }
      this.applyHit(target, res, atk.projectile || 'melee');
      if (cine) setTimeout(() => this.rig.endCine(), 650);
      if (target.hp <= 0) await this.kill(target, attacker);
      else await this.wait(cine ? 700 : 450);
      return res;
    }

    applyHit(target, res, kind) {
      if (!res.hit) {
        this.floatText(target.headPos, 'Verfehlt', 'miss');
        A().play('miss');
        return;
      }
      const d = this.dealDamage(target, res.dmg);
      this.floatText(target.headPos, d.taken === 0 ? 'Schild hält!' : (res.crit ? 'Kritisch! ' : '') + '−' + d.taken + (d.absorbed ? ' (Schild ' + d.absorbed + ')' : ''), d.taken === 0 ? 'info' : res.crit ? 'crit' : 'hit');
      A().play(res.crit ? 'crit' : 'hit');
      target.hitReact();
      const burst = kind === 'bolt' ? 'magic' : kind === 'dark' ? 'dark' : kind === 'light' ? 'holy' : 'sparks';
      this.fx.burst(burst, target.chestPos);
      this.rig.shake(res.crit ? 0.6 : 0.25);
      if (target.hunkered) target.hunkered = false;
    }

    shoot(from, to, kind, arc) {
      return new Promise((resolve) => {
        const mesh = RW.makeProjectile(kind);
        mesh.position.copy(from);
        mesh.lookAt(to);
        this.scene.add(mesh);
        const speed = kind === 'fireball' ? 16 : kind === 'arrow' ? 32 : 24;
        this.projectiles.push({ mesh, from, to, kind, arc: arc || 0.4, t: 0, dur: Math.max(0.25, from.distanceTo(to) / speed), done: resolve });
      });
    }

    async kill(unit, by) {
      A().play('death');
      this.fx.burst('dust', unit.pos);
      const p = unit.die();
      if (unit.side === 'enemy') {
        this.stats.kills++;
        if (by && by.side === 'hero') this.heroKills[by.name] = (this.heroKills[by.name] || 0) + (unit.info.boss ? 3 : 1);
        this.corpses.push({ x: unit.x, z: unit.z });
        this.removeLabel(unit);
        if (unit.cls === 'warchief') this.banner('Der Häuptling fällt!', 'Die Horde verliert ihren Anführer', 'player');
        if (unit.cls === 'necromancer') {
          this.banner('Der Nekromant fällt!', 'Seine Diener zerfallen zu Staub', 'player');
          const undead = this.enemies.filter((e) => e.alive && e.info.undead);
          undead.forEach((e) => { e.setVisible(true); e.die(); this.removeLabel(e); this.fx.burst('rise', e.pos); });
        }
      } else {
        this.stats.lost++;
        this.removeLabel(unit);
        this.banner(unit.name + ' ist gefallen', '', 'enemy');
        this.computeVisibility();
      }
      await p;
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.updateHud();
      this.updateObjective();
      this.checkEnd();
    }

    checkEnd() {
      if (this.over) return;
      const living = this.livingHeroes();
      const obj = this.mission.objective;
      let win = false;
      if (obj === 'eliminate') win = this.enemies.every((e) => !e.alive);
      if (obj === 'boss') win = !this.enemies.some((e) => e.alive && e.info.boss);
      if (obj === 'evac') win = living.length === 0 && this.stats.evacuated > 0;
      if (obj === 'survive') win = !!this.win && living.length > 0;
      const lose = living.length === 0 && !win;
      if (win || lose) {
        this.over = true;
        this.busy = true;
        this.select(null);
        if (win && obj === 'survive') this.banner('Verstärkung trifft ein!', 'Die Brücke ist gehalten', 'player');
        setTimeout(() => this.app.missionEnded(win, this.stats, this.missionIndex, this), win && obj === 'survive' ? 2200 : 1500);
      }
    }

    // ---------- Fähigkeiten der Helden ----------
    abilityState(hero, key) {
      const ab = RW.ABILITIES[key];
      const name = key === 'attack' ? hero.attack.name : ab.name;
      const icon = key === 'attack' ? hero.attack.icon : ab.icon;
      const desc = key === 'attack' ? hero.attack.desc : ab.desc;
      let ok = hero.ap > 0;
      let why = ok ? '' : 'Keine Aktionen mehr';
      const cd = hero.cooldowns[key] || 0;
      if (ok && cd > 0) { ok = false; why = 'Bereit in ' + cd + (cd === 1 ? ' Runde' : ' Runden'); }
      if (ok && key === 'attack' && !this.attackTargets(hero).length) { ok = false; why = 'Kein Gegner in Reichweite und Sicht'; }
      if (ok && key === 'heal' && !this.healTargets(hero).length) { ok = false; why = 'Niemand in der Nähe ist verletzt'; }
      if (ok && key === 'aimed' && !this.attackTargets(hero).length) { ok = false; why = 'Kein Gegner in Reichweite und Sicht'; }
      if (ok && key === 'charge' && !this.chargeTargets(hero).length) { ok = false; why = 'Kein Gegner in Sturmreichweite'; }
      if (ok && key === 'chain' && !this.chainTargets(hero).length) { ok = false; why = 'Kein Gegner in Reichweite und Sicht'; }
      if (ok && key === 'ward' && !this.wardTargets(hero).length) { ok = false; why = 'Alle Verbündeten sind schon geschützt'; }
      return { key, name, icon, desc, ok, why, cd, cost: ab.cost ? ab.cost + ' Aktion' : 'Beendet den Zug' };
    }

    attackTargets(hero) {
      return this.enemies
        .filter((e) => e.alive && this.isVisible(e.x, e.z))
        .map((e) => ({ unit: e, info: RW.hitChance(this.map, hero, e) }))
        .filter((t) => t.info.ok)
        .sort((a, b) => b.info.chance - a.info.chance);
    }

    aimedTargets(hero) {
      const ab = RW.ABILITIES.aimed;
      return this.enemies
        .filter((e) => e.alive && this.isVisible(e.x, e.z))
        .map((e) => ({ unit: e, info: RW.hitChance(this.map, hero, e, { bonus: ab.bonus, bonusLabel: 'Gezielter Schuss', dmgBonus: ab.dmgBonus }) }))
        .filter((t) => t.info.ok)
        .sort((a, b) => b.info.chance - a.info.chance);
    }

    // Ansturm: freies Feld neben einem sichtbaren Gegner, erreichbar in 6 Feldern
    chargeTargets(hero) {
      const ab = RW.ABILITIES.charge;
      const reach = RW.findReachable(this.map, { x: hero.x, z: hero.z }, ab.range,
        (x, z) => { const u = this.unitAt(x, z); return u && u !== hero; });
      const out = [];
      this.enemies.filter((e) => e.alive && this.isVisible(e.x, e.z)).forEach((e) => {
        let best = null;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const x = e.x + dx;
          const z = e.z + dz;
          const c = RW.costTo(reach, x, z);
          if (!isFinite(c) || (this.unitAt(x, z) && this.unitAt(x, z) !== hero)) continue;
          const info = RW.hitChance(this.map, { x, z, attack: hero.attack, aimBonus: hero.aimBonus, critBonus: hero.critBonus }, e, { bonus: ab.bonus, bonusLabel: 'Ansturm' });
          if (info.ok && (!best || info.chance > best.info.chance || (info.chance === best.info.chance && c < best.cost))) best = { unit: e, info, tile: { x, z }, cost: c, reach };
        }
        if (best) out.push(best);
      });
      return out.sort((a, b) => b.info.chance - a.info.chance);
    }

    chainTargets(hero) {
      const ab = RW.ABILITIES.chain;
      return this.enemies
        .filter((e) => e.alive && this.isVisible(e.x, e.z) && RW.distance(hero, e) <= ab.range + 0.01 && RW.lineOfSight(this.map, hero, e))
        .map((e) => ({ unit: e }));
    }

    wardTargets(hero) {
      return this.livingHeroes().filter((h) => !h.shield && RW.distance(h, hero) <= RW.ABILITIES.ward.range + 0.01).map((h) => ({ unit: h }));
    }

    healTargets(hero) {
      return this.livingHeroes().filter((h) => h.hp < h.maxHp && RW.distance(h, hero) <= RW.ABILITIES.heal.range + 0.01);
    }

    useAbility(key) {
      const hero = this.selected;
      if (!hero || this.busy || this.phase !== 'player') return;
      const st = this.abilityState(hero, key);
      if (!st.ok) { this.flashHint(st.why); A().play('error'); return; }
      A().play('click');
      if (key === 'attack') {
        this.tip('aim', 'Die Trefferchance sinkt durch Deckung und Entfernung. Flankierte Gegner (ohne Deckung zu dir) triffst du leichter und kritischer.');
        return this.enterTarget('attack', this.attackTargets(hero));
      }
      if (key === 'aimed') return this.enterTarget('aimed', this.aimedTargets(hero));
      if (key === 'charge') return this.enterTarget('charge', this.chargeTargets(hero));
      if (key === 'chain') return this.enterTarget('chain', this.chainTargets(hero));
      if (key === 'ward') return this.enterTarget('ward', this.wardTargets(hero));
      if (key === 'heal') return this.enterTarget('heal', this.healTargets(hero).map((h) => ({ unit: h })));
      if (key === 'fireball') return this.enterAoe();
      this.cancelMode(true);
      if (key === 'overwatch') { hero.overwatch = true; this.floatText(hero.headPos, 'Wache', 'info'); A().play('overwatch'); }
      if (key === 'shieldwall') { hero.shieldwall = true; this.floatText(hero.headPos, 'Schildwall', 'info'); A().play('shield'); }
      if (key === 'hunker') { hero.hunkered = true; this.floatText(hero.headPos, 'Abgeduckt', 'info'); A().play('hunker'); }
      hero.ap = 0;
      this.selectNext();
    }

    // Zielmodus für Angriff oder Heilung
    enterTarget(kind, list, preferred) {
      if (!list.length) return;
      this.cancelMode(true);
      this.mode = kind;
      let idx = preferred ? list.findIndex((t) => t.unit === preferred) : 0;
      if (idx < 0) idx = 0;
      this.targeting = { kind, list, idx };
      this.hideMoveHelpers();
      this.showTarget();
    }

    cycleTarget(dir) {
      const t = this.targeting;
      if (!t) return;
      t.idx = (t.idx + dir + t.list.length) % t.list.length;
      A().play('click');
      this.showTarget();
    }

    showTarget() {
      const { kind, list, idx } = this.targeting;
      const hero = this.selected;
      const { unit, info } = list[idx];
      if (unit !== hero) hero.faceTo(unit.x, unit.z);
      this.targetRing.visible = true;
      this.targetRing.material.color.setHex(kind === 'heal' ? 0x60ff90 : kind === 'ward' ? 0x6ab8ff : 0xff4a3a);
      this.targetRing.position.set(unit.pos.x, 0.05, unit.pos.z);
      this.aimLine.visible = unit !== hero;
      if (unit !== hero) {
        this.aimLine.geometry.setFromPoints([hero.chestPos.setY(1.25), unit.chestPos]);
        this.aimLine.computeLineDistances();
        this.aimLine.material.color.setHex(kind === 'heal' ? 0x60ff90 : kind === 'ward' ? 0x6ab8ff : 0xff6b5a);
      }
      this.rig.focus(hero.pos.clone().lerp(unit.pos, 0.5));
      const friendly = kind === 'heal' || kind === 'ward';
      const names = { attack: hero.attack.name, aimed: 'Gezielter Schuss', charge: 'Ansturm', chain: 'Kettenblitz', heal: 'Heilen', ward: 'Lichtschild' };
      const count = list.length > 1 ? 'Ziel ' + (idx + 1) + ' / ' + list.length + ' · Tab wechselt' : '';
      let panel;
      if (kind === 'heal' || kind === 'ward') {
        const amt = kind === 'heal' ? Math.min(RW.ABILITIES.heal.amount, unit.maxHp - unit.hp) : RW.ABILITIES.ward.amount;
        panel = { big: '+' + amt, sub: kind === 'heal' ? 'Lebenspunkte' : 'Schildpunkte', side: [unit.hp + ' / ' + unit.maxHp + ' LP', '1 Aktion'], parts: [] };
      } else if (kind === 'chain') {
        const jumps = this.chainSequence(hero, unit);
        panel = { big: '100%', sub: 'Trifft immer', side: ['Schaden 2–3', 'Sprünge 1–2'],
          parts: jumps.map((u, i) => ({ label: (i === 0 ? 'Ziel: ' : 'Sprung: ') + u.name, value: u.hp + ' LP' })) };
      } else {
        panel = { big: info.chance + '%', sub: 'Trefferchance', side: ['Krit ' + info.crit + '%', 'Schaden ' + info.dmg[0] + '–' + info.dmg[1]], parts: info.parts.slice() };
        if (kind === 'charge') panel.parts.unshift({ label: 'Sturmweg', value: Math.round(list[idx].cost) + ' Felder' });
      }
      Object.assign(panel, { title: names[kind] + ' → ' + unit.name, count, confirm: friendly ? (kind === 'heal' ? 'Heilen' : 'Schützen') : kind === 'chain' ? 'Wirken' : 'Angreifen', danger: !friendly });
      if (kind === 'charge') {
        this.clearGroup(this.pathGroup);
        this.drawPath(RW.buildPath(list[idx].reach, list[idx].tile.x, list[idx].tile.z), 0xff8a40);
      }
      this.showPanel(panel);
      this.updateHud();
    }

    async confirmTarget() {
      if (!this.targeting || this.busy) return;
      const { kind, list, idx } = this.targeting;
      const hero = this.selected;
      const entry = list[idx];
      const { unit, info } = entry;
      this.cancelMode(true);
      this.clearGroup(this.pathGroup);
      this.busy = true;
      this.updateHud();
      if (kind === 'ward') {
        unit.shield = RW.ABILITIES.ward.amount;
        hero.ap -= RW.ABILITIES.ward.cost;
        hero.cooldowns.ward = RW.ABILITIES.ward.cd + 1;
        A().play('ward');
        this.fx.burst('shield', unit.pos);
        this.floatText(unit.headPos, 'Lichtschild', 'info');
        await this.wait(700);
      } else if (kind === 'chain') {
        hero.ap = 0;
        hero.cooldowns.chain = RW.ABILITIES.chain.cd + 1;
        await this.castChain(hero, unit);
      } else if (kind === 'charge') {
        hero.ap = 0;
        hero.cooldowns.charge = RW.ABILITIES.charge.cd + 1;
        A().play('charge');
        hero.speedMul = 2.2;
        const path = RW.buildPath(entry.reach, entry.tile.x, entry.tile.z);
        if (path.length) await this.moveUnit(hero, path);
        hero.speedMul = 1;
        this.computeVisibility();
        if (unit.alive && hero.alive) {
          const hc = RW.hitChance(this.map, hero, unit, { bonus: RW.ABILITIES.charge.bonus, bonusLabel: 'Ansturm' });
          if (hc.ok) await this.performAttack(hero, unit, hc);
        }
      } else if (kind === 'aimed') {
        hero.ap = 0;
        hero.hunkered = false;
        hero.cooldowns.aimed = RW.ABILITIES.aimed.cd + 1;
        await this.performAttack(hero, unit, info);
      } else if (kind === 'heal') {
        const amt = Math.min(RW.ABILITIES.heal.amount, unit.maxHp - unit.hp);
        unit.hp += amt;
        hero.ap -= RW.ABILITIES.heal.cost;
        hero.cooldowns.heal = RW.ABILITIES.heal.cd + 1;
        A().play('heal');
        this.fx.burst('heal', unit.pos);
        this.floatText(unit.headPos, '+' + amt + ' LP', 'heal');
        await this.wait(700);
      } else {
        hero.ap = 0;
        hero.hunkered = false;
        await this.performAttack(hero, unit, info);
      }
      this.busy = false;
      if (this.over) return;
      this.afterAction(hero);
    }

    afterAction(hero) {
      if (hero.alive && hero.ap > 0) this.select(hero, false);
      else this.selectNext();
    }

    // Feuerball: Feld wählen
    enterAoe() {
      this.cancelMode(true);
      this.mode = 'aoe';
      this.targeting = { kind: 'aoe', tile: null };
      this.hideMoveHelpers();
      this.showPanel({ title: 'Feuerball', big: '100%', sub: 'Trifft immer', side: ['Schaden 2–3', 'Bereich 3×3'], parts: [],
        count: 'Zielfeld anklicken (Reichweite 8)', confirm: 'Wirken', danger: true, noConfirm: true });
      this.flashHint('Wähle ein Zielfeld für den Feuerball');
      this.updateAoe();
    }

    aoeValid(tile) {
      const hero = this.selected;
      if (!tile || !hero) return false;
      return RW.distance(hero, tile) <= RW.ABILITIES.fireball.range + 0.01 && RW.lineOfSight(this.map, hero, tile) && this.isVisible(tile.x, tile.z);
    }

    updateAoe() {
      this.clearGroup(this.aoeGroup);
      if (this.mode !== 'aoe' || !this.hoverTile) return;
      const t = this.hoverTile;
      const ok = this.aoeValid(t);
      const tiles = RW.aoeTiles(this.map, t.x, t.z, RW.ABILITIES.fireball.radius);
      tiles.forEach((p) => {
        const m = new THREE.Mesh(this.tilePlane, ok ? this.matAoe : this.matAoeBad);
        m.position.copy(this.map.toWorld(p.x, p.z, 0.05));
        this.aoeGroup.add(m);
      });
      const hit = tiles.map((p) => this.unitAt(p.x, p.z)).filter((u) => u && (u.side === 'hero' || this.isVisible(u.x, u.z)));
      const cover = tiles.filter((p) => this.map.type(p.x, p.z).destroy).length;
      const barrels = tiles.filter((p) => this.map.char(p.x, p.z) === 'b').length;
      const list = hit.map((u) => ({ label: u.name + (u.side === 'hero' ? ' (Verbündet!)' : ''), value: u.hp + ' LP', warn: u.side === 'hero' }));
      if (cover) list.push({ label: 'Zerstört Deckung', value: cover + '×' });
      if (barrels) list.push({ label: 'Fass explodiert!', value: barrels + '×', warn: true });
      this.showPanel({ title: 'Feuerball', big: ok ? '100%' : '—', sub: ok ? 'Trifft immer' : 'Außer Reichweite oder Sicht',
        side: ['Schaden 2–3', 'Bereich 3×3'], parts: list, count: 'Zielfeld anklicken · Esc bricht ab', confirm: 'Wirken', danger: true, noConfirm: true });
    }

    async castFireball(tile) {
      const hero = this.selected;
      if (!this.aoeValid(tile)) { A().play('error'); return; }
      this.cancelMode(true);
      this.busy = true;
      hero.ap = 0;
      hero.cooldowns.fireball = RW.ABILITIES.fireball.cd + 1;
      this.updateHud();
      hero.faceTo(tile.x, tile.z);
      hero.recoil();
      A().play('fireballCast');
      const to = this.map.toWorld(tile.x, tile.z, 0.5);
      await this.shoot(hero.chestPos.setY(1.6), to, 'fireball', 2.5);
      A().play('explosion');
      this.fx.burst('explosion', to);
      this.world.flash(to, 0xff7a30, 40);
      this.rig.shake(1.1);
      const tiles = RW.aoeTiles(this.map, tile.x, tile.z, RW.ABILITIES.fireball.radius);
      const victims = tiles.map((p) => this.unitAt(p.x, p.z)).filter(Boolean);
      const barrels = tiles.filter((p) => this.map.char(p.x, p.z) === 'b');
      tiles.forEach((p) => { if (this.map.char(p.x, p.z) !== 'b') this.map.destroyTile(p.x, p.z); });
      const deaths = [];
      victims.forEach((u) => {
        const d = this.dealDamage(u, RW.rollDamage(RW.ABILITIES.fireball.dmg));
        u.hunkered = false;
        if (u.side === 'enemy') u.setVisible(true);
        this.floatText(u.headPos, d.taken ? '−' + d.taken : 'Schild hält!', d.taken ? 'hit' : 'info');
        u.hitReact();
        if (u.hp <= 0) deaths.push(u);
      });
      await this.wait(600);
      for (const u of deaths) await this.kill(u, hero);
      if (barrels.length) await this.explodeBarrels(barrels, hero);
      const sleepers = victims.filter((u) => u.side === 'enemy' && u.alive && !u.active);
      this.computeVisibility();
      if (sleepers.length) await this.activatePods(sleepers);
      this.busy = false;
      if (!this.over) this.afterAction(hero);
    }

    // Reihenfolge der Kettenblitz-Sprünge
    chainSequence(hero, first) {
      const seq = [first];
      const ab = RW.ABILITIES.chain;
      let cur = first;
      for (let i = 0; i < 2; i++) {
        const next = this.enemies
          .filter((e) => e.alive && !seq.includes(e) && this.isVisible(e.x, e.z) && RW.distance(e, cur) <= ab.jump)
          .sort((a, b) => RW.distance(a, cur) - RW.distance(b, cur))[0];
        if (!next) break;
        seq.push(next);
        cur = next;
      }
      return seq;
    }

    boltLine(a, b) {
      const pts = [];
      const n = 10;
      for (let i = 0; i <= n; i++) {
        const p = a.clone().lerp(b, i / n);
        if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
        pts.push(p);
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xc8f0ff, toneMapped: false, transparent: true }));
      this.scene.add(line);
      let t = 0;
      const fade = () => {
        t += 0.05;
        line.material.opacity = 1 - t;
        if (t < 1) requestAnimationFrame(fade); else { this.scene.remove(line); line.geometry.dispose(); }
      };
      requestAnimationFrame(fade);
    }

    async castChain(hero, first) {
      const ab = RW.ABILITIES.chain;
      const seq = this.chainSequence(hero, first);
      hero.faceTo(first.x, first.z);
      hero.recoil();
      A().play('chain');
      let from = hero.chestPos.setY(1.9);
      const deaths = [];
      for (let i = 0; i < seq.length; i++) {
        const u = seq[i];
        const to = u.chestPos;
        this.boltLine(from, to);
        this.world.flash(to, 0x9ad8ff, 18);
        this.fx.burst('magic', to, 30);
        const d = this.dealDamage(u, RW.rollDamage(i === 0 ? ab.dmg : ab.jumpDmg));
        this.floatText(u.headPos, d.taken ? '−' + d.taken : 'Schild hält!', d.taken ? 'hit' : 'info');
        u.hitReact();
        if (u.side === 'enemy') u.setVisible(true);
        if (u.hp <= 0) deaths.push(u);
        from = to;
        await this.wait(220);
      }
      this.rig.shake(0.4);
      await this.wait(400);
      for (const u of deaths) await this.kill(u, hero);
    }

    // Fässer explodieren in einer Kette
    async explodeBarrels(tiles, by) {
      const queue = tiles.slice();
      const done = new Set();
      while (queue.length) {
        const t = queue.shift();
        const key = t.z * this.map.w + t.x;
        if (done.has(key)) continue;
        done.add(key);
        const p = this.map.toWorld(t.x, t.z, 0.5);
        A().play('barrel');
        this.fx.burst('explosion', p);
        this.world.flash(p, 0xff9a40, 30);
        this.rig.shake(0.9);
        const area = RW.aoeTiles(this.map, t.x, t.z, 1.5);
        area.forEach((a) => { if (this.map.char(a.x, a.z) === 'b') queue.push(a); });
        area.forEach((a) => this.map.destroyTile(a.x, a.z));
        const victims = area.map((a) => this.unitAt(a.x, a.z)).filter(Boolean);
        const deaths = [];
        victims.forEach((u) => {
          const d = this.dealDamage(u, 2);
          this.floatText(u.headPos, d.taken ? '−' + d.taken : 'Schild hält!', d.taken ? 'hit' : 'info');
          u.hitReact();
          if (u.side === 'enemy') u.setVisible(true);
          if (u.hp <= 0) deaths.push(u);
        });
        await this.wait(450);
        for (const u of deaths) await this.kill(u, by);
      }
    }

    cancelMode(silent) {
      if (this.mode === 'move') return;
      this.mode = 'move';
      this.targeting = null;
      this.targetRing.visible = false;
      this.aimLine.visible = false;
      this.clearGroup(this.aoeGroup);
      $('target-panel').classList.remove('show');
      if (!silent) {
        if (this.selected) this.rig.focus(this.selected.pos);
        this.showRange();
        this.updateHud();
      }
    }

    // ---------- Auswahl und Bewegung ----------
    select(unit, focus) {
      if (this.mode !== 'move') this.cancelMode(true);
      this.selected = unit;
      this.reach = unit && unit.ap > 0 ? this.computeReach(unit) : null;
      this.showRange();
      this.updateHover();
      if (unit && focus) this.rig.focus(unit.pos);
      if (unit) A().play('select');
      this.updateHud();
    }

    selectNext(fromStart) {
      const hs = this.heroes;
      const startIdx = fromStart || !this.selected ? -1 : hs.indexOf(this.selected);
      for (let i = 1; i <= hs.length; i++) {
        const u = hs[(startIdx + i + hs.length) % hs.length];
        if (u.alive && u.ap > 0) { this.select(u, true); return; }
      }
      this.select(null);
    }

    computeReach(unit) {
      return RW.findReachable(this.map, { x: unit.x, z: unit.z }, unit.ap * unit.mobility,
        (x, z) => { const u = this.unitAt(x, z); return u && u !== unit && (u.side === 'hero' || this.isVisible(x, z)); });
    }

    async moveSelected(x, z) {
      const cost = RW.costTo(this.reach, x, z);
      if (!isFinite(cost) || cost === 0) return;
      const path = RW.buildPath(this.reach, x, z);
      if (!path.length) return;
      // unsichtbare Gegner auf dem Weg blockieren: Weg dort abschneiden
      const blockIdx = path.findIndex((p) => this.unitAt(p.x, p.z));
      const real = blockIdx >= 0 ? path.slice(0, blockIdx) : path;
      if (!real.length) return;
      const unit = this.selected;
      unit.ap -= cost <= unit.mobility + 1e-6 ? 1 : 2;
      unit.hunkered = false;
      unit.shieldwall = false;
      this.busy = true;
      this.reach = null;
      this.hideMoveHelpers();
      this.updateHud();
      await this.moveUnit(unit, real);
      const seen = this.computeVisibility();
      if (this.mission.objective === 'evac' && this.map.isExit(unit.x, unit.z)) {
        A().play('evac');
        this.fx.burst('evac', unit.pos);
        this.floatText(unit.headPos, 'Entkommen!', 'heal');
        this.removeLabel(unit);
        this.stats.evacuated++;
        await unit.evac();
        this.computeVisibility();
        this.updateObjective();
        this.checkEnd();
      }
      if (seen.length) await this.activatePods(seen);
      this.busy = false;
      if (this.over) return;
      if (unit.alive && unit.ap > 0) this.select(unit, false);
      else this.selectNext();
    }

    // ---------- Markierungen ----------
    buildOverlays() {
      const s = this.scene;
      this.tilePlane = new THREE.PlaneGeometry(T * 0.96, T * 0.96).rotateX(-Math.PI / 2);
      this.matOne = basic(COL_ONE, 0.13);
      this.matTwo = basic(COL_TWO, 0.08);
      this.matEdgeOne = basic(COL_ONE, 0.95);
      this.matEdgeTwo = basic(COL_TWO, 0.95);
      this.matAoe = basic(0xff6a20, 0.45);
      this.matAoeBad = basic(0x888888, 0.3);
      this.rangeGroup = new THREE.Group();
      this.pathGroup = new THREE.Group();
      this.coverGroup = new THREE.Group();
      this.aoeGroup = new THREE.Group();
      s.add(this.rangeGroup, this.pathGroup, this.coverGroup, this.aoeGroup);
      this.cursorMat = new THREE.LineBasicMaterial({ color: 0xffffff, toneMapped: false });
      const c = 0.92;
      this.cursor = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-c, 0, -c), new THREE.Vector3(c, 0, -c), new THREE.Vector3(c, 0, c), new THREE.Vector3(-c, 0, c),
      ]), this.cursorMat);
      this.cursor.visible = false;
      s.add(this.cursor);
      const ring = (color, r1, r2) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 40).rotateX(-Math.PI / 2), basic(color, 0.9));
        m.position.y = 0.045;
        m.visible = false;
        m.renderOrder = 2;
        s.add(m);
        return m;
      };
      this.selRing = ring(0xf6efe2, 0.68, 0.86);
      this.targetRing = ring(0xff4a3a, 0.68, 0.9);
      this.destRing = ring(0xffffff, 0.35, 0.5);
      this.aimLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xff6b5a, dashSize: 0.4, gapSize: 0.25, toneMapped: false }));
      this.aimLine.visible = false;
      s.add(this.aimLine);
      this.coverFull = basic(0x6fc3ff, 0.9);
      this.coverHalf = basic(0xb8e1ff, 0.75);
    }

    clearGroup(g) {
      while (g.children.length) {
        const c = g.children[0];
        g.remove(c);
        if (c.geometry && c.geometry !== this.tilePlane) c.geometry.dispose();
      }
    }

    hideMoveHelpers() {
      this.clearGroup(this.rangeGroup);
      this.clearGroup(this.pathGroup);
      this.clearGroup(this.coverGroup);
      this.cursor.visible = false;
      this.destRing.visible = false;
    }

    // Reichweite: leichte Füllung + klarer Umriss (blau = 1 Aktion, gelb = 2)
    showRange() {
      this.clearGroup(this.rangeGroup);
      const hero = this.selected;
      if (!hero || !this.reach || this.mode !== 'move') return;
      const map = this.map;
      const cls = new Map();
      this.reach.dist.forEach((d, k) => cls.set(k, d <= hero.mobility + 1e-6 ? 1 : 2));
      const segs = { 1: [], 2: [] };
      cls.forEach((c, k) => {
        const x = k % map.w;
        const z = Math.floor(k / map.w);
        if (k !== hero.z * map.w + hero.x) {
          const tile = new THREE.Mesh(this.tilePlane, c === 1 ? this.matOne : this.matTwo);
          tile.position.copy(map.toWorld(x, z, 0.03));
          this.rangeGroup.add(tile);
        }
        const p = map.toWorld(x, z);
        const h = T / 2 - 0.06;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
          const nk = (z + dz) * map.w + (x + dx);
          const inside = map.inside(x + dx, z + dz) && cls.has(nk);
          const other = inside ? cls.get(nk) : 0;
          if (c === 1 && other >= 1 && other !== 2) return;
          if (c === 2 && other >= 1) return;
          const a = dx ? { x: p.x + dx * h, z: p.z - h } : { x: p.x - h, z: p.z + dz * h };
          const b = dx ? { x: p.x + dx * h, z: p.z + h } : { x: p.x + h, z: p.z + dz * h };
          segs[c].push([a, b]);
        });
      });
      if (segs[1].length) this.rangeGroup.add(new THREE.Mesh(ribbonGeometry(segs[1], 0.1, 0.06), this.matEdgeOne));
      if (segs[2].length) this.rangeGroup.add(new THREE.Mesh(ribbonGeometry(segs[2], 0.1, 0.055), this.matEdgeTwo));
    }

    updateHover() {
      this.clearGroup(this.pathGroup);
      this.clearGroup(this.coverGroup);
      this.destRing.visible = false;
      const tip = $('cursor-tip');
      if (this.mode === 'aoe') { this.updateAoe(); }
      this.marks.clear();
      if (!this.hoverTile || this.busy || this.phase !== 'player' || this.over || this.isTargetMode()) {
        this.cursor.visible = false;
        tip.classList.remove('show');
        return;
      }
      const { x, z } = this.hoverTile;
      this.cursor.visible = true;
      this.cursor.position.copy(this.map.toWorld(x, z, 0.07));
      const t = this.map.type(x, z);
      const unit = this.unitAt(x, z);
      const visibleUnit = unit && (unit.side === 'hero' || this.isVisible(x, z)) ? unit : null;
      let title = t.name;
      let line = t.cover === 2 ? 'Volle Deckung' : t.cover === 1 ? 'Halbe Deckung' : '';
      let cls = '';
      const hero = this.selected;
      if (this.mode === 'aoe') {
        this.cursorMat.color.setHex(this.aoeValid(this.hoverTile) ? 0xff8a40 : 0x888888);
        tip.classList.remove('show');
        return;
      }
      const cost = this.reach ? RW.costTo(this.reach, x, z) : Infinity;
      if (visibleUnit && visibleUnit.side === 'enemy') {
        title = visibleUnit.name;
        line = visibleUnit.hp + ' / ' + visibleUnit.maxHp + ' LP';
        cls = 'enemy';
        if (hero && hero.ap > 0) {
          const hc = RW.hitChance(this.map, hero, visibleUnit);
          line += hc.ok ? ' · Treffer ' + hc.chance + '% · Klick = Angriff' : ' · ' + hc.reason;
          this.cursorMat.color.setHex(hc.ok ? COL_BAD : 0x888888);
        } else this.cursorMat.color.setHex(COL_BAD);
      } else if (visibleUnit) {
        title = visibleUnit.name;
        line = visibleUnit.info.label + ' · ' + visibleUnit.hp + ' / ' + visibleUnit.maxHp + ' LP';
        cls = 'hero';
        this.cursorMat.color.setHex(0xf6efe2);
      } else if (hero && isFinite(cost) && cost > 0) {
        const one = cost <= hero.mobility + 1e-6;
        const color = one ? COL_ONE : COL_TWO;
        this.cursorMat.color.setHex(color);
        title = one ? 'Bewegen · 1 Aktion' : 'Spurten · 2 Aktionen';
        const bc = RW.bestCover(this.map, x, z);
        line = bc === 2 ? 'Volle Deckung möglich' : bc === 1 ? 'Halbe Deckung möglich' : 'Keine Deckung';
        if (this.mission.objective === 'evac' && this.map.isExit(x, z)) line = 'Runenkreis – Held entkommt';
        this.drawPath(RW.buildPath(this.reach, x, z), color);
        this.drawCover(x, z);
        // Wer flankiert wen von diesem Feld aus?
        const tile = { x, z };
        const proxy = { x, z, attack: hero.attack, aimBonus: hero.aimBonus, critBonus: hero.critBonus };
        let flanks = 0;
        let exposed = 0;
        this.enemies.filter((e) => e.alive && this.isVisible(e.x, e.z)).forEach((e) => {
          const m = [];
          const hc = RW.hitChance(this.map, proxy, e);
          if (hc.ok && hc.flanked) { m.push('target'); flanks++; }
          if (RW.distance(e, tile) <= RW.SIGHT && RW.coverAgainst(this.map, tile, e) === 0 && RW.lineOfSight(this.map, e, tile)) { m.push('eye'); exposed++; }
          if (m.length) this.marks.set(e, m);
        });
        if (flanks) line += ' · flankiert ' + flanks;
        if (exposed) line += ' · ungedeckt vor ' + exposed;
        this.destRing.visible = true;
        this.destRing.material.color.setHex(color);
        this.destRing.position.copy(this.map.toWorld(x, z, 0.06));
      } else if (hero && !this.map.walkable(x, z)) {
        this.cursorMat.color.setHex(COL_BAD);
      } else {
        this.cursorMat.color.setHex(0xffffff);
      }
      $('tip-title').textContent = title;
      $('tip-line').textContent = line;
      tip.className = 'show ' + cls;
    }

    drawPath(path, color) {
      const pts = [this.selected.pos.clone()];
      path.forEach((p) => pts.push(this.map.toWorld(p.x, p.z)));
      const segs = [];
      for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
      this.pathGroup.add(new THREE.Mesh(ribbonGeometry(segs, 0.14, 0.09), basic(color, 0.95)));
    }

    drawCover(x, z) {
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
        const c = this.map.cover(x + dx, z + dz);
        if (!c) return;
        const h = c === 2 ? 1.0 : 0.55;
        const g = new THREE.Group();
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.85, h, 0.05), c === 2 ? this.coverFull : this.coverHalf);
        shield.position.y = 0.2 + h / 2;
        g.add(shield);
        const p = this.map.toWorld(x, z);
        g.position.set(p.x + dx * (T / 2 - 0.2), 0, p.z + dz * (T / 2 - 0.2));
        if (dx !== 0) g.rotation.y = Math.PI / 2;
        this.coverGroup.add(g);
      });
    }

    // ---------- HUD ----------
    buildHud() {
      $('unit-cards').textContent = '';
      this.cards = this.heroes.map((u) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'unit-card';
        const hex = '#' + u.info.color.toString(16).padStart(6, '0');
        card.innerHTML = '<div class="portrait" style="--c:' + hex + '">' + RW.icon(u.info.icon, 26) + '</div>' +
          '<div class="uc-body"><div class="uc-name"></div><div class="uc-cls"></div><div class="uc-hp"></div>' +
          '<div class="uc-foot"><div class="uc-ap"><span></span><span></span></div><div class="uc-status"></div></div></div>';
        card.querySelector('.uc-name').textContent = u.name;
        if (u.rank) card.querySelector('.portrait').insertAdjacentHTML('beforeend', '<span class="rank-badge">' + RW.icon(u.rank === 1 ? 'rank1' : 'rank2', 14) + '</span>');
        card.querySelector('.uc-cls').textContent = u.info.label;
        const hp = card.querySelector('.uc-hp');
        for (let i = 0; i < u.maxHp; i++) hp.appendChild(document.createElement('span'));
        card.addEventListener('click', () => { if (!this.busy && u.alive && this.phase === 'player') this.select(u, true); });
        $('unit-cards').appendChild(card);
        return { u, card };
      });
      $('obj-title').textContent = this.mission.name;
      $('obj-text').textContent = this.mission.objectiveText;
    }

    updateObjective() {
      const obj = this.mission.objective;
      const alive = this.enemies.filter((e) => e.alive);
      let txt = '';
      if (obj === 'eliminate') txt = alive.length + (alive.length === 1 ? ' Feind übrig' : ' Feinde übrig');
      if (obj === 'boss') {
        const boss = this.enemies.find((e) => e.alive && e.info.boss);
        const nm = this.mission.bossName || 'Der Nekromant';
        txt = boss ? nm + ' lebt · ' + boss.hp + ' / ' + boss.maxHp + ' LP' : nm + ' ist besiegt';
      }
      if (obj === 'survive') {
        const left = Math.max(0, this.mission.survive - this.turn + 1);
        txt = 'Runde ' + Math.min(this.turn, this.mission.survive) + ' von ' + this.mission.survive + ' · ' + alive.length + ' Feinde auf dem Feld';
        if (left === 1) txt += ' · letzte Runde!';
      }
      if (obj === 'evac') {
        txt = 'Entkommen: ' + this.stats.evacuated + ' von ' + (this.livingHeroes().length + this.stats.evacuated);
        const rf = this.mission.reinforcements;
        if (rf && this.waves < rf.waves) {
          const n = rf.every - (this.turn % rf.every);
          txt += ' · Verfolger in ' + (n === rf.every ? rf.every : n) + (n === 1 ? ' Runde' : ' Runden');
        }
      }
      $('obj-progress').textContent = txt;
    }

    updateHud() {
      $('turn-num').textContent = 'Runde ' + Math.max(1, this.turn);
      const pl = this.phase === 'player';
      $('turn-phase').textContent = this.over ? '' : pl ? 'Euer Zug' : 'Feindlicher Zug';
      $('turn').className = pl ? 'player' : 'enemy';
      this.cards.forEach(({ u, card }) => {
        card.classList.toggle('selected', u === this.selected);
        card.classList.toggle('done', u.alive && u.ap === 0);
        card.classList.toggle('fallen', u.dead);
        card.classList.toggle('escaped', u.evacuated);
        card.querySelectorAll('.uc-hp span').forEach((s, i) => s.classList.toggle('on', i < u.hp));
        card.querySelectorAll('.uc-ap span').forEach((s, i) => s.classList.toggle('on', i < u.ap));
        const st = [];
        if (u.dead) st.push('<em>Gefallen</em>');
        else if (u.evacuated) st.push('<em>Entkommen</em>');
        else {
          if (u.overwatch) st.push(RW.icon('eye', 15));
          if (u.shieldwall) st.push(RW.icon('shield', 15));
          if (u.hunkered) st.push(RW.icon('hunker', 15));
          if (u.shield) st.push(RW.icon('ward', 15));
        }
        card.querySelector('.uc-status').innerHTML = st.join('');
      });
      const allDone = this.livingHeroes().every((u) => u.ap === 0);
      $('end-turn').classList.toggle('pulse', allDone && pl && !this.busy && !this.over);
      $('end-turn').disabled = !pl || this.busy || this.over;
      this.buildAbilityBar();
      let hint = '';
      if (this.hintFlash) hint = this.hintFlash;
      else if (!pl || this.over) hint = '';
      else if (this.mode === 'heal' || this.mode === 'ward') hint = 'Enter oder Klick auf den Verbündeten · Esc bricht ab';
      else if (this.isTargetMode()) hint = 'Enter oder Klick auf das Ziel · Tab wechselt · Esc bricht ab';
      else if (this.mode === 'aoe') hint = 'Zielfeld anklicken · Esc bricht ab';
      else if (allDone) hint = 'Alle Helden haben gehandelt – Runde beenden';
      else if (this.selected) hint = 'Feld anklicken zum Bewegen · Gegner anklicken zum Angreifen';
      $('hint').textContent = hint;
    }

    buildAbilityBar() {
      const bar = $('ability-bar');
      const hero = this.selected;
      const show = hero && hero.alive && this.phase === 'player' && !this.busy && !this.over;
      bar.classList.toggle('show', !!show);
      if (!show) { bar.textContent = ''; this.barKey = ''; return; }
      const states = hero.abilities.map((k) => this.abilityState(hero, k));
      const key = hero.name + this.mode + states.map((s) => s.ok + s.cd).join() + hero.ap;
      if (key === this.barKey) return;
      this.barKey = key;
      bar.textContent = '';
      states.forEach((s, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ability' + (s.ok ? '' : ' off') + (s.key === this.mode || (s.key === 'fireball' && this.mode === 'aoe') ? ' active' : '') + (RW.ABILITIES[s.key].promo ? ' promo' : '');
        b.innerHTML = RW.icon(s.icon, 26) + '<kbd>' + (i + 1) + '</kbd>' + (s.cd > 0 ? '<span class="cd">' + s.cd + '</span>' : '');
        b.addEventListener('click', () => this.useAbility(s.key));
        b.addEventListener('mouseenter', () => this.showTooltip(b, s));
        b.addEventListener('mouseleave', () => $('tooltip').classList.remove('show'));
        bar.appendChild(b);
      });
      const label = document.createElement('div');
      label.className = 'ab-label';
      label.textContent = hero.name + ' · ' + hero.ap + (hero.ap === 1 ? ' Aktion' : ' Aktionen');
      bar.prepend(label);
    }

    showTooltip(el, s) {
      const tt = $('tooltip');
      tt.querySelector('.tt-name').textContent = s.name;
      tt.querySelector('.tt-cost').textContent = s.cost;
      tt.querySelector('.tt-desc').textContent = s.desc;
      tt.querySelector('.tt-why').textContent = s.ok ? '' : s.why;
      const r = el.getBoundingClientRect();
      tt.classList.add('show');
      tt.style.left = Math.max(8, Math.min(window.innerWidth - tt.offsetWidth - 8, r.left + r.width / 2 - tt.offsetWidth / 2)) + 'px';
      tt.style.top = (r.top - tt.offsetHeight - 10) + 'px';
    }

    showPanel(p) {
      const panel = $('target-panel');
      panel.classList.toggle('danger', !!p.danger);
      $('tp-title').textContent = p.title;
      $('tp-big').textContent = p.big;
      $('tp-sub').textContent = p.sub;
      const side = $('tp-side');
      side.textContent = '';
      p.side.forEach((s) => { const d = document.createElement('div'); d.textContent = s; side.appendChild(d); });
      const list = $('tp-list');
      list.textContent = '';
      p.parts.forEach((part) => {
        const li = document.createElement('li');
        const a = document.createElement('span');
        a.textContent = part.label;
        const b = document.createElement('span');
        b.textContent = typeof part.value === 'number' && !part.base && part.value > 0 ? '+' + part.value : String(part.value);
        b.className = part.warn || (typeof part.value === 'number' && part.value < 0) ? 'neg' : 'pos';
        li.append(a, b);
        list.appendChild(li);
      });
      $('tp-count').textContent = p.count || '';
      $('tp-confirm').textContent = p.confirm;
      $('tp-confirm').style.display = p.noConfirm ? 'none' : '';
      panel.classList.add('show');
    }

    flashHint(text) {
      this.hintFlash = text;
      this.updateHud();
      clearTimeout(this.hintTimer);
      this.hintTimer = setTimeout(() => { this.hintFlash = ''; this.updateHud(); }, 2000);
    }

    banner(title, sub, kind) {
      const b = $('banner');
      b.className = '';
      void b.offsetWidth;
      b.querySelector('.b-title').textContent = title;
      b.querySelector('.b-sub').textContent = sub || '';
      b.className = 'show ' + (kind || '');
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => { b.className = ''; }, 1900);
    }

    // ---------- Lebensbalken und schwebende Texte ----------
    labelFor(u) {
      if (this.labels.has(u)) return this.labels.get(u);
      const el = document.createElement('div');
      el.className = 'bar ' + u.side + (u.info.boss ? ' boss' : '');
      const status = document.createElement('div');
      status.className = 'bar-status';
      const pipsWrap = document.createElement('div');
      pipsWrap.className = 'pips';
      const pips = [];
      for (let i = 0; i < u.maxHp; i++) {
        const p = document.createElement('span');
        pipsWrap.appendChild(p);
        pips.push(p);
      }
      el.append(status, pipsWrap);
      $('labels').appendChild(el);
      const l = { el, pips, status, hp: -1, st: '' };
      this.labels.set(u, l);
      return l;
    }

    removeLabel(u) {
      const l = this.labels.get(u);
      if (l) { l.el.remove(); this.labels.delete(u); }
    }

    toScreen(v) {
      const p = v.clone().project(this.camera);
      return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight, ok: p.z < 1 };
    }

    updateLabels() {
      const units = this.heroes.filter((h) => h.alive).concat(this.enemies.filter((e) => e.alive));
      units.forEach((u) => {
        const l = this.labelFor(u);
        if (l.hp !== u.hp || l.pips.length !== u.maxHp) {
          l.pips.forEach((p, i) => p.classList.toggle('on', i < u.hp));
          l.hp = u.hp;
        }
        const mk = this.marks.get(u) || [];
        const st = (u.overwatch ? 'eye ' : '') + (u.shieldwall ? 'shield ' : '') + (u.hunkered ? 'hunker ' : '') + (u.shield ? 'ward ' : '') + (u.rally ? 'rally ' : '') + mk.map((m) => 'mk-' + m).join(' ');
        if (st !== l.st) {
          l.st = st;
          l.status.innerHTML = st.trim() ? st.trim().split(' ').map((k) => {
            if (k === 'mk-target') return '<i class="mk flank">' + RW.icon('target', 16) + '</i>';
            if (k === 'mk-eye') return '<i class="mk danger">' + RW.icon('eye', 16) + '</i>';
            if (k === 'rally') return '<i class="mk rally">' + RW.icon('flag', 14) + '</i>';
            return RW.icon(k, 14);
          }).join('') : '';
        }
        if (u.shield !== l.shield) {
          l.shield = u.shield;
          l.el.classList.toggle('shielded', u.shield > 0);
          l.el.dataset.shield = u.shield > 0 ? '+' + u.shield : '';
        }
        const s = this.toScreen(u.headPos);
        const show = s.ok && u.root.visible;
        l.el.style.display = show ? '' : 'none';
        if (show) l.el.style.transform = 'translate(' + Math.round(s.x - l.el.offsetWidth / 2) + 'px,' + Math.round(s.y) + 'px)';
      });
    }

    floatText(worldPos, text, kind) {
      const el = document.createElement('div');
      el.className = 'float ' + kind;
      el.textContent = text;
      $('labels').appendChild(el);
      this.floats.push({ el, pos: worldPos.clone(), t: 0 });
    }

    updateFloats(dt) {
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const f = this.floats[i];
        f.t += dt;
        const s = this.toScreen(f.pos);
        const k = Math.min(1, f.t / 0.25);
        f.el.style.transform = 'translate(' + Math.round(s.x - f.el.offsetWidth / 2) + 'px,' + Math.round(s.y - 24 - f.t * 34) + 'px) scale(' + (0.6 + 0.4 * k) + ')';
        f.el.style.opacity = String(Math.max(0, 1 - Math.max(0, f.t - 1.1) / 0.6));
        if (f.t > 1.7) { f.el.remove(); this.floats.splice(i, 1); }
      }
    }

    // ---------- Eingabe ----------
    bindInput() {
      const canvas = this.app.canvas;
      const raycaster = new THREE.Raycaster();
      const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const mouse = new THREE.Vector2();
      const hit = new THREE.Vector3();
      this.keys = {};
      let drag = null;

      const pick = (cx, cy) => {
        const rect = canvas.getBoundingClientRect();
        mouse.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(mouse, this.camera);
        const units = this.heroes.filter((h) => h.alive).concat(this.enemies.filter((e) => e.alive && e.root.visible));
        const hits = raycaster.intersectObjects(units.map((u) => u.mesh), true);
        if (hits.length) {
          const u = units.find((un) => { for (let o = hits[0].object; o; o = o.parent) if (o === un.mesh) return true; return false; });
          if (u) return { x: u.x, z: u.z };
        }
        if (!raycaster.ray.intersectPlane(ground, hit)) return null;
        return this.map.toTile(hit);
      };

      const tip = $('cursor-tip');
      this.h = {
        down: (e) => {
          canvas.focus();
          drag = { x: e.clientX, y: e.clientY, button: e.button, moved: false };
        },
        move: (e) => {
          if (drag) {
            const dx = e.clientX - drag.x;
            const dy = e.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
            if (drag.moved) {
              const f = this.rig.dist * 0.0022;
              this.rig.pan(-dx * f, dy * f);
              drag.x = e.clientX;
              drag.y = e.clientY;
            }
          }
          tip.style.transform = 'translate(' + (e.clientX + 18) + 'px,' + (e.clientY + 14) + 'px)';
          if (e.target !== canvas) { tip.classList.remove('show'); return; }
          const t = pick(e.clientX, e.clientY);
          const changed = (t && this.hoverTile) ? (t.x !== this.hoverTile.x || t.z !== this.hoverTile.z) : t !== this.hoverTile;
          if (changed) { this.hoverTile = t; this.updateHover(); }
        },
        up: (e) => {
          const d = drag;
          drag = null;
          if (!d || d.moved || e.target !== canvas || this.busy || this.over || this.phase !== 'player') return;
          if (d.button === 2) { if (this.mode !== 'move') { this.cancelMode(); A().play('click'); } return; }
          if (d.button !== 0) return;
          const t = pick(e.clientX, e.clientY);
          if (!t) return;
          this.clickTile(t);
        },
        wheel: (e) => { e.preventDefault(); this.rig.zoom(Math.sign(e.deltaY) * 3); },
        ctx: (e) => e.preventDefault(),
        keydown: (e) => this.onKey(e),
        keyup: (e) => { this.keys[e.key.toLowerCase()] = false; },
        blur: () => { this.keys = {}; },
        endTurn: () => this.endTurn(),
        confirm: () => this.confirmTarget(),
        cancel: () => { this.cancelMode(); A().play('click'); },
      };
      canvas.addEventListener('pointerdown', this.h.down);
      window.addEventListener('pointermove', this.h.move);
      window.addEventListener('pointerup', this.h.up);
      canvas.addEventListener('wheel', this.h.wheel, { passive: false });
      canvas.addEventListener('contextmenu', this.h.ctx);
      window.addEventListener('keydown', this.h.keydown);
      window.addEventListener('keyup', this.h.keyup);
      window.addEventListener('blur', this.h.blur);
      $('end-turn').addEventListener('click', this.h.endTurn);
      $('tp-confirm').addEventListener('click', this.h.confirm);
      $('tp-cancel').addEventListener('click', this.h.cancel);
    }

    clickTile(t) {
      const unit = this.unitAt(t.x, t.z);
      const seenUnit = unit && (unit.side === 'hero' || this.isVisible(t.x, t.z)) ? unit : null;
      if (this.isTargetMode()) {
        const idx = seenUnit ? this.targeting.list.findIndex((x) => x.unit === seenUnit) : -1;
        if (idx >= 0) {
          if (idx === this.targeting.idx) this.confirmTarget();
          else { this.targeting.idx = idx; this.showTarget(); }
        }
        return;
      }
      if (this.mode === 'aoe') { this.castFireball(t); return; }
      if (seenUnit && seenUnit.side === 'hero') { this.select(seenUnit, true); return; }
      if (seenUnit && seenUnit.side === 'enemy') {
        const hero = this.selected;
        if (hero && hero.ap > 0) {
          const hc = RW.hitChance(this.map, hero, seenUnit);
          if (hc.ok) { A().play('click'); this.enterTarget('attack', this.attackTargets(hero), seenUnit); }
          else { this.flashHint(hc.reason); A().play('error'); }
        }
        return;
      }
      if (this.selected && this.reach) this.moveSelected(t.x, t.z);
    }

    onKey(e) {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (this.app.paused) return;
      if (k === 'escape') {
        if (this.mode !== 'move') { this.cancelMode(); A().play('click'); }
        else this.app.pause();
        return;
      }
      if (this.over) return;
      if (k === 'q') this.rig.rotate(-1);
      else if (k === 'e') this.rig.rotate(1);
      else if (k === 'tab') {
        e.preventDefault();
        if (this.isTargetMode()) this.cycleTarget(e.shiftKey ? -1 : 1);
        else if (!this.busy && this.phase === 'player') this.selectNext();
      } else if (k === 'enter') {
        if (this.isTargetMode()) this.confirmTarget();
        else this.endTurn();
      } else if (k === ' ') {
        e.preventDefault();
        if (this.selected) this.rig.focus(this.selected.pos);
      } else if (/^[1-5]$/.test(k) && this.selected && this.phase === 'player' && !this.busy) {
        const key = this.selected.abilities[Number(k) - 1];
        if (!key) return;
        if (key === this.mode) this.confirmTarget();
        else this.useAbility(key);
      } else if (k.startsWith('arrow')) e.preventDefault();
    }

    // ---------- Schleife ----------
    update(dt, time) {
      const panSpeed = 20 * (this.rig.dist / 28) * dt;
      let px = 0;
      let pz = 0;
      const k = this.keys;
      if (k.a || k.arrowleft) px -= 1;
      if (k.d || k.arrowright) px += 1;
      if (k.w || k.arrowup) pz += 1;
      if (k.s || k.arrowdown) pz -= 1;
      if (px || pz) this.rig.pan(px * panSpeed, pz * panSpeed);

      this.heroes.forEach((u) => u.update(dt, time));
      this.enemies.forEach((u) => u.update(dt, time));
      if (this.busy && this.selected && this.selected.moving) this.rig.focus(this.selected.pos);

      const pl = this.world.projLight;
      pl.intensity = 0;
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.t += dt;
        const kk = Math.min(1, p.t / p.dur);
        p.mesh.position.lerpVectors(p.from, p.to, kk);
        p.mesh.position.y += Math.sin(kk * Math.PI) * p.arc;
        const ahead = p.from.clone().lerp(p.to, Math.min(1, kk + 0.05));
        ahead.y += Math.sin(Math.min(1, kk + 0.05) * Math.PI) * p.arc;
        p.mesh.lookAt(ahead);
        this.fx.trail(p.kind, p.mesh.position);
        if (p.mesh.userData.lightColor) {
          pl.color.setHex(p.mesh.userData.lightColor);
          pl.intensity = p.kind === 'fireball' ? 14 : 6;
          pl.position.copy(p.mesh.position);
        }
        if (kk >= 1) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          p.done();
        }
      }

      const sel = this.selected;
      this.selRing.visible = !!sel && this.phase === 'player';
      if (sel) {
        this.selRing.position.x = sel.pos.x;
        this.selRing.position.z = sel.pos.z;
        this.selRing.material.opacity = 0.65 + Math.sin(time * 4) * 0.25;
        this.selRing.scale.setScalar(1 + Math.sin(time * 4) * 0.03);
      }
      if (this.targetRing.visible) this.targetRing.material.opacity = 0.6 + Math.sin(time * 6) * 0.3;
      this.map.grid.material.opacity = this.phase === 'player' && sel ? 0.08 : 0.0;

      this.world.update(dt, time, this.camera);
      this.rig.update(dt);
      this.updateLabels();
      this.updateFloats(dt);
    }

    destroy() {
      const canvas = this.app.canvas;
      canvas.removeEventListener('pointerdown', this.h.down);
      window.removeEventListener('pointermove', this.h.move);
      window.removeEventListener('pointerup', this.h.up);
      canvas.removeEventListener('wheel', this.h.wheel);
      canvas.removeEventListener('contextmenu', this.h.ctx);
      window.removeEventListener('keydown', this.h.keydown);
      window.removeEventListener('keyup', this.h.keyup);
      window.removeEventListener('blur', this.h.blur);
      $('end-turn').removeEventListener('click', this.h.endTurn);
      $('tp-confirm').removeEventListener('click', this.h.confirm);
      $('tp-cancel').removeEventListener('click', this.h.cancel);
      clearTimeout(this.hintTimer);
      clearTimeout(this.bannerTimer);
      this.over = true;
      $('labels').textContent = '';
      $('target-panel').classList.remove('show');
      $('cursor-tip').classList.remove('show');
      $('tooltip').classList.remove('show');
      $('banner').className = '';
    }
  };
})();
