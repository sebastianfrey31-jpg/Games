// Runenwacht – Eine laufende Mission: Züge, Eingabe, Fähigkeiten, KI-Ablauf, Ziele
(function () {
  const T = RW.TILE;
  const COL_ONE = 0x9cc8ff;
  const COL_TWO = 0xe0a040;
  const COL_BAD = 0xff5a48;
  const $ = (id) => document.getElementById(id);
  const A = () => RW.Audio;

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
    // mission: Missionsobjekt, squad: Helden-Datensätze aus der Kampagne
    constructor(app, mission, squad) {
      this.app = app;
      this.mission = mission;
      this.settings = app.settings;
      this.diff = RW.DIFFICULTY[app.settings.difficulty];
      this.camera = app.camera;
      this.world = new RW.World(this.mission, app.settings);
      this.scene = this.world.scene;
      this.map = this.world.map;
      this.fx = this.world.fx;
      this.map.activateFow(true);
      this.rig = new RW.CameraRig(this.camera, this.map);

      this.heroes = squad.map((r, i) => {
        const s = this.map.spawns[i];
        const u = new RW.Unit({ id: r.id, name: r.name, cls: r.cls, rank: r.rank, stats: RW.heroStats(r) }, this.map, this.scene, s.x, s.z, 'hero');
        u.perkKeys = (r.perks || []).filter(Boolean);
        return u;
      });
      this.npcs = (this.mission.npcs || []).map((n) => {
        const u = new RW.Unit({ cls: n.cls }, this.map, this.scene, n.x, n.z, 'npc');
        u.ap = 0;
        if (n.cls === 'villager') u.mesh.rotation.y = Math.random() * 6;
        return u;
      });
      if (this.mission.artifact) this.map.addArtifact(this.mission.artifact.x, this.mission.artifact.z);
      this.concealed = !!this.mission.stealth;
      this.heroKills = {};
      this.marks = new Map();
      this.enemies = [];
      this.mission.pods.forEach((pod, pi) => pod.forEach((e) => this.spawnEnemy(e.cls, e.x, e.z, pi, false)));
      this.corpses = [];
      this.projectiles = [];
      this.stats = { kills: 0, lost: 0, turns: 0, evacuated: 0, rescued: 0 };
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
      const th = this.mission.threat || 1;
      const e = new RW.Unit({ cls, pod, hpBonus: th >= 4 ? 1 : 0, aimBonus: th >= 5 ? 5 : 0 }, this.map, this.scene, x, z, 'enemy', this.diff);
      e.active = !!active;
      if (this.settings.fastEnemy) e.speedMul = 1.8;
      e.setVisible(false);
      if (e.info.raise) e.cooldowns.raise = 1;
      if (e.info.breath || e.info.frost) e.cooldowns.special = 1;
      this.enemies.push(e);
      return e;
    }

    livingHeroes() { return this.heroes.filter((h) => h.alive); }
    livingSquad() { return this.heroes.filter((h) => h.alive && !h.summoned); }
    // Wen Gegner angreifen dürfen: Helden (nicht verborgen) und der Wagen
    enemyTargets() { return this.heroes.filter((h) => h.alive && !h.hidden).concat(this.npcs.filter((n) => n.alive && n.cls === 'wagon')); }

    wait(ms) { return RW.wait(this.phase === 'enemy' && this.settings.fastEnemy ? ms * 0.45 : ms); }


    // Tipps nur in der ersten Mission und nur einmal
    tip(key, text) {
      if (this.mission.id !== 'dorf' || this.app.tips.has(key)) return;
      this.app.tips.add(key);
      const box = $('tipbox');
      box.querySelector('.tip-text').textContent = text;
      box.classList.add('show');
    }

    // Schaden mit Schild verrechnen
    dealDamage(u, dmg) {
      if (dmg > 0 && u.dmgReduce) dmg = Math.max(1, dmg - u.dmgReduce);
      const absorbed = Math.min(u.shield || 0, dmg);
      u.shield -= absorbed;
      u.hp = Math.max(0, u.hp - (dmg - absorbed));
      if (absorbed) this.fx.burst('shield', u.pos);
      return { absorbed, taken: dmg - absorbed };
    }

    unitAt(x, z) {
      return this.heroes.find((u) => u.alive && u.x === x && u.z === z) ||
        this.enemies.find((u) => u.alive && u.x === x && u.z === z) ||
        this.npcs.find((u) => u.alive && u.x === x && u.z === z) || null;
    }

    isVisible(x, z) { return this.vis[z * this.map.w + x] > 0.5; }

    // ---------- Sicht und Nebel ----------
    computeVisibility(instant) {
      const map = this.map;
      const vis = this.vis;
      vis.fill(0);
      const heroes = this.livingHeroes().concat(this.npcs.filter((n) => n.alive && n.cls === 'wagon'));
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
        if (seen && !e.active && !this.concealed) newlySeen.push(e);
      });
      this.showDetection();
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
      const subs = { necromancer: 'Tötet ihn, dann zerfallen seine Diener', warchief: 'Orks in seiner Nähe kämpfen besser',
        dragon: 'Sein Feueratem trifft einen ganzen Bereich', lich: 'Fällt er, zerfallen alle Untoten' };
      this.banner(boss ? boss.name + '!' : 'Feind gesichtet!', boss ? subs[boss.cls] || '' : units.length + ' Gegner werden aktiv', 'enemy');
      const c = units.reduce((a, u) => a.add(u.pos), new THREE.Vector3()).multiplyScalar(1 / units.length);
      this.rig.focus(c);
      await this.wait(700);
      for (const e of units) {
        if (!e.alive || this.over) continue;
        const path = e.mobility > 0 ? RW.AI.scamper(this, e) : null;
        if (path && path.length) await this.moveUnit(e, path);
      }
      await this.wait(300);
      this.updateObjective();
    }

    // ---------- Zugablauf ----------
    startPlayerTurn(first) {
      this.turn++;
      this.stats.turns = this.turn;
      this.phase = 'player';
      if (!first) this.map.tickHazards();
      this.livingHeroes().forEach((h) => {
        h.ap = 2;
        h.hunkered = false;
        h.shieldwall = false;
        h.overwatch = false;
        h.shield = 0;
        Object.keys(h.cooldowns).forEach((k) => { if (h.cooldowns[k] > 0) h.cooldowns[k]--; });
        if (h.has('stun')) { h.ap = 0; this.floatText(h.headPos, 'Betäubt', 'info'); }
      });
      if (this.mission.objective === 'survive' && this.turn > this.mission.survive) {
        this.updateObjective();
        this.win = true;
        this.checkEnd();
        return;
      }
      if (first) {
        this.banner(this.mission.name, this.concealed ? 'Verborgen – ' + this.mission.objectiveText : this.mission.objectiveText, 'player');
        setTimeout(() => this.tip('move', 'Willkommen, Kommandant! Wähle einen Helden und klicke ein Feld: blau umrandet kostet 1 Aktion, gelb 2. Mit Q/E drehst du die Kamera.'), 1800);
        if (this.concealed) setTimeout(() => this.flashHint('Ihr seid verborgen: Gegner bemerken euch erst, wenn ihr rote Felder betretet oder angreift.'), 2400);
      } else if (this.turn === 2 && this.mission.id === 'dorf' && !this.app.tips.has('overwatch')) {
        this.tip('overwatch', 'Tipp: „Wache“ (Auge) lässt einen Helden im feindlichen Zug auf heranstürmende Gegner schießen. Abducken verdoppelt die Deckung.');
      } else { this.banner('Euer Zug', 'Runde ' + this.turn, 'player'); A().play('turnPlayer'); }
      this.computeVisibility();
      this.updateObjective();
      this.selectNext(true);
    }

    endTurn() {
      if (this.busy || this.phase !== 'player' || this.over) return;
      A().play('click');
      this.cancelMode(true);
      this.select(null);
      this.phase = 'enemy';
      this.clearGroup(this.detectGroup);
      this.runEnemyTurn();
    }

    async runEnemyTurn() {
      this.busy = true;
      this.updateHud();
      await this.endTick(this.livingHeroes().concat(this.npcs.filter((n) => n.alive)));
      if (this.over) return;
      await this.moveWagon();
      if (this.over) return;
      this.banner('Feindlicher Zug', 'Runde ' + this.turn, 'enemy');
      A().play('turnEnemy');
      await this.wait(900);
      this.enemies.forEach((e) => { e.fresh = false; });
      await this.reinforce();
      await this.patrol();
      if (this.over) return;
      const order = this.enemies.filter((e) => e.alive && e.active && !e.fresh);
      for (const e of order) {
        if (this.over || !e.alive) continue;
        if (!this.livingSquad().length) break;
        await this.enemyAct(e);
        if (this.over) return;
        if (e.alive) await this.endTick([e]);
        await this.wait(150);
      }
      if (this.over) return;
      this.busy = false;
      this.startPlayerTurn(false);
    }

    async enemyAct(e) {
      e.ap = 2;
      const chief = this.enemies.find((c) => c.alive && c.info.rally);
      e.rally = chief && chief !== e && RW.distance(chief, e) <= 5 ? 10 : 0;
      const shown = this.isVisible(e.x, e.z);
      if (shown) { this.rig.focus(e.pos); await this.wait(300); }
      if (e.info.regen && e.hp < e.maxHp) {
        const amt = Math.min(e.info.regen, e.maxHp - e.hp);
        e.hp += amt;
        if (shown) { this.floatText(e.headPos, '+' + amt + ' LP', 'heal'); this.fx.burst('heal', e.pos); }
      }
      if (e.has('stun')) {
        if (shown) { this.floatText(e.headPos, 'Betäubt', 'info'); await this.wait(400); }
        return;
      }
      if (e.info.raise) await this.raiseDead(e);
      if (!e.alive || this.over) return;
      if (await this.enemySpecial(e)) return;
      if (!e.alive || this.over) return;
      const plan = RW.AI.decide(this, e);
      if (plan.path && plan.path.length) await this.moveUnit(e, plan.path);
      if (!e.alive || this.over) return;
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
    }

    // Besondere Fähigkeiten der Gegner. true = Zug verbraucht
    async enemySpecial(e) {
      const info = e.info;
      const targets = this.enemyTargets();
      if (info.darkShield) {
        if (e.cooldowns.shield > 0) e.cooldowns.shield--;
        else {
          const ds = info.darkShield;
          const ally = this.enemies.filter((o) => o.alive && o.active && o !== e && !o.shield && RW.distance(o, e) <= ds.range)
            .sort((a, b) => (b.info.boss ? 1 : 0) - (a.info.boss ? 1 : 0) || a.hp - b.hp)[0];
          if (ally) {
            ally.shield = ds.amount;
            e.cooldowns.shield = ds.cd;
            if (this.isVisible(ally.x, ally.z)) {
              A().play('ward');
              this.fx.burst('dark', ally.chestPos, 30);
              this.floatText(ally.headPos, 'Blutschild', 'enemy');
              await this.wait(500);
            }
          }
        }
      }
      if (info.web) {
        if (e.cooldowns.web > 0) e.cooldowns.web--;
        else if (!this.adjacentTargets(e).length) {
          const t = targets.filter((h) => h.side === 'hero' && !h.has('root') && RW.distance(h, e) <= info.web.range && RW.lineOfSight(this.map, e, h))
            .sort((a, b) => RW.distance(a, e) - RW.distance(b, e))[0];
          if (t) {
            e.cooldowns.web = info.web.cd;
            e.setVisible(true);
            e.faceTo(t.x, t.z);
            this.rig.focus(e.pos.clone().lerp(t.pos, 0.5));
            await this.wait(300);
            A().play('bite');
            await this.shoot(e.chestPos, t.chestPos, 'light', 0.3);
            this.floatText(t.headPos, 'Spinnennetz', 'enemy');
            this.addStatus(t, { root: 2 });
            await this.wait(500);
            e.setVisible(this.isVisible(e.x, e.z));
            return true;
          }
        }
      }
      const sp = info.breath || info.frost;
      if (sp) {
        if (e.cooldowns.special > 0) e.cooldowns.special--;
        else {
          let best = null;
          let bestN = 0;
          targets.forEach((h) => {
            if (RW.distance(h, e) > sp.range || !RW.lineOfSight(this.map, e, h)) return;
            const n = RW.aoeTiles(this.map, h.x, h.z, sp.radius).map((t) => this.unitAt(t.x, t.z)).filter((u) => u && u.side !== 'enemy').length;
            if (n > bestN) { bestN = n; best = h; }
          });
          if (best && (bestN >= 2 || Math.random() < 0.6)) {
            e.cooldowns.special = sp.cd;
            e.setVisible(true);
            e.faceTo(best.x, best.z);
            this.rig.focus(e.pos.clone().lerp(best.pos, 0.5));
            this.floatText(e.headPos, info.breath ? 'Feueratem!' : 'Seelenfrost!', 'enemy');
            await this.wait(500);
            const ab = info.breath
              ? { dmg: [sp.dmg, sp.dmg], radius: sp.radius, fire: 2, status: { burn: 2 }, breath: true }
              : { dmg: [sp.dmg, sp.dmg], radius: sp.radius, status: { stun: 1 }, projectile: 'frost' };
            e.recoil();
            await this.shoot(e.headPos, best.chestPos, info.breath ? 'fire' : 'frost', 1);
            await this.resolveArea({ x: best.x, z: best.z }, ab, e);
            if (e.alive) e.setVisible(this.isVisible(e.x, e.z));
            return true;
          }
        }
      }
      return false;
    }

    adjacentTargets(e) {
      return this.enemyTargets().filter((h) => Math.max(Math.abs(h.x - e.x), Math.abs(h.z - e.z)) === 1);
    }

    // Statuseffekte am Ende des eigenen Zuges: Schaden, Heilung, Dauer runterzählen
    async endTick(units) {
      const deaths = [];
      let any = false;
      for (const u of units) {
        if (!u.alive) continue;
        if (this.map.isFire(u.x, u.z) && !u.fly) u.status.burn = Math.max(u.status.burn || 0, 2);
        let dmg = 0;
        let heal = 0;
        let kind = '';
        Object.keys(u.status).forEach((k) => {
          if (!(u.status[k] > 0)) { delete u.status[k]; return; }
          const S = RW.STATUS[k];
          if (S.dot) { dmg += S.dot; kind = k; }
          if (S.heal) heal += S.heal;
          u.status[k]--;
          if (u.status[k] <= 0) delete u.status[k];
        });
        if (u.tauntBy && !u.has('taunt')) u.tauntBy = null;
        const show = u.side !== 'enemy' || this.isVisible(u.x, u.z);
        if (heal && u.hp < u.maxHp) {
          const amt = Math.min(heal, u.maxHp - u.hp);
          u.hp += amt;
          if (show) { this.floatText(u.headPos, '+' + amt + ' LP', 'heal'); this.fx.burst('heal', u.pos); }
          any = any || show;
        }
        if (dmg) {
          u.hp = Math.max(0, u.hp - dmg);
          if (show) {
            this.floatText(u.headPos, (kind === 'burn' ? 'Brennt ' : 'Gift ') + '−' + dmg, 'hit');
            u.hitReact();
            this.fx.burst(kind === 'burn' ? 'sparks' : 'poison', u.chestPos);
          }
          any = any || show;
          if (u.hp <= 0) deaths.push(u);
        }
      }
      if (any) await this.wait(550);
      for (const u of deaths) await this.kill(u, null);
    }

    // Wagen fährt 3 Felder Richtung Runenkreis
    async moveWagon() {
      const w = this.npcs.find((n) => n.alive && n.cls === 'wagon');
      if (!w || this.mission.objective !== 'escort') return;
      const reach = RW.findReachable(this.map, w, 80, (x, z) => { const u = this.unitAt(x, z); return u && u !== w; });
      let best = null;
      let bc = Infinity;
      this.map.exits.forEach((ex) => { const c = RW.costTo(reach, ex.x, ex.z); if (c < bc) { bc = c; best = ex; } });
      if (!best) { this.floatText(w.headPos, 'Weg versperrt!', 'info'); await this.wait(500); return; }
      const part = RW.buildPath(reach, best.x, best.z).slice(0, 3);
      if (!part.length) return;
      this.rig.focus(w.pos);
      await this.wait(300);
      A().play('step');
      await w.moveAlong(part);
      this.computeVisibility();
      if (this.map.isExit(w.x, w.z)) {
        this.wagonArrived = true;
        this.floatText(w.headPos, 'Am Ziel!', 'heal');
        this.checkEnd();
        return;
      }
      const seen = this.computeVisibility().concat(this.detect());
      if (seen.length) await this.activatePods([...new Set(seen)]);
    }

    // Unentdeckte Gruppen laufen Streife
    async patrol() {
      const pods = new Map();
      this.enemies.forEach((e) => {
        if (!e.alive || e.active) return;
        if (!pods.has(e.pod)) pods.set(e.pod, []);
        pods.get(e.pod).push(e);
      });
      for (const units of pods.values()) {
        if (this.over || units.some((u) => u.active)) continue;
        if (Math.random() < 0.45) continue;
        const lead = units[0];
        if (units.some((u) => u.info.boss) && Math.random() < 0.75) continue;
        const reach = RW.findReachable(this.map, lead, 4, (x, z) => !!this.unitAt(x, z), { fly: lead.fly });
        const opts = [];
        reach.dist.forEach((d, k) => { if (d >= 2) opts.push(k); });
        if (!opts.length) continue;
        const k = opts[Math.floor(Math.random() * opts.length)];
        const dx = (k % this.map.w) - lead.x;
        const dz = Math.floor(k / this.map.w) - lead.z;
        for (const u of units) {
          if (!u.alive || u.active || this.over) continue;
          const tx = u.x + dx;
          const tz = u.z + dz;
          const r = RW.findReachable(this.map, u, 5, (x, z) => { const o = this.unitAt(x, z); return o && o !== u; }, { fly: u.fly });
          let best = null;
          let bd = Infinity;
          r.dist.forEach((d, kk) => {
            const x = kk % this.map.w;
            const z = Math.floor(kk / this.map.w);
            const dd = Math.hypot(x - tx, z - tz);
            if (dd < bd) { bd = dd; best = { x, z }; }
          });
          if (!best || (best.x === u.x && best.z === u.z)) continue;
          const path = RW.buildPath(r, best.x, best.z);
          if (path.length) await this.moveUnit(u, path);
        }
        if (this.over) return;
        const seen = this.computeVisibility().concat(this.detect());
        if (seen.length) await this.activatePods([...new Set(seen)]);
      }
    }

    // ---------- Tarnung ----------
    detect() {
      const heroes = this.heroes.filter((h) => h.alive && !h.hidden).concat(this.npcs.filter((n) => n.alive && n.cls === 'wagon'));
      const out = [];
      let spotted = false;
      this.enemies.forEach((e) => {
        if (!e.alive) return;
        const r = e.active ? RW.SIGHT : RW.DETECT;
        if (!heroes.some((h) => RW.distance(h, e) <= r + 0.01 && RW.lineOfSight(this.map, e, h))) return;
        spotted = true;
        if (!e.active) out.push(e);
      });
      if (spotted && this.concealed) this.breakConcealment(null, true);
      return out;
    }

    breakConcealment(by, detected) {
      if (by && by.hidden) by.setHidden(false);
      if (!this.concealed) return;
      this.concealed = false;
      this.clearGroup(this.detectGroup);
      A().play('spotted');
      this.banner(detected ? 'Entdeckt!' : 'Hinterhalt!', detected ? 'Eure Tarnung ist aufgeflogen' : 'Die Tarnung ist gebrochen – Wachen schießen frei', 'enemy');
      this.updateHud();
    }

    // Rote Felder: dort würden unaufmerksame Gegner euch bemerken
    showDetection() {
      if (!this.detectGroup) return;
      this.clearGroup(this.detectGroup);
      if (!this.concealed || this.phase !== 'player') return;
      const done = new Set();
      this.enemies.forEach((e) => {
        if (!e.alive || e.active || !this.isVisible(e.x, e.z)) return;
        const r = RW.DETECT;
        for (let z = e.z - r; z <= e.z + r; z++) for (let x = e.x - r; x <= e.x + r; x++) {
          const k = z * this.map.w + x;
          if (done.has(k) || !this.map.walkable(x, z) || Math.hypot(x - e.x, z - e.z) > r + 0.01) continue;
          if (!RW.lineOfSight(this.map, e, { x, z })) continue;
          done.add(k);
          const m = new THREE.Mesh(this.tilePlane, this.matDetect);
          m.position.copy(this.map.toWorld(x, z, 0.04));
          this.detectGroup.add(m);
        }
      });
      this.detectTiles = done;
    }

    inDetection(x, z) { return this.concealed && this.detectTiles && this.detectTiles.has(z * this.map.w + x); }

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

    async raiseDead(n) {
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
        const e = this.spawnEnemy(n.cls === 'lich' && Math.random() < 0.4 ? 'ghost' : 'skeleton', s.x, s.z, n.pod, true);
        e.fresh = true;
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
          if (this.concealed && !unit.hidden && this.detect().length) return Promise.resolve('stop');
          return null;
        }
        const seen = this.isVisible(tile.x, tile.z);
        unit.setVisible(seen);
        if (seen) this.rig.focus(unit.pos);
        const watcher = this.livingHeroes().find((h) => h.overwatch && !h.has('stun') && RW.hitChance(this.map, h, unit, { overwatch: true }).ok);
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
    async performAttack(attacker, target, hc, ab) {
      const res = RW.rollAttack(hc);
      attacker.faceTo(target.x, target.z);
      if (attacker.side === 'hero') this.breakConcealment(attacker);
      const atk = attacker.attack;
      const cine = this.settings.actionCam && !(ab && ab.noCine) && (attacker.side === 'hero' || this.isVisible(attacker.x, attacker.z));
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
      if (res.hit && target.hp > 0) {
        const st = Object.assign({}, atk.status || {}, (ab && ab.status) || {});
        if (Object.keys(st).length) this.addStatus(target, st);
        if (ab && ab.execute && target.hp <= ab.execute) {
          target.hp = 0;
          this.floatText(target.headPos.add(new THREE.Vector3(0, 0.6, 0)), 'Todesstoß!', 'crit');
        }
      }
      if (target.side === 'enemy' && !target.active && target.hp > 0) this.pendingWake = (this.pendingWake || []).concat([target]);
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
      const burst = { bolt: 'magic', dark: 'dark', light: 'holy', frost: 'frost', thorn: 'leaves' }[kind] || 'sparks';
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
        const speed = kind === 'fireball' || kind === 'bomb' ? 16 : kind === 'arrow' || kind === 'shot' ? 32 : 24;
        this.projectiles.push({ mesh, from, to, kind, arc: arc || 0.4, t: 0, dur: Math.max(0.25, from.distanceTo(to) / speed), done: resolve });
      });
    }

    async kill(unit, by) {
      A().play('death');
      this.fx.burst('dust', unit.pos);
      if (unit.hidden) unit.setHidden(false);
      const p = unit.die();
      this.removeLabel(unit);
      if (unit.side === 'enemy') {
        this.stats.kills++;
        const killer = by && by.side === 'hero' ? (by.summoned ? by.owner : by) : null;
        if (killer && killer.id) this.heroKills[killer.id] = (this.heroKills[killer.id] || 0) + (unit.info.boss ? 3 : 1);
        this.corpses.push({ x: unit.x, z: unit.z });
        if (unit.cls === 'warchief') this.banner('Der Häuptling fällt!', 'Die Horde verliert ihren Anführer', 'player');
        if (unit.cls === 'dragon') this.banner('Vyrnax stürzt!', 'Der Drache ist besiegt', 'player');
        if (unit.info.raise) {
          this.banner(unit.cls === 'lich' ? 'Morgath zerfällt!' : 'Der Nekromant fällt!', 'Seine Diener zerfallen zu Staub', 'player');
          const undead = this.enemies.filter((e) => e.alive && e.info.undead && !e.info.boss);
          undead.forEach((e) => { e.setVisible(true); e.die(); this.removeLabel(e); this.fx.burst('rise', e.pos); });
        }
      } else if (unit.side === 'npc') {
        this.banner(unit.cls === 'wagon' ? 'Der Wagen ist zerstört!' : 'Ein Dorfbewohner ist tot', '', 'enemy');
      } else {
        if (!unit.summoned) this.stats.lost++;
        this.banner(unit.name + (unit.summoned ? ' verschwindet' : ' ist gefallen'), '', 'enemy');
        if (unit.carry) {
          unit.carry = false;
          this.map.addArtifact(unit.x, unit.z);
          this.floatText(unit.headPos, 'Artefakt fallen gelassen', 'info');
        }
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
      const living = this.livingSquad();
      const obj = this.mission.objective;
      let win = false;
      let lose = living.length === 0;
      if (obj === 'eliminate') win = this.enemies.every((e) => !e.alive);
      if (obj === 'boss') win = !this.enemies.some((e) => e.alive && e.info.boss);
      if (obj === 'evac') { win = living.length === 0 && this.stats.evacuated > 0; if (win) lose = false; }
      if (obj === 'survive') win = !!this.win && living.length > 0;
      if (obj === 'rescue') {
        const vill = this.npcs.filter((n) => n.cls === 'villager');
        win = this.stats.rescued > 0 && vill.every((n) => n.dead || n.evacuated);
        if (vill.every((n) => n.dead)) { lose = true; this.loseReason = 'Alle Gefangenen sind tot.'; }
      }
      if (obj === 'artifact') win = !!this.artifactSecured;
      if (obj === 'escort') {
        win = !!this.wagonArrived;
        if (this.npcs.some((n) => n.cls === 'wagon' && n.dead)) { lose = true; this.loseReason = 'Der Wagen wurde zerstört.'; }
      }
      if (win) lose = false;
      if (win || lose) {
        this.over = true;
        this.busy = true;
        this.select(null);
        this.clearGroup(this.detectGroup);
        if (win && obj === 'survive') this.banner('Verstärkung trifft ein!', 'Die Brücke ist gehalten', 'player');
        const result = {
          win, stats: this.stats, turns: this.turn, reason: win ? '' : this.loseReason || 'Die Truppe wurde geschlagen.',
          heroes: this.heroes.filter((h) => !h.summoned).map((h) => ({ id: h.id, name: h.name, hp: h.hp, maxHp: h.maxHp, dead: h.dead, kills: this.heroKills[h.id] || 0, items: (h.items || []).slice() })),
        };
        setTimeout(() => this.app.missionEnded(result, this), win && obj === 'survive' ? 2200 : 1500);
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
      if (this.map.isFire(unit.x, unit.z)) this.addStatus(unit, { burn: 2 });
      await this.objectiveStep(unit);
      if (!this.over) await this.afterHeroAction();
      this.busy = false;
      if (this.over) return;
      if (unit.alive && unit.ap > 0) this.select(unit, false);
      else this.selectNext();
    }

    async afterHeroAction() {
      const wake = (this.pendingWake || []).filter((e) => e.alive && !e.active);
      this.pendingWake = [];
      const seen = this.computeVisibility().concat(this.detect(), wake);
      if (seen.length) await this.activatePods([...new Set(seen)]);
    }

    // Missionsziele nach einer Bewegung: Runenkreis, Gefangene, Artefakt
    async objectiveStep(unit) {
      const obj = this.mission.objective;
      if (obj === 'evac' && this.map.isExit(unit.x, unit.z) && !unit.summoned) {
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
      if (obj === 'rescue' && !unit.summoned) {
        const free = this.npcs.filter((n) => n.alive && n.cls === 'villager' && Math.max(Math.abs(n.x - unit.x), Math.abs(n.z - unit.z)) <= 1);
        for (const n of free) {
          A().play('evac');
          this.fx.burst('evac', n.pos);
          this.floatText(n.headPos, 'Befreit!', 'heal');
          this.removeLabel(n);
          this.stats.rescued++;
          await n.evac();
        }
        if (free.length) { this.updateObjective(); this.checkEnd(); }
      }
      if (obj === 'artifact' && !unit.summoned) {
        const a = this.map.artifact;
        if (a && Math.max(Math.abs(a.x - unit.x), Math.abs(a.z - unit.z)) <= 1) {
          this.map.removeArtifact();
          unit.carry = true;
          A().play('ward');
          this.fx.burst('magic', unit.chestPos, 40);
          this.floatText(unit.headPos, 'Artefakt genommen!', 'heal');
          this.banner('Das Siegel ist euer!', 'Bringt es zum Runenkreis', 'player');
          this.updateObjective();
        }
        if (unit.carry && this.map.isExit(unit.x, unit.z)) {
          A().play('evac');
          this.fx.burst('evac', unit.pos);
          this.artifactSecured = true;
          this.banner('Artefakt in Sicherheit!', 'Die Runenwacht zieht ab', 'player');
          this.checkEnd();
        }
      }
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
      this.matDetect = basic(0xff2a20, 0.17);
      this.detectGroup = new THREE.Group();
      s.add(this.detectGroup);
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
        line = visibleUnit.hp + ' / ' + visibleUnit.maxHp + ' LP' + (visibleUnit.active ? '' : ' · ahnungslos');
        const sts = Object.keys(visibleUnit.status).filter((k) => visibleUnit.status[k] > 0).map((k) => RW.STATUS[k].name);
        if (sts.length) line += ' · ' + sts.join(', ');
        cls = 'enemy';
        if (hero && hero.ap > 0) {
          const hc = RW.hitChance(this.map, hero, visibleUnit);
          line += hc.ok ? ' · Treffer ' + hc.chance + '% · Klick = Angriff' : ' · ' + hc.reason;
          this.cursorMat.color.setHex(hc.ok ? COL_BAD : 0x888888);
        } else this.cursorMat.color.setHex(COL_BAD);
      } else if (visibleUnit) {
        title = visibleUnit.name;
        line = visibleUnit.info.label + ' · ' + visibleUnit.hp + ' / ' + visibleUnit.maxHp + ' LP';
        if (visibleUnit.side === 'npc') line += visibleUnit.cls === 'villager' ? ' · Stell einen Helden daneben, um ihn zu befreien' : ' · Fährt jede Runde 3 Felder';
        const sts = Object.keys(visibleUnit.status).filter((k) => visibleUnit.status[k] > 0).map((k) => RW.STATUS[k].name);
        if (sts.length) line += ' · ' + sts.join(', ');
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
        if (hero.carry && this.map.isExit(x, z)) line = 'Runenkreis – Artefakt in Sicherheit bringen';
        if (this.map.isFire(x, z)) line += ' · brennt!';
        if (this.map.isSmoke(x, z)) line += ' · Rauch (−20 Zielen gegen dich)';
        if (this.map.heightAt(x, z)) line += ' · Anhöhe (+10 Zielen)';
        if (this.inDetection(x, z) && !hero.hidden) { title += ' · Entdeckungsgefahr!'; cls = 'enemy'; }
        this.drawPath(RW.buildPath(this.reach, x, z), color);
        this.drawCover(x, z);
        // Wer flankiert wen von diesem Feld aus?
        const tile = { x, z };
        const proxy = RW.at(hero, x, z);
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
      if (obj === 'rescue') {
        const vill = this.npcs.filter((n) => n.cls === 'villager');
        txt = 'Befreit: ' + this.stats.rescued + ' von ' + vill.length;
      }
      if (obj === 'artifact') {
        const carrier = this.heroes.find((h) => h.alive && h.carry);
        txt = this.artifactSecured ? 'Artefakt in Sicherheit' : carrier ? carrier.name + ' trägt das Artefakt – zum Runenkreis!' : 'Das Artefakt liegt noch beim Feind';
      }
      if (obj === 'escort') {
        const w = this.npcs.find((n) => n.cls === 'wagon');
        txt = w && w.alive ? 'Wagen: ' + w.hp + ' / ' + w.maxHp + ' LP · fährt nach eurem Zug' : 'Der Wagen ist verloren';
      }
      if (this.concealed) txt = 'Verborgen · ' + txt;
      $('obj-progress').textContent = txt;
      document.body.classList.toggle('concealed', !!this.concealed && !this.over);
    }

    updateHud() {
      $('turn-num').textContent = 'Runde ' + Math.max(1, this.turn);
      const pl = this.phase === 'player';
      $('turn-phase').textContent = this.over ? '' : pl ? (this.concealed ? 'Verborgen' : 'Euer Zug') : 'Feindlicher Zug';
      document.body.classList.toggle('concealed', !!this.concealed && !this.over);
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
          if (u.hidden) st.push(RW.icon('hidden', 15));
          if (u.carry) st.push(RW.icon('gem', 15));
          Object.keys(u.status).forEach((k) => { if (u.status[k] > 0) st.push(RW.icon(RW.STATUS[k].icon, 15)); });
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
      else if (this.targeting && this.targeting.kind === 'ally') hint = 'Enter oder Klick auf den Verbündeten · Esc bricht ab';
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
      const states = this.barKeys(hero).map((k) => this.abilityState(hero, k));
      const key = hero.name + this.mode + (this.targeting ? this.targeting.key : '') + states.map((s) => s.ok + s.cd + s.count).join() + hero.ap;
      if (key === this.barKey) return;
      this.barKey = key;
      bar.textContent = '';
      $('tooltip').classList.remove('show');
      states.forEach((s, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        const isPerk = hero.perkKeys && hero.perkKeys.includes(s.key);
        b.className = 'ability' + (s.ok ? '' : ' off') + (this.targeting && this.targeting.key === s.key ? ' active' : '') + (isPerk ? ' promo' : '') + (s.item ? ' item' : '');
        b.innerHTML = RW.icon(s.icon, 26) + '<kbd>' + (i + 1) + '</kbd>' + (s.cd > 0 ? '<span class="cd">' + s.cd + '</span>' : '') + (s.item ? '<span class="cnt">' + s.count + '</span>' : '');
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
      tt.querySelector('.tt-cost').textContent = s.item ? 'Gegenstand · ' + s.cost : s.cost;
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
      const units = this.heroes.filter((h) => h.alive).concat(this.enemies.filter((e) => e.alive), this.npcs.filter((n) => n.alive));
      units.forEach((u) => {
        const l = this.labelFor(u);
        if (l.hp !== u.hp || l.pips.length !== u.maxHp) {
          l.pips.forEach((p, i) => p.classList.toggle('on', i < u.hp));
          l.hp = u.hp;
        }
        const mk = this.marks.get(u) || [];
        const sts = Object.keys(u.status).filter((k) => u.status[k] > 0).map((k) => RW.STATUS[k].icon + ' ').join('');
        const st = (u.overwatch ? 'eye ' : '') + (u.shieldwall ? 'shield ' : '') + (u.hunkered ? 'hunker ' : '') + (u.shield ? 'ward ' : '') + (u.rally ? 'rally ' : '') +
          (u.hidden ? 'hidden ' : '') + (u.carry ? 'gem ' : '') + (u.side === 'enemy' && !u.active && this.concealed ? 'mk-unaware ' : '') + sts + mk.map((m) => 'mk-' + m).join(' ');
        if (st !== l.st) {
          l.st = st;
          l.status.innerHTML = st.trim() ? st.trim().split(' ').map((k) => {
            if (k === 'mk-target') return '<i class="mk flank">' + RW.icon('target', 16) + '</i>';
            if (k === 'mk-eye') return '<i class="mk danger">' + RW.icon('eye', 16) + '</i>';
            if (k === 'rally') return '<i class="mk rally">' + RW.icon('flag', 14) + '</i>';
            if (k === 'mk-unaware') return '<i class="mk unaware">?</i>';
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
      if (this.mode === 'aoe') { this.castTile(t); return; }
      if (seenUnit && seenUnit.side === 'hero') { this.select(seenUnit, true); return; }
      if (seenUnit && seenUnit.side === 'npc') return;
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
      } else if (/^[1-9]$/.test(k) && this.selected && this.phase === 'player' && !this.busy) {
        const key = this.barKeys(this.selected)[Number(k) - 1];
        if (key) this.useAbility(key);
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
      this.npcs.forEach((u) => u.update(dt, time));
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
      document.body.classList.remove('concealed');
    }
  };
})();
