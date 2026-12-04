// Runenwacht – Fähigkeiten und Gegenstände der Helden: Ziele wählen, Bereichszauber, Selbst-Effekte
(function () {
  const A = () => RW.Audio;
  const $ = (id) => document.getElementById(id);
  const TARGET_KINDS = ['attack', 'charge', 'chain', 'smite', 'ally'];

  // Platzhalter einer Einheit auf einem anderen Feld (für Trefferberechnung)
  RW.at = (u, x, z) => Object.assign(Object.create(u), { x, z });

  Object.assign(RW.Game.prototype, {
    isTargetMode() { return !!(this.targeting && this.targeting.list); },

    // Fähigkeiten + Gegenstände (jeder Gegenstand einmal) für die Leiste
    barKeys(hero) {
      return hero.abilities.concat([...new Set(hero.items || [])]);
    },

    abilityInfo(hero, key) {
      const ab = RW.ABILITIES[key];
      if (key === 'attack') return Object.assign({}, ab, { name: hero.attack.name, icon: hero.attack.icon, desc: hero.attack.desc });
      return ab;
    },

    atkOpts(ab) { return ab.bonus || ab.dmgBonus ? { bonus: ab.bonus, bonusLabel: ab.name, dmgBonus: ab.dmgBonus } : undefined; },

    abilityState(hero, key) {
      const ab = this.abilityInfo(hero, key);
      let ok = hero.ap > 0;
      let why = ok ? '' : hero.has('stun') ? 'Betäubt' : 'Keine Aktionen mehr';
      const cd = ab.item ? 0 : hero.cooldowns[key] || 0;
      if (ok && cd > 0) { ok = false; why = 'Bereit in ' + cd + (cd === 1 ? ' Runde' : ' Runden'); }
      if (ok && ab.effect === 'hide' && hero.hidden) { ok = false; why = 'Ist schon verborgen'; }
      if (ok) {
        const t = this.targetsFor(hero, key);
        if (t && !t.length) {
          ok = false;
          if (ab.kind === 'ally') why = ab.needHurt ? 'Niemand in der Nähe ist verletzt' : ab.shield ? 'Alle in Reichweite sind schon geschützt' : 'Kein Verbündeter in Reichweite';
          else if (ab.effect === 'whirl' || ab.effect === 'nova') why = 'Kein Gegner direkt daneben';
          else if (ab.effect === 'massheal') why = 'Niemand in der Nähe ist verletzt';
          else if (ab.kind === 'charge') why = 'Kein Gegner in Reichweite';
          else why = 'Kein Gegner in Reichweite und Sicht';
        }
      }
      const count = ab.item ? hero.items.filter((k) => k === key).length : 0;
      return { key, name: ab.name, icon: ab.icon, desc: ab.desc, ok, why, cd, item: !!ab.item, count,
        cost: (ab.cost ? ab.cost + ' Aktion' : 'Beendet den Zug') + (ab.cd ? ' · Abklingzeit ' + ab.cd : '') };
    },

    adjacentEnemies(u) {
      return this.enemies.filter((e) => e.alive && Math.max(Math.abs(e.x - u.x), Math.abs(e.z - u.z)) === 1);
    },

    // Liste möglicher Ziele, null = Fähigkeit braucht kein Einheiten-Ziel
    targetsFor(hero, key) {
      const ab = this.abilityInfo(hero, key);
      const seen = () => this.enemies.filter((e) => e.alive && this.isVisible(e.x, e.z));
      if (ab.kind === 'attack') {
        return seen().map((e) => ({ unit: e, info: RW.hitChance(this.map, hero, e, this.atkOpts(ab)) }))
          .filter((t) => t.info.ok).sort((a, b) => b.info.chance - a.info.chance);
      }
      if (ab.kind === 'charge') return this.chargeTargets(hero, ab);
      if (ab.kind === 'chain') return seen().filter((e) => RW.distance(hero, e) <= ab.range + 0.01 && RW.lineOfSight(this.map, hero, e)).map((e) => ({ unit: e }));
      if (ab.kind === 'smite') return seen().filter((e) => RW.distance(hero, e) <= ab.range + 0.01).map((e) => ({ unit: e }));
      if (ab.kind === 'ally') {
        return this.heroes.filter((h) => h.alive && (ab.self || h !== hero) && RW.distance(h, hero) <= ab.range + 0.01 &&
          (!ab.needHurt || h.hp < h.maxHp || h.has('burn') || h.has('poison')) && (!ab.shield || !h.shield)).map((h) => ({ unit: h }));
      }
      if (ab.effect === 'whirl' || ab.effect === 'nova') return this.adjacentEnemies(hero).length ? null : [];
      if (ab.effect === 'massheal') return this.heroes.some((h) => h.alive && h.hp < h.maxHp && RW.distance(h, hero) <= ab.radius + 0.01) ? null : [];
      return null;
    },

    // Ansturm/Schattenschritt: bestes freies Feld neben jedem sichtbaren Gegner
    chargeTargets(hero, ab) {
      const reach = ab.teleport ? null : RW.findReachable(this.map, { x: hero.x, z: hero.z }, ab.range,
        (x, z) => { const u = this.unitAt(x, z); return u && u !== hero; });
      const out = [];
      this.enemies.filter((e) => e.alive && this.isVisible(e.x, e.z)).forEach((e) => {
        if (ab.teleport && RW.distance(hero, e) > ab.range + 1.5) return;
        let best = null;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const x = e.x + dx;
          const z = e.z + dz;
          if (!this.map.walkable(x, z)) continue;
          const occ = this.unitAt(x, z);
          if (occ && occ !== hero) continue;
          if (ab.teleport && !this.isVisible(x, z)) continue;
          const c = ab.teleport ? RW.distance(hero, { x, z }) : RW.costTo(reach, x, z);
          if (!isFinite(c) || (ab.teleport && c > ab.range + 0.01)) continue;
          const info = RW.hitChance(this.map, RW.at(hero, x, z), e, { bonus: ab.bonus, bonusLabel: ab.name });
          if (info.ok && (!best || info.chance > best.info.chance || (info.chance === best.info.chance && c < best.cost))) best = { unit: e, info, tile: { x, z }, cost: c, reach };
        }
        if (best) out.push(best);
      });
      return out.sort((a, b) => b.info.chance - a.info.chance);
    },

    useAbility(key) {
      const hero = this.selected;
      if (!hero || this.busy || this.phase !== 'player') return;
      if (this.targeting && this.targeting.key === key) {
        if (this.isTargetMode()) this.confirmTarget(); else { this.cancelMode(); A().play('click'); }
        return;
      }
      const st = this.abilityState(hero, key);
      if (!st.ok) { this.flashHint(st.why); A().play('error'); return; }
      A().play('click');
      const ab = this.abilityInfo(hero, key);
      if (key === 'attack') this.tip('aim', 'Die Trefferchance sinkt durch Deckung und Entfernung. Flankierte Gegner (ohne Deckung zu dir) triffst du leichter und kritischer.');
      if (TARGET_KINDS.includes(ab.kind)) return this.enterTarget(key, this.targetsFor(hero, key));
      if (ab.kind === 'tile') return this.enterAoe(key);
      return this.castSelf(hero, key);
    },

    // Aktionen, Abklingzeit, Gegenstand verbrauchen
    spend(hero, key, ab) {
      if (ab.cost) hero.ap = Math.max(0, hero.ap - ab.cost);
      else { hero.ap = 0; hero.hunkered = false; }
      if (ab.item) {
        const i = hero.items.indexOf(key);
        if (i >= 0) hero.items.splice(i, 1);
      } else if (ab.cd) hero.cooldowns[key] = ab.cd + 1;
    },

    addStatus(u, st) {
      Object.keys(st || {}).forEach((k) => {
        if (k === 'stun' && u.info.boss) return;
        u.status[k] = Math.max(u.status[k] || 0, st[k]);
        this.floatText(u.headPos.add(new THREE.Vector3(0, 0.5, 0)), RW.STATUS[k].name, k === 'bless' || k === 'regen' ? 'heal' : 'info');
        if (k === 'stun') this.fx.burst('stun', u.headPos);
        if (k === 'poison') this.fx.burst('poison', u.chestPos);
        if (k === 'root') this.fx.burst('leaves', u.pos);
      });
    },

    // Schaden mit Text und Reaktion. Gibt true zurück, wenn die Einheit fällt
    hurt(u, dmg, label) {
      const d = this.dealDamage(u, dmg);
      u.hunkered = false;
      if (u.side === 'enemy') u.setVisible(true);
      this.floatText(u.headPos, d.taken ? (label ? label + ' ' : '') + '−' + d.taken : 'Schild hält!', d.taken ? 'hit' : 'info');
      if (d.taken) u.hitReact();
      return u.hp <= 0;
    },

    // ---------- Zielmodus für Einheiten ----------
    enterTarget(key, list, preferred) {
      if (!list || !list.length) return;
      this.cancelMode(true);
      const ab = this.abilityInfo(this.selected, key);
      this.mode = key;
      let idx = preferred ? list.findIndex((t) => t.unit === preferred) : 0;
      if (idx < 0) idx = 0;
      this.targeting = { key, kind: ab.kind, ab, list, idx };
      this.hideMoveHelpers();
      this.showTarget();
    },

    cycleTarget(dir) {
      const t = this.targeting;
      if (!t || !t.list) return;
      t.idx = (t.idx + dir + t.list.length) % t.list.length;
      A().play('click');
      this.showTarget();
    },

    showTarget() {
      const { kind, ab, list, idx } = this.targeting;
      const hero = this.selected;
      const entry = list[idx];
      const { unit, info } = entry;
      const friendly = kind === 'ally';
      const col = friendly ? (ab.shield ? 0x6ab8ff : 0x60ff90) : 0xff4a3a;
      if (unit !== hero) hero.faceTo(unit.x, unit.z);
      this.targetRing.visible = true;
      this.targetRing.material.color.setHex(col);
      this.targetRing.position.set(unit.pos.x, unit.pos.y + 0.05, unit.pos.z);
      this.aimLine.visible = unit !== hero;
      if (unit !== hero) {
        this.aimLine.geometry.setFromPoints([hero.chestPos, unit.chestPos]);
        this.aimLine.computeLineDistances();
        this.aimLine.material.color.setHex(col);
      }
      this.rig.focus(hero.pos.clone().lerp(unit.pos, 0.5));
      const count = list.length > 1 ? 'Ziel ' + (idx + 1) + ' / ' + list.length + ' · Tab wechselt' : '';
      let panel;
      if (friendly) {
        const side = [unit.hp + ' / ' + unit.maxHp + ' LP', ab.cost ? ab.cost + ' Aktion' : 'Beendet den Zug'];
        if (ab.heal) panel = { big: '+' + Math.min(ab.heal, unit.maxHp - unit.hp), sub: 'Lebenspunkte', side, parts: [] };
        else if (ab.shield) panel = { big: '+' + ab.shield, sub: 'Schildpunkte', side, parts: [] };
        else {
          const sk = Object.keys(ab.status)[0];
          panel = { big: RW.STATUS[sk].name, sub: RW.STATUS[sk].desc, side, parts: [{ label: 'Dauer', value: ab.status[sk] + (ab.status[sk] === 1 ? ' Runde' : ' Runden') }] };
        }
      } else if (kind === 'chain') {
        const jumps = this.chainSequence(unit, ab);
        panel = { big: '100%', sub: 'Trifft immer', side: ['Schaden ' + ab.dmg.join('–'), 'Sprünge ' + ab.jumpDmg.join('–')],
          parts: jumps.map((u, i) => ({ label: (i === 0 ? 'Ziel: ' : 'Sprung: ') + u.name, value: u.hp + ' LP' })) };
      } else if (kind === 'smite') {
        panel = { big: '100%', sub: 'Trifft immer', side: ['Schaden ' + ab.dmg.join('–'), unit.hp + ' LP'], parts: [] };
      } else {
        panel = { big: info.chance + '%', sub: 'Trefferchance', side: ['Krit ' + info.crit + '%', 'Schaden ' + info.dmg[0] + '–' + info.dmg[1]], parts: info.parts.slice() };
        const st = Object.assign({}, hero.attack.status || {}, ab.status || {});
        Object.keys(st).forEach((k) => panel.parts.push({ label: RW.STATUS[k].name, value: st[k] + ' Rd.' }));
        if (ab.execute) panel.parts.push({ label: 'Todesstoß bei ≤ ' + ab.execute + ' LP', value: unit.hp <= ab.execute ? 'Möglich' : '—' });
        if (unit.dmgReduce) panel.parts.push({ label: 'Panzerung', value: '−' + unit.dmgReduce + ' Schaden', warn: true });
        if (kind === 'charge') panel.parts.unshift({ label: ab.teleport ? 'Sprungweite' : 'Sturmweg', value: Math.round(entry.cost) + ' Felder' });
      }
      Object.assign(panel, { title: ab.name + ' → ' + unit.name, count, confirm: friendly ? 'Anwenden' : kind === 'chain' || kind === 'smite' ? 'Wirken' : 'Angreifen', danger: !friendly });
      this.clearGroup(this.pathGroup);
      this.destRing.visible = false;
      if (kind === 'charge') {
        if (ab.teleport) {
          this.destRing.visible = true;
          this.destRing.material.color.setHex(0xb070ff);
          this.destRing.position.copy(this.map.toWorld(entry.tile.x, entry.tile.z, 0.06));
        } else this.drawPath(RW.buildPath(entry.reach, entry.tile.x, entry.tile.z), 0xff8a40);
      }
      this.showPanel(panel);
      this.updateHud();
    },

    async confirmTarget() {
      if (!this.isTargetMode() || this.busy) return;
      const { key, kind, ab, list, idx } = this.targeting;
      const hero = this.selected;
      const entry = list[idx];
      const unit = entry.unit;
      this.cancelMode(true);
      this.clearGroup(this.pathGroup);
      this.destRing.visible = false;
      this.busy = true;
      this.spend(hero, key, ab);
      this.updateHud();
      if (kind === 'ally') await this.applyAlly(hero, unit, ab);
      else {
        this.breakConcealment(hero);
        if (kind === 'chain') await this.castChain(hero, unit, ab);
        else if (kind === 'smite') await this.castSmite(hero, unit, ab);
        else if (kind === 'charge') {
          if (ab.teleport) await this.blink(hero, entry.tile);
          else {
            A().play('charge');
            hero.speedMul = 2.2;
            const path = RW.buildPath(entry.reach, entry.tile.x, entry.tile.z);
            if (path.length) await this.moveUnit(hero, path);
            hero.speedMul = 1;
          }
          this.computeVisibility();
          if (unit.alive && hero.alive) {
            const hc = RW.hitChance(this.map, hero, unit, { bonus: ab.bonus, bonusLabel: ab.name });
            if (hc.ok) await this.performAttack(hero, unit, hc, ab);
          }
        } else {
          const hc = RW.hitChance(this.map, hero, unit, this.atkOpts(ab));
          if (hc.ok) await this.performAttack(hero, unit, hc, ab);
        }
      }
      if (!this.over) await this.afterHeroAction();
      this.busy = false;
      if (this.over) return;
      this.afterAction(hero);
    },

    async applyAlly(hero, unit, ab) {
      if (unit !== hero) hero.faceTo(unit.x, unit.z);
      if (ab.heal) {
        const amt = Math.min(ab.heal, unit.maxHp - unit.hp);
        unit.hp += amt;
        delete unit.status.burn;
        delete unit.status.poison;
        A().play('heal');
        this.fx.burst('heal', unit.pos);
        this.floatText(unit.headPos, '+' + amt + ' LP', 'heal');
      }
      if (ab.shield) {
        unit.shield = ab.shield;
        A().play('ward');
        this.fx.burst('shield', unit.pos);
        this.floatText(unit.headPos, ab.name, 'info');
      }
      if (ab.status) {
        A().play('heal');
        this.fx.burst(ab.status.regen ? 'leaves' : 'holy', unit.chestPos, 30);
        this.addStatus(unit, ab.status);
      }
      await this.wait(700);
    },

    // Assassine springt durch die Schatten
    async blink(hero, tile) {
      A().play('chain');
      this.fx.burst('dark', hero.chestPos, 30);
      hero.setVisible(false);
      await this.wait(250);
      hero.x = tile.x;
      hero.z = tile.z;
      hero.pos.copy(this.map.toWorld(tile.x, tile.z));
      hero.pos.y = hero.baseY;
      hero.setVisible(true);
      this.fx.burst('dark', hero.chestPos, 30);
      this.computeVisibility();
      await this.wait(250);
    },

    // ---------- Bereich / Zielfeld ----------
    enterAoe(key) {
      const ab = RW.ABILITIES[key];
      this.cancelMode(true);
      this.mode = 'aoe';
      this.targeting = { key, kind: 'tile', ab };
      this.hideMoveHelpers();
      this.flashHint('Wähle ein Zielfeld: ' + ab.name);
      this.showPanel({ title: ab.name, big: '—', sub: 'Zielfeld wählen', side: ['Reichweite ' + ab.range], parts: [],
        count: 'Zielfeld anklicken · Esc bricht ab', confirm: '', danger: !!ab.dmg, noConfirm: true });
      this.updateAoe();
    },

    aoeValid(tile) {
      const hero = this.selected;
      const ab = this.targeting && this.targeting.ab;
      if (!tile || !hero || !ab) return false;
      if (RW.distance(hero, tile) > ab.range + 0.01 || !this.isVisible(tile.x, tile.z)) return false;
      if (!ab.noLos && !RW.lineOfSight(this.map, hero, tile)) return false;
      if (ab.move || ab.cover || ab.summon) {
        if (!this.map.walkable(tile.x, tile.z) || this.unitAt(tile.x, tile.z)) return false;
        if (ab.cover && (this.map.isExit(tile.x, tile.z) || this.map.char(tile.x, tile.z) === 'B')) return false;
      }
      return true;
    },

    updateAoe() {
      this.clearGroup(this.aoeGroup);
      if (this.mode !== 'aoe' || !this.hoverTile) return;
      const ab = this.targeting.ab;
      const t = this.hoverTile;
      const ok = this.aoeValid(t);
      const support = ab.move || ab.cover || ab.summon;
      const tiles = ab.radius ? RW.aoeTiles(this.map, t.x, t.z, ab.radius) : [t];
      tiles.forEach((p) => {
        const m = new THREE.Mesh(this.tilePlane, !ok ? this.matAoeBad : support || ab.smoke ? this.matOne : this.matAoe);
        m.position.copy(this.map.toWorld(p.x, p.z, 0.05));
        this.aoeGroup.add(m);
      });
      const list = [];
      if (ab.dmg || ab.status) {
        tiles.map((p) => this.unitAt(p.x, p.z)).filter((u) => u && (u.side !== 'enemy' || this.isVisible(u.x, u.z)))
          .forEach((u) => {
            if (u.side !== 'enemy' && !ab.friendly) return;
            list.push({ label: u.name + (u.side !== 'enemy' ? ' (Verbündet!)' : ''), value: u.hp + ' LP', warn: u.side !== 'enemy' });
          });
      }
      if (ab.destroy) {
        const cover = tiles.filter((p) => this.map.type(p.x, p.z).destroy).length;
        const walls = ab.walls ? tiles.filter((p) => this.map.type(p.x, p.z).wall).length : 0;
        const barrels = tiles.filter((p) => this.map.char(p.x, p.z) === 'b').length;
        if (cover) list.push({ label: 'Zerstört Deckung', value: cover + '×' });
        if (walls) list.push({ label: 'Reißt Mauern ein', value: walls + '×' });
        if (barrels) list.push({ label: 'Fass explodiert!', value: barrels + '×', warn: true });
      }
      if (ab.fire) list.push({ label: 'Boden brennt', value: ab.fire + ' Runden' });
      if (ab.status) Object.keys(ab.status).forEach((k) => list.push({ label: RW.STATUS[k].name, value: ab.status[k] + ' Rd.' }));
      const side = ab.dmg ? ['Schaden ' + ab.dmg[0] + '–' + ab.dmg[1], ab.radius ? 'Bereich 3×3' : 'Einzelfeld']
        : [ab.move ? 'Teleport' : ab.cover ? 'Halbe Deckung' : ab.summon ? 'Beschwörung' : ab.smoke ? '−20 Zielen' : 'Bereich 3×3'];
      this.showPanel({ title: ab.name, big: ok ? (ab.dmg ? '100%' : '✓') : '—', sub: ok ? (ab.dmg ? 'Trifft immer' : 'Gültiges Feld') : 'Außer Reichweite oder Sicht',
        side, parts: list, count: 'Zielfeld anklicken · Esc bricht ab', confirm: '', danger: !!ab.dmg, noConfirm: true });
    },

    async castTile(tile) {
      const hero = this.selected;
      if (!this.aoeValid(tile)) { A().play('error'); return; }
      const { key, ab } = this.targeting;
      this.cancelMode(true);
      this.busy = true;
      this.spend(hero, key, ab);
      this.updateHud();
      hero.faceTo(tile.x, tile.z);
      if (ab.move) {
        await this.blink(hero, tile);
      } else if (ab.cover) {
        A().play('click');
        this.map.placeCrates(tile.x, tile.z);
        this.fx.burst('dust', this.map.toWorld(tile.x, tile.z));
        this.floatText(this.map.toWorld(tile.x, tile.z, 1.5), 'Deckung', 'info');
        await this.wait(400);
      } else if (ab.summon) {
        this.summonWolf(hero, tile.x, tile.z);
        await this.wait(600);
      } else {
        if (ab.dmg) this.breakConcealment(hero);
        hero.recoil();
        A().play(ab.sound || 'fireballCast');
        const to = this.map.toWorld(tile.x, tile.z, 0.5);
        const from = hero.chestPos.add(new THREE.Vector3(0, 0.5, 0));
        if (key === 'volley') {
          const shots = [];
          for (let i = 0; i < 7; i++) {
            const off = to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4));
            shots.push(RW.wait(i * 70).then(() => this.shoot(from.clone(), off, 'arrow', 3)));
          }
          await Promise.all(shots);
        } else await this.shoot(from, to, ab.projectile || 'fireball', ab.arc || 2.5);
        await this.resolveArea(tile, ab, hero);
      }
      if (!this.over) await this.afterHeroAction();
      this.busy = false;
      if (!this.over) this.afterAction(hero);
    },

    // Wirkung eines Bereichsangriffs (auch für Feinde: Drachenatem, Frost)
    async resolveArea(tile, ab, by) {
      const tiles = ab.radius ? RW.aoeTiles(this.map, tile.x, tile.z, ab.radius) : [tile];
      const p = this.map.toWorld(tile.x, tile.z, 0.5);
      if (ab.smoke) {
        tiles.forEach((t) => this.map.setSmoke(t.x, t.z, ab.smoke));
        A().play('hunker');
        this.fx.burst('smoke', p);
        await this.wait(500);
        return;
      }
      if (ab.projectile === 'thorn') { A().play('light'); this.fx.burst('leaves', p); }
      else if (ab.projectile === 'arrow') { A().play('hit'); this.fx.burst('sparks', p); }
      else if (ab.projectile === 'frost') { A().play('chain'); this.fx.burst('frost', p); this.world.flash(p, 0x80c0ff, 26); }
      else if (ab.breath) { A().play('explosion'); this.fx.burst('breath', p); this.world.flash(p, 0xff6a20, 40); this.rig.shake(0.9); }
      else {
        A().play('explosion');
        this.fx.burst('explosion', p);
        this.world.flash(p, 0xff7a30, 40);
        this.rig.shake(1.1);
      }
      const victims = tiles.map((t) => this.unitAt(t.x, t.z)).filter((u) => u && (ab.friendly || u.side !== by.side) && !(by.side !== 'enemy' && u.side === 'npc' && !ab.friendly));
      const barrels = ab.destroy ? tiles.filter((t) => this.map.char(t.x, t.z) === 'b') : [];
      if (ab.destroy) tiles.forEach((t) => { if (this.map.char(t.x, t.z) !== 'b') this.map.destroyTile(t.x, t.z, ab.walls); });
      if (ab.fire) tiles.forEach((t) => this.map.setFire(t.x, t.z, ab.fire));
      const deaths = [];
      victims.forEach((u) => {
        if (!ab.dmg) { if (ab.status) this.addStatus(u, ab.status); return; }
        const dmg = RW.rollDamage(ab.dmg) + (by.side === 'hero' ? by.dmgBonus || 0 : 0);
        if (this.hurt(u, dmg)) deaths.push(u);
        else if (ab.status) this.addStatus(u, ab.status);
      });
      await this.wait(600);
      for (const u of deaths) await this.kill(u, by);
      if (barrels.length) await this.explodeBarrels(barrels, by);
      const sleepers = victims.filter((u) => u.side === 'enemy' && u.alive && !u.active);
      if (sleepers.length && by.side === 'hero') { this.breakConcealment(by); await this.activatePods(sleepers); }
      this.computeVisibility();
    },

    // ---------- Sofort-Fähigkeiten ----------
    async castSelf(hero, key) {
      const ab = RW.ABILITIES[key];
      this.cancelMode(true);
      this.busy = true;
      this.spend(hero, key, ab);
      this.updateHud();
      const e = ab.effect;
      const deaths = [];
      if (e === 'overwatch') { hero.overwatch = true; this.floatText(hero.headPos, 'Wache', 'info'); A().play('overwatch'); }
      else if (e === 'shieldwall') { hero.shieldwall = true; this.floatText(hero.headPos, 'Schildwall', 'info'); A().play('shield'); }
      else if (e === 'hunker') { hero.hunkered = true; this.floatText(hero.headPos, 'Abgeduckt', 'info'); A().play('hunker'); }
      else if (e === 'hide') {
        hero.setHidden(true);
        this.fx.burst('dark', hero.chestPos, 30);
        this.floatText(hero.headPos, 'Im Schatten', 'info');
        A().play('hunker');
      } else if (e === 'taunt') {
        A().play('charge');
        this.floatText(hero.headPos, 'Spott!', 'crit');
        this.fx.burst('sparks', hero.headPos);
        this.enemies.filter((en) => en.alive && RW.distance(en, hero) <= ab.radius + 0.01 && RW.lineOfSight(this.map, en, hero))
          .forEach((en) => { en.tauntBy = hero; this.addStatus(en, { taunt: 1 }); });
        await this.wait(500);
      } else if (e === 'whirl') {
        this.breakConcealment(hero);
        for (const en of this.adjacentEnemies(hero)) {
          if (!en.alive || !hero.alive) continue;
          const hc = RW.hitChance(this.map, hero, en);
          if (hc.ok) await this.performAttack(hero, en, hc, { noCine: true });
        }
      } else if (e === 'nova') {
        this.breakConcealment(hero);
        A().play('chain');
        this.fx.burst('frost', hero.pos);
        this.world.flash(hero.chestPos, 0x80c0ff, 30);
        this.adjacentEnemies(hero).forEach((en) => {
          if (this.hurt(en, RW.rollDamage(ab.dmg) + hero.dmgBonus)) deaths.push(en);
          else this.addStatus(en, ab.status);
        });
        await this.wait(600);
      } else if (e === 'massheal') {
        A().play('heal');
        this.heroes.filter((h) => h.alive && RW.distance(h, hero) <= ab.radius + 0.01).forEach((h) => {
          const amt = Math.min(ab.heal, h.maxHp - h.hp);
          h.hp += amt;
          this.fx.burst('heal', h.pos);
          if (amt) this.floatText(h.headPos, '+' + amt + ' LP', 'heal');
        });
        await this.wait(700);
      } else if (e === 'wrath') {
        this.breakConcealment(hero);
        A().play('light');
        this.fx.burst('holy', hero.chestPos, 60);
        this.world.flash(hero.chestPos, 0xffe08a, 40);
        this.enemies.filter((en) => en.alive && RW.distance(en, hero) <= ab.radius + 0.01).forEach((en) => {
          const dmg = (RW.rollDamage(ab.dmg) + hero.dmgBonus) * (en.info.undead ? ab.undead : 1);
          this.fx.burst('holy', en.chestPos);
          if (this.hurt(en, dmg)) deaths.push(en);
        });
        await this.wait(600);
      }
      for (const u of deaths) await this.kill(u, hero);
      if (!this.over) await this.afterHeroAction();
      this.busy = false;
      if (this.over) return;
      this.afterAction(hero);
    },

    summonWolf(owner, x, z) {
      const w = new RW.Unit({ cls: 'wolf', name: 'Wolf', summoned: true, hpBonus: owner.wolfBuff ? 3 : 0, aimBonus: owner.wolfBuff ? 10 : 0 },
        this.map, this.scene, x, z, 'hero');
      w.ap = 0;
      w.owner = owner;
      this.heroes.push(w);
      A().play('bite');
      this.fx.burst('leaves', w.pos);
      this.floatText(w.headPos, 'Wolf!', 'heal');
      this.buildHud();
    },

    // ---------- Kettenblitz, Sturmruf ----------
    chainSequence(first, ab) {
      const seq = [first];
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
    },

    boltLine(a, b, color) {
      const pts = [];
      const n = 10;
      for (let i = 0; i <= n; i++) {
        const p = a.clone().lerp(b, i / n);
        if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
        pts.push(p);
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: color || 0xc8f0ff, toneMapped: false, transparent: true }));
      this.scene.add(line);
      let t = 0;
      const fade = () => {
        t += 0.05;
        line.material.opacity = 1 - t;
        if (t < 1) requestAnimationFrame(fade); else { this.scene.remove(line); line.geometry.dispose(); }
      };
      requestAnimationFrame(fade);
    },

    async castChain(hero, first, ab) {
      const seq = this.chainSequence(first, ab);
      hero.faceTo(first.x, first.z);
      hero.recoil();
      A().play('chain');
      let from = hero.chestPos.add(new THREE.Vector3(0, 0.7, 0));
      const deaths = [];
      for (let i = 0; i < seq.length; i++) {
        const u = seq[i];
        const to = u.chestPos;
        this.boltLine(from, to);
        this.world.flash(to, 0x9ad8ff, 18);
        this.fx.burst('magic', to, 30);
        if (this.hurt(u, RW.rollDamage(i === 0 ? ab.dmg : ab.jumpDmg) + hero.dmgBonus)) deaths.push(u);
        from = to;
        await this.wait(220);
      }
      this.rig.shake(0.4);
      await this.wait(400);
      for (const u of deaths) await this.kill(u, hero);
    },

    async castSmite(hero, unit, ab) {
      hero.faceTo(unit.x, unit.z);
      hero.recoil();
      A().play('chain');
      const to = unit.chestPos;
      this.boltLine(to.clone().add(new THREE.Vector3(1, 16, -1)), to, 0xe0f4ff);
      this.boltLine(to.clone().add(new THREE.Vector3(-1, 16, 1)), to, 0xa0d0ff);
      this.world.flash(to, 0xc0e8ff, 50);
      this.fx.burst('magic', to, 40);
      this.rig.shake(0.8);
      const dead = this.hurt(unit, RW.rollDamage(ab.dmg) + hero.dmgBonus);
      await this.wait(600);
      if (dead) await this.kill(unit, hero);
    },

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
        area.forEach((a) => { if (this.map.char(a.x, a.z) === 'b' && !done.has(a.z * this.map.w + a.x)) queue.push(a); });
        area.forEach((a) => { this.map.destroyTile(a.x, a.z); this.map.setFire(a.x, a.z, 1); });
        const deaths = [];
        area.map((a) => this.unitAt(a.x, a.z)).filter(Boolean).forEach((u) => { if (this.hurt(u, 2)) deaths.push(u); });
        await this.wait(450);
        for (const u of deaths) await this.kill(u, by);
      }
    },

    afterAction(hero) {
      if (hero.alive && hero.ap > 0) this.select(hero, false);
      else this.selectNext();
    },

    cancelMode(silent) {
      if (this.mode === 'move' && !this.targeting) return;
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
    },
  });
})();
