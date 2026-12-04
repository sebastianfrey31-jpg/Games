// Runenwacht – Start, Menüs, Einstellungen, Render-Schleife
(function () {
  const $ = (id) => document.getElementById(id);
  const A = RW.Audio;

  const app = {
    canvas: $('game'),
    settings: { quality: window.innerWidth < 900 ? 'medium' : 'high', difficulty: 'normal', sound: true, actionCam: true, fastEnemy: false },
    camp: null,
    run: null,
    quick: { type: 'eliminate', biome: 'wald', rank: '1', classes: ['knight', 'archer', 'mage', 'priest'] },
    tips: new Set(),
    paused: false,
    game: null,
    menuWorld: null,
  };
  RW.app = app;

  // ---------- Renderer ----------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: app.canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('error').textContent = 'WebGL wird von diesem Browser nicht unterstützt. Runenwacht braucht WebGL.';
    $('error').classList.add('show');
    return;
  }
  app.renderer = renderer;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  app.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 600);

  let composer = null;
  let renderPass = null;
  let bloom = null;

  function applyQuality() {
    const q = app.settings.quality;
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(q === 'high' ? Math.min(dpr, 2) : q === 'medium' ? Math.min(dpr, 1.5) : 1);
    renderer.shadowMap.enabled = q !== 'low';
    if (q !== 'low' && !composer) {
      composer = new THREE.EffectComposer(renderer);
      renderPass = new THREE.RenderPass(new THREE.Scene(), app.camera);
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.55, 0.82);
      composer.addPass(renderPass);
      composer.addPass(bloom);
      composer.addPass(new THREE.OutputPass());
    }
    resize();
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    }
    app.camera.aspect = w / h;
    app.camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  function currentWorld() { return app.game ? app.game.world : app.menuWorld; }

  // ---------- Bildschirme ----------
  const screens = ['screen-menu', 'screen-campaign', 'screen-deploy', 'screen-save', 'screen-quick', 'screen-settings', 'screen-help',
    'screen-pause', 'screen-result', 'screen-loading'];
  let backTarget = 'screen-menu';
  function show(id) {
    screens.forEach((s) => $(s).classList.toggle('show', s === id));
    document.body.classList.toggle('in-game', !!app.game && !id);
    document.body.classList.toggle('in-menu', !app.game);
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const hexOf = (c) => '#' + c.toString(16).padStart(6, '0');
  const portrait = (cls, rank, size) => {
    const info = RW.CLASSES[cls];
    return '<div class="portrait' + (size > 30 ? ' big' : '') + '" style="--c:' + hexOf(info.color) + '">' + RW.icon(info.icon, size || 26) +
      (rank ? '<span class="rank-badge">' + RW.icon(rank === 1 ? 'rank1' : 'rank2', 14) + '</span>' : '') + '</div>';
  };
  const OBJ_ICON = { eliminate: 'flag', boss: 'crown', evac: 'exit', survive: 'shield', rescue: 'person', artifact: 'gem', escort: 'cart' };

  function refreshMenu() {
    const has = !!app.camp;
    $('btn-continue').style.display = has ? '' : 'none';
    $('btn-new').classList.toggle('primary', !has);
    $('btn-new').textContent = 'Neue Kampagne';
    $('btn-new').dataset.confirm = '';
    const where = RW.Storage.where;
    $('menu-foot').textContent = 'Speicher: ' + (RW.Storage.persistent ? where : 'nur diese Sitzung – nutze den Speichercode');
  }

  // ---------- Speichern ----------
  let saveTimer = null;
  function autosave() {
    if (!app.camp) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const ok = await RW.Campaign.save(app.camp);
      $('camp-saved').textContent = ok ? 'Gespeichert · ' + RW.Storage.where : 'Speichern fehlgeschlagen';
    }, 200);
  }

  function openSave() {
    $('save-where').textContent = RW.Storage.persistent
      ? 'Deine Kampagne wird automatisch gespeichert (' + RW.Storage.where + ').'
      : 'Hier kann nicht dauerhaft gespeichert werden. Sichere deinen Fortschritt mit dem Speichercode. Sobald du bei PlayGrid angemeldet bist, speichert das Spiel in deinem Konto.';
    $('save-code').value = app.camp ? RW.Storage.toCode(app.camp) : '';
    $('save-code').placeholder = 'Noch keine Kampagne gestartet.';
    $('save-import').value = '';
    $('save-msg').textContent = '';
    show('screen-save');
  }

  // ---------- Kampagne: Lager ----------
  let campTab = 'map';
  let selNode = null;

  function openCampaign(tab) {
    if (tab) campTab = tab;
    const c = app.camp;
    const st = RW.Campaign.STORY[Math.min(c.chapter, RW.Campaign.STORY.length - 1)];
    $('camp-chapter').textContent = c.finished ? 'Die Grenzlande sind frei' : 'Kapitel ' + (c.chapter + 1) + ' · ' + st.title;
    $('camp-day').textContent = 'Tag ' + c.day + ' · Bedrohung ' + RW.Campaign.threat(c) + ' · ' + RW.DIFFICULTY[c.difficulty].label;
    $('camp-gold').innerHTML = RW.icon('coin', 20) + '<span></span>';
    $('camp-gold').lastChild.textContent = c.gold + ' Gold';
    const pend = c.roster.some((h) => RW.Campaign.pendingPerk(h) >= 0);
    document.querySelectorAll('#camp-tabs button').forEach((b) => {
      b.classList.toggle('on', b.dataset.tab === campTab);
      b.classList.toggle('alert', b.dataset.tab === 'troop' && pend);
    });
    const body = $('camp-body');
    body.textContent = '';
    body.className = 'tab-' + campTab;
    ({ map: renderMap, troop: renderTroop, shop: renderShop, recruit: renderRecruit, fallen: renderFallen })[campTab](body);
    show('screen-campaign');
  }

  function renderMap(body) {
    const c = app.camp;
    const wrap = el('div', 'wm');
    const map = el('div', 'wm-map');
    // Wege der Geschichte
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 1000 600');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.classList.add('wm-lines');
    const S = RW.Campaign.STORY;
    for (let i = 0; i < S.length - 1; i++) {
      const l = document.createElementNS(svgNS, 'line');
      l.setAttribute('x1', S[i].x); l.setAttribute('y1', S[i].y); l.setAttribute('x2', S[i + 1].x); l.setAttribute('y2', S[i + 1].y);
      l.setAttribute('class', i < c.chapter ? 'done' : i === c.chapter ? 'next' : 'future');
      svg.appendChild(l);
    }
    map.appendChild(svg);
    S.forEach((st, i) => {
      if (i <= c.chapter) return;
      const d = el('div', 'wm-future');
      d.style.left = st.x / 10 + '%';
      d.style.top = st.y / 6 + '%';
      d.innerHTML = RW.icon(i === S.length - 1 ? 'skull' : 'lock', 16);
      map.appendChild(d);
    });
    const open = c.nodes.filter((n) => !n.done);
    if (!selNode || !open.includes(selNode)) selNode = open.find((n) => n.kind === 'story') || open[0] || null;
    c.nodes.forEach((n) => {
      const b = el('button', 'wm-node ' + n.kind + (n.done ? ' done' : '') + (n === selNode ? ' sel' : ''));
      b.type = 'button';
      b.style.left = n.x / 10 + '%';
      b.style.top = n.y / 6 + '%';
      const m = n.done ? null : RW.Campaign.missionFor(n);
      b.innerHTML = RW.icon(n.done ? 'check' : n.kind === 'story' ? 'crown' : OBJ_ICON[m.objective], n.kind === 'story' ? 22 : 18) + '<span class="wm-label"></span>';
      b.lastChild.textContent = n.name;
      if (!n.done) b.addEventListener('click', () => { A.play('click'); selNode = n; openCampaign(); });
      else b.disabled = true;
      map.appendChild(b);
    });
    wrap.appendChild(map);
    const brief = el('aside', 'wm-brief panel');
    if (selNode) {
      const m = RW.Campaign.missionFor(selNode);
      const story = selNode.kind === 'story' ? RW.Campaign.storyFor(selNode) : null;
      brief.appendChild(el('div', 'wb-kind', story ? 'Hauptmission · Kapitel ' + (selNode.chapter + 1) : 'Nebenmission · ' + m.place));
      brief.appendChild(el('h3', 'wb-name', story ? story.title : m.name));
      if (story) brief.appendChild(el('p', 'wb-story', story.intro));
      brief.appendChild(el('p', 'wb-desc', m.desc));
      const obj = el('div', 'wb-obj');
      obj.innerHTML = RW.icon(OBJ_ICON[m.objective], 16) + '<span></span>';
      obj.lastChild.textContent = m.objectiveText + (m.stealth ? ' · beginnt verborgen' : '');
      brief.appendChild(obj);
      const rw = el('div', 'wb-reward');
      rw.innerHTML = RW.icon('coin', 16) + '<span></span>';
      rw.lastChild.textContent = selNode.reward.gold + ' Gold' + (selNode.reward.item ? ' + ' + RW.ABILITIES[selNode.reward.item].name : '');
      brief.appendChild(rw);
      const go = el('button', 'menu-btn primary', 'Truppe wählen');
      go.type = 'button';
      go.addEventListener('click', () => { A.play('click'); openDeploy(selNode); });
      brief.appendChild(go);
    } else {
      brief.appendChild(el('h3', 'wb-name', c.finished ? 'Morgath ist besiegt' : 'Keine Einsätze'));
      brief.appendChild(el('p', 'wb-desc', c.finished ? 'Die Runenwacht hat die Grenzlande befreit. Ihr könnt eine neue Kampagne beginnen – vielleicht auf „Schwer“?' : 'Im Moment gibt es nichts zu tun.'));
    }
    wrap.appendChild(brief);
    body.appendChild(wrap);
  }

  function statLine(rec) {
    const s = RW.heroStats(rec);
    const info = RW.CLASSES[rec.cls];
    return [['LP', s.maxHp], ['Zielen', info.attack.aim + s.aimBonus], ['Schaden', (info.attack.dmg[0] + s.dmgBonus) + '–' + (info.attack.dmg[1] + s.dmgBonus)],
      ['Bewegung', s.mobility], ['Besiegt', rec.kills]];
  }

  function toast(text) {
    $('camp-saved').textContent = text;
  }

  function act(res) {
    if (res === true || (res && typeof res === 'object')) { A.play('click'); autosave(); openCampaign(); return true; }
    A.play('error');
    toast(res);
    return false;
  }

  function renderTroop(body) {
    const c = app.camp;
    const sh = RW.Campaign.shop;
    const list = el('div', 'troop');
    c.roster.forEach((h) => {
      const info = RW.CLASSES[h.cls];
      const card = el('div', 'hero-card' + (h.wounded ? ' wounded' : ''));
      const rk = RW.RANKS[h.rank];
      const next = RW.RANKS[h.rank + 1];
      const pct = next ? Math.round((h.xp - rk.xp) / (next.xp - rk.xp) * 100) : 100;
      card.innerHTML = '<div class="sq-head">' + portrait(h.cls, h.rank, 34) + '<div><div class="sq-name"></div><div class="sq-rank"></div></div></div>' +
        '<div class="xp"><div class="xp-fill" style="width:' + pct + '%"></div></div><div class="xp-text"></div><div class="sq-stats"></div>';
      card.querySelector('.sq-name').textContent = h.name;
      card.querySelector('.sq-rank').textContent = rk.name + ' · ' + info.label + ' · ' + h.missions + ' Einsätze';
      card.querySelector('.xp-text').textContent = next ? h.xp + ' / ' + next.xp + ' EP bis ' + next.name : h.xp + ' EP · höchster Rang';
      const st = card.querySelector('.sq-stats');
      statLine(h).forEach(([a, b]) => { const d = el('div'); d.append(el('span', '', a), el('strong', '', String(b))); st.appendChild(d); });
      // Verwundet
      if (h.wounded) {
        const w = el('div', 'hc-wound');
        w.append(el('span', '', 'Verwundet – fällt ' + h.wounded + (h.wounded === 1 ? ' Einsatz' : ' Einsätze') + ' aus'));
        const hb = el('button', 'mini-btn', 'Heilen (' + RW.PRICES.healPerMission * h.wounded + ' Gold)');
        hb.type = 'button';
        hb.addEventListener('click', () => act(sh.heal(c, h)));
        w.append(hb);
        card.appendChild(w);
      }
      // Fähigkeiten
      const abs = el('div', 'sq-abilities');
      const addAb = (k, cls) => {
        const ab = RW.ABILITIES[k];
        const row = el('div', 'sq-ab ' + (cls || ''));
        row.innerHTML = RW.icon(k === 'attack' ? info.attack.icon : ab.icon, 18) + '<span></span>';
        row.lastChild.textContent = k === 'attack' ? info.attack.name : ab.name;
        row.title = k === 'attack' ? info.attack.desc : ab.desc;
        abs.appendChild(row);
      };
      info.abilities.forEach((k) => addAb(k));
      h.perks.forEach((k) => { if (k) addAb(k, 'promo'); });
      card.appendChild(abs);
      const pt = RW.Campaign.pendingPerk(h);
      if (pt >= 0) {
        const pc = el('div', 'perk-choice');
        pc.appendChild(el('div', 'pc-head', 'Neue Fähigkeit wählen (' + RW.RANKS[pt + 1].name + ')'));
        info.perks[pt].forEach((k) => {
          const ab = RW.ABILITIES[k];
          const b = el('button', 'perk-btn');
          b.type = 'button';
          b.innerHTML = RW.icon(ab.icon, 22) + '<div><strong></strong><small></small></div>';
          b.querySelector('strong').textContent = ab.name;
          b.querySelector('small').textContent = ab.desc;
          b.addEventListener('click', () => { if (act(sh.choosePerk(c, h, pt, k))) A.play('promote'); });
          pc.appendChild(b);
        });
        card.appendChild(pc);
      } else if (h.rank < 2) {
        const nx = info.perks[h.rank];
        card.appendChild(el('div', 'perk-next', 'Ab ' + RW.RANKS[h.rank + 1].name + ': ' + nx.map((k) => RW.ABILITIES[k].name).join(' oder ')));
      }
      // Ausrüstung
      const eq = el('div', 'hc-equip');
      const w = RW.WEAPONS[h.weapon];
      const nw = RW.WEAPONS[h.weapon + 1];
      const wr = el('div', 'eq-row');
      wr.append(el('span', 'eq-label', 'Waffe'), el('span', 'eq-val', w.name + (w.aim ? ' (+' + w.aim + ' Zielen, +' + w.dmg + ' Schaden)' : '')));
      if (nw) {
        const b = el('button', 'mini-btn', nw.name + ' · ' + nw.price + ' G');
        b.type = 'button';
        b.title = '+' + nw.aim + ' Zielen, +' + nw.dmg + ' Schaden';
        b.addEventListener('click', () => act(sh.upgradeWeapon(c, h)));
        wr.append(b);
      }
      eq.appendChild(wr);
      const ar = el('div', 'eq-row');
      ar.append(el('span', 'eq-label', 'Rüstung'));
      const sel = el('select', 'eq-select');
      Object.keys(RW.ARMORS).forEach((k) => {
        const a = RW.ARMORS[k];
        const o = el('option', '', a.name + (k === h.armor ? '' : ' · ' + a.price + ' G') + ' – ' + a.desc);
        o.value = k;
        o.selected = k === h.armor;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => { if (!act(sh.buyArmor(c, h, sel.value))) sel.value = h.armor; });
      ar.append(sel);
      eq.appendChild(ar);
      const ir = el('div', 'eq-row');
      ir.append(el('span', 'eq-label', 'Gepäck ' + h.items.length + '/' + RW.Campaign.slots(h)));
      h.items.forEach((k, i) => {
        const b = el('button', 'item-chip');
        b.type = 'button';
        b.innerHTML = RW.icon(RW.ABILITIES[k].icon, 16) + '<span></span>';
        b.lastChild.textContent = RW.ABILITIES[k].name + ' ✕';
        b.title = 'Zurück ins Lager legen';
        b.addEventListener('click', () => act(sh.unequipItem(c, h, i)));
        ir.append(b);
      });
      if (h.items.length < RW.Campaign.slots(h)) {
        RW.ITEMS.filter((k) => c.stash[k] > 0).forEach((k) => {
          const b = el('button', 'item-chip add');
          b.type = 'button';
          b.innerHTML = '+' + RW.icon(RW.ABILITIES[k].icon, 16) + '<span></span>';
          b.lastChild.textContent = RW.ABILITIES[k].name + ' (' + c.stash[k] + ')';
          b.addEventListener('click', () => act(sh.equipItem(c, h, k)));
          ir.append(b);
        });
      }
      eq.appendChild(ir);
      card.appendChild(eq);
      list.appendChild(card);
    });
    body.appendChild(list);
  }

  function renderShop(body) {
    const c = app.camp;
    const wrap = el('div', 'shop');
    wrap.appendChild(el('p', 'screen-lead', 'Verbrauchsgegenstände kommen ins Lager. In der Truppe packst du sie einem Helden ins Gepäck (Meister tragen 2). Waffen und Rüstungen kaufst du direkt bei den Helden.'));
    const grid = el('div', 'shop-grid');
    RW.ITEMS.forEach((k) => {
      const ab = RW.ABILITIES[k];
      const card = el('div', 'shop-card panel');
      card.innerHTML = '<div class="sc-icon">' + RW.icon(ab.icon, 34) + '</div><h3></h3><p></p><div class="sc-have"></div>';
      card.querySelector('h3').textContent = ab.name;
      card.querySelector('p').textContent = ab.desc;
      card.querySelector('.sc-have').textContent = 'Im Lager: ' + (c.stash[k] || 0);
      const b = el('button', 'menu-btn small', 'Kaufen · ' + ab.price + ' Gold');
      b.type = 'button';
      b.disabled = c.gold < ab.price;
      b.addEventListener('click', () => act(RW.Campaign.shop.buyItem(c, k)));
      card.appendChild(b);
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    body.appendChild(wrap);
  }

  function renderRecruit(body) {
    const c = app.camp;
    const wrap = el('div', 'shop');
    wrap.appendChild(el('p', 'screen-lead', 'Neue Rekruten kosten ' + RW.PRICES.recruit + ' Gold. Die Truppe fasst bis zu 10 Helden (' + c.roster.length + '/10).'));
    const grid = el('div', 'shop-grid');
    Object.keys(RW.CLASSES).filter((k) => !RW.CLASSES[k].summon).forEach((k) => {
      const info = RW.CLASSES[k];
      const card = el('div', 'shop-card panel');
      card.innerHTML = '<div class="sc-icon">' + portrait(k, 0, 34) + '</div><h3></h3><p></p><div class="sc-have"></div>';
      card.querySelector('h3').textContent = info.label;
      card.querySelector('p').textContent = info.attack.desc + ' Start: ' + info.abilities.filter((a) => a !== 'attack').map((a) => RW.ABILITIES[a].name).join(', ') + '.';
      card.querySelector('.sc-have').textContent = info.hp + ' LP · Bewegung ' + info.mobility + ' · In der Truppe: ' + c.roster.filter((h) => h.cls === k).length;
      const b = el('button', 'menu-btn small', 'Anwerben · ' + RW.PRICES.recruit + ' Gold');
      b.type = 'button';
      b.disabled = c.gold < RW.PRICES.recruit || c.roster.length >= 10;
      b.addEventListener('click', () => {
        const r = RW.Campaign.shop.recruit(c, k);
        if (act(r) && r.name) toast(r.name + ' tritt der Runenwacht bei');
      });
      card.appendChild(b);
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    body.appendChild(wrap);
  }

  function renderFallen(body) {
    const c = app.camp;
    const wrap = el('div', 'shop');
    if (!c.fallen.length) wrap.appendChild(el('p', 'screen-lead', 'Noch ist kein Held gefallen. Möge es so bleiben.'));
    else {
      wrap.appendChild(el('p', 'screen-lead', 'Ehre den Gefallenen der Runenwacht.'));
      const grid = el('div', 'fallen-list');
      c.fallen.forEach((f) => {
        const row = el('div', 'fallen-row panel');
        row.innerHTML = portrait(f.cls, f.rank, 26) + '<div><strong></strong><small></small></div>';
        row.querySelector('strong').textContent = f.name;
        row.querySelector('small').textContent = RW.RANKS[f.rank].name + ' · ' + RW.CLASSES[f.cls].label + ' · ' + f.kills + ' Feinde besiegt · gefallen an Tag ' + f.day;
        grid.appendChild(row);
      });
      wrap.appendChild(grid);
    }
    const s = app.camp.stats;
    wrap.appendChild(el('p', 'set-note', 'Einsätze: ' + s.missions + ' · Siege: ' + s.won + ' · Besiegte Feinde: ' + s.kills + ' · Verluste: ' + s.lost));
    body.appendChild(wrap);
  }

  // ---------- Einsatz vorbereiten ----------
  let deploy = null;
  function openDeploy(node) {
    const c = app.camp;
    const m = RW.Campaign.missionFor(node);
    const avail = RW.Campaign.available(c).slice().sort((a, b) => b.rank - a.rank || b.xp - a.xp);
    deploy = { node, mission: m, picked: new Set(avail.slice(0, 4).map((h) => h.id)) };
    $('dep-title').textContent = m.name;
    const brief = $('dep-brief');
    brief.textContent = '';
    brief.appendChild(el('div', 'wb-kind', m.place));
    brief.appendChild(el('p', 'wb-desc', m.desc));
    const obj = el('div', 'wb-obj');
    obj.innerHTML = RW.icon(OBJ_ICON[m.objective], 16) + '<span></span>';
    obj.lastChild.textContent = m.objectiveText + (m.stealth ? ' · Ihr beginnt verborgen' : '');
    brief.appendChild(obj);
    renderDeploy();
    show('screen-deploy');
  }

  function renderDeploy() {
    const c = app.camp;
    const list = $('dep-list');
    list.textContent = '';
    c.roster.forEach((h) => {
      const on = deploy.picked.has(h.id);
      const b = el('button', 'dep-card' + (on ? ' on' : '') + (h.wounded ? ' wounded' : ''));
      b.type = 'button';
      b.disabled = !!h.wounded;
      b.innerHTML = portrait(h.cls, h.rank, 26) + '<div class="dc-body"><strong></strong><small></small><small class="dc-items"></small></div>';
      b.querySelector('strong').textContent = h.name;
      b.querySelector('small').textContent = RW.RANKS[h.rank].name + ' · ' + RW.CLASSES[h.cls].label + (h.wounded ? ' · verwundet' : '');
      b.querySelector('.dc-items').textContent = h.items.length ? h.items.map((k) => RW.ABILITIES[k].name).join(', ') : '';
      b.addEventListener('click', () => {
        if (on) deploy.picked.delete(h.id);
        else if (deploy.picked.size < 4) deploy.picked.add(h.id);
        else { A.play('error'); return; }
        A.play('click');
        renderDeploy();
      });
      list.appendChild(b);
    });
    $('dep-go').disabled = deploy.picked.size === 0;
    $('dep-go').textContent = 'Einsatz beginnen (' + deploy.picked.size + '/4)';
  }

  // ---------- Schnelles Gefecht ----------
  function openQuick() {
    const q = app.quick;
    const bio = $('quick-biomes');
    bio.textContent = '';
    Object.keys(RW.BIOMES).forEach((k) => {
      const b = el('button', '', RW.BIOMES[k].label);
      b.type = 'button';
      b.dataset.quick = 'biome';
      b.dataset.val = k;
      bio.appendChild(b);
    });
    const cl = $('quick-classes');
    cl.textContent = '';
    Object.keys(RW.CLASSES).filter((k) => !RW.CLASSES[k].summon).forEach((k) => {
      const b = el('button', '', RW.CLASSES[k].label);
      b.type = 'button';
      b.dataset.quickClass = k;
      cl.appendChild(b);
    });
    syncQuick();
    show('screen-quick');
    void q;
  }

  function syncQuick() {
    const q = app.quick;
    document.querySelectorAll('[data-quick]').forEach((b) => b.classList.toggle('on', String(q[b.dataset.quick]) === b.dataset.val));
    document.querySelectorAll('[data-quick-class]').forEach((b) => b.classList.toggle('on', q.classes.includes(b.dataset.quickClass)));
    $('quick-go').disabled = q.classes.length === 0;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-quick],[data-quick-class]');
    if (!b) return;
    A.play('click');
    const q = app.quick;
    if (b.dataset.quick) q[b.dataset.quick] = b.dataset.val;
    else {
      const k = b.dataset.quickClass;
      const i = q.classes.indexOf(k);
      if (i >= 0) q.classes.splice(i, 1);
      else if (q.classes.length < 4) q.classes.push(k);
    }
    syncQuick();
  });

  function startQuick() {
    const q = app.quick;
    const rank = Number(q.rank);
    const used = new Set();
    const squad = q.classes.map((cls, i) => {
      const hero = RW.HEROES.find((h) => h.cls === cls && !used.has(h.name));
      const name = hero ? hero.name : RW.RECRUIT_NAMES[i * 3];
      used.add(name);
      const perks = [null, null];
      if (rank >= 1) perks[0] = RW.CLASSES[cls].perks[0][0];
      if (rank >= 2) perks[1] = RW.CLASSES[cls].perks[1][1];
      return { id: 'q' + i, name, cls, rank, xp: 0, kills: 0, perks, weapon: rank, armor: rank >= 2 ? 'chain' : rank >= 1 ? 'leather' : 'none', items: rank >= 1 ? ['potion'] : [], wounded: 0 };
    });
    const mission = RW.MapGen.generate({ type: q.type, biome: q.biome, seed: Math.floor(Math.random() * 1e9), threat: 1 + rank * 2 });
    startRun({ mission, squad, quick: true });
  }

  // ---------- Mission starten / beenden ----------
  function enterMenu() {
    if (app.game) { app.game.destroy(); app.game = null; }
    $('tipbox').classList.remove('show');
    app.paused = false;
    app.run = null;
    app.menuWorld = new RW.World(RW.MISSIONS[0], app.settings);
    app.menuWorld.map.activateFow(false);
    app.menuWorld.map.grid.visible = false;
    app.menuRig = new RW.CameraRig(app.camera, app.menuWorld.map);
    app.menuRig.focus(new THREE.Vector3(0, 0, 0), true);
    app.menuRig.goalDist = app.menuRig.dist = 34;
    app.menuRig.pitch = 0.55;
    app.menuRig.orbit = 0.05;
    renderer.toneMappingExposure = RW.MISSIONS[0].theme.exposure;
    refreshMenu();
    show('screen-menu');
    A.ambience('menu');
  }

  // Zurück vom Einsatz zum Lager: Menü-Welt im Hintergrund
  function backToCamp(tab) {
    enterMenu();
    openCampaign(tab || 'map');
  }

  function startRun(run) {
    app.run = run;
    $('tipbox').classList.remove('show');
    show('screen-loading');
    $('loading-name').textContent = run.mission.name;
    setTimeout(() => {
      if (app.game) app.game.destroy();
      app.game = null;
      app.menuWorld = null;
      app.paused = false;
      const m = run.mission;
      if (app.camp && !run.quick) app.settings.difficulty = app.camp.difficulty;
      renderer.toneMappingExposure = m.theme.exposure;
      try {
        app.game = new RW.Game(app, m, run.squad);
      } catch (err) {
        console.error(err);
        $('error').textContent = 'Die Mission konnte nicht geladen werden: ' + err.message;
        $('error').classList.add('show');
        return;
      }
      A.ambience(m.theme.sound);
      show(null);
    }, 60);
  }

  app.startRun = startRun;

  app.pause = function () {
    if (!app.game || app.game.over) return;
    app.paused = true;
    A.play('click');
    $('btn-quit').textContent = app.run && !app.run.quick ? 'Einsatz abbrechen (zurück ins Lager)' : 'Hauptmenü';
    show('screen-pause');
  };

  function resume() {
    app.paused = false;
    show(null);
  }

  function resultRow(box, label, value) {
    const row = el('div');
    row.append(el('span', '', label), el('strong', '', String(value)));
    box.appendChild(row);
  }

  function noteLine(box, icon, text, cls) {
    const d = el('div', cls || '');
    d.innerHTML = RW.icon(icon, 16) + '<span></span>';
    d.lastChild.textContent = text;
    box.appendChild(d);
  }

  app.missionEnded = function (result, game) {
    const run = app.run;
    const win = result.win;
    const m = run.mission;
    A.play(win ? 'victory' : 'defeat');
    const box = $('result-stats');
    box.textContent = '';
    resultRow(box, 'Runden', result.turns);
    resultRow(box, 'Besiegte Feinde', result.stats.kills);
    resultRow(box, 'Gefallene Helden', result.stats.lost);
    if (m.objective === 'evac') resultRow(box, 'Entkommen', result.stats.evacuated);
    if (m.objective === 'rescue') resultRow(box, 'Befreit', result.stats.rescued);
    const pbox = $('result-promos');
    pbox.textContent = '';
    let text = '';
    let finished = false;
    if (run.quick) {
      text = win ? 'Gut gekämpft, Kommandant.' : result.reason;
    } else {
      const rep = RW.Campaign.applyResult(app.camp, run.node, result);
      autosave();
      if (rep.gold) noteLine(pbox, 'coin', '+' + rep.gold + ' Gold', 'gold');
      if (rep.item) noteLine(pbox, 'bag', 'Beute: ' + rep.item);
      rep.promotions.forEach((t) => noteLine(pbox, 'star', t));
      rep.wounded.forEach((t) => noteLine(pbox, 'heal', 'Verwundet: ' + t, 'warn'));
      rep.dead.forEach((t) => noteLine(pbox, 'skull', t + ' ist gefallen und kehrt nicht zurück', 'dead'));
      if (rep.reinforced) noteLine(pbox, 'person', 'Zwei Freiwillige schließen sich der Runenwacht an');
      if (rep.promotions.length) setTimeout(() => A.play('promote'), 900);
      finished = rep.finished;
      if (rep.finished) text = 'Morgath ist vernichtet. Die Grenzlande sind frei – die Runenwacht hat ihren Schwur erfüllt.';
      else if (rep.chapterDone) text = 'Ein neues Kapitel beginnt. Auf der Weltkarte warten neue Einsätze.';
      else text = win ? (result.stats.lost ? 'Ein teuer erkaufter Sieg.' : 'Die Runenwacht kehrt siegreich ins Lager zurück.') : result.reason + ' Die Überlebenden kehren ins Lager zurück.';
    }
    $('result-title').textContent = win ? (finished ? 'Triumph' : 'Sieg') : 'Niederlage';
    $('result-sub').textContent = m.name;
    $('screen-result').classList.toggle('lose', !win);
    $('result-text').textContent = text;
    $('btn-next').style.display = run.quick ? 'none' : '';
    $('btn-retry').style.display = run.quick ? '' : 'none';
    show('screen-result');
    void game;
  };

  // ---------- Knöpfe ----------
  document.addEventListener('pointerdown', () => A.unlock(), { once: false });
  const on = (id, fn) => $(id).addEventListener('click', () => { A.unlock(); A.play('click'); fn(); });
  on('btn-continue', () => { if (app.camp) openCampaign('map'); });
  on('btn-new', () => {
    const b = $('btn-new');
    if (app.camp && !b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Wirklich? Alter Stand wird ersetzt'; return; }
    app.camp = RW.Campaign.create(app.settings.difficulty);
    selNode = null;
    autosave();
    refreshMenu();
    openCampaign('map');
  });
  on('btn-quick', openQuick);
  on('quick-back', () => show('screen-menu'));
  on('quick-go', startQuick);
  on('btn-save', () => { backTarget = 'screen-menu'; openSave(); });
  on('save-back', () => show('screen-menu'));
  on('save-copy', async () => {
    const t = $('save-code');
    t.select();
    let ok = false;
    try { await navigator.clipboard.writeText(t.value); ok = true; } catch (e) { try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
    $('save-msg').textContent = ok ? 'Code kopiert.' : 'Markiert – mit Strg+C kopieren.';
  });
  on('save-load', async () => {
    try {
      const s = RW.Campaign.validate(RW.Storage.fromCode($('save-import').value));
      app.camp = s;
      await RW.Campaign.save(s);
      refreshMenu();
      selNode = null;
      openCampaign('map');
    } catch (e) {
      $('save-msg').textContent = e.message;
      A.play('error');
    }
  });
  on('btn-settings', () => { backTarget = 'screen-menu'; syncSettingsUi(); show('screen-settings'); });
  on('btn-help', () => { backTarget = 'screen-menu'; show('screen-help'); });
  on('camp-menu', () => { refreshMenu(); show('screen-menu'); });
  document.querySelectorAll('#camp-tabs button').forEach((b) => b.addEventListener('click', () => { A.play('click'); openCampaign(b.dataset.tab); }));
  on('dep-back', () => openCampaign('map'));
  on('dep-go', () => {
    const squad = app.camp.roster.filter((h) => deploy.picked.has(h.id));
    if (!squad.length) return;
    startRun({ mission: deploy.mission, squad, node: deploy.node });
  });
  on('tip-ok', () => $('tipbox').classList.remove('show'));
  on('settings-back', () => show(backTarget));
  on('help-back', () => show(backTarget));
  on('btn-resume', resume);
  on('btn-restart', () => startRun(app.run));
  on('btn-pause-settings', () => { backTarget = 'screen-pause'; syncSettingsUi(); show('screen-settings'); });
  on('btn-pause-help', () => { backTarget = 'screen-pause'; show('screen-help'); });
  on('btn-quit', () => { if (app.run && !app.run.quick && app.camp) backToCamp('map'); else enterMenu(); });
  on('btn-next', () => backToCamp(app.camp && app.camp.roster.some((h) => RW.Campaign.pendingPerk(h) >= 0) ? 'troop' : 'map'));
  on('btn-retry', () => startQuick());
  on('btn-result-menu', enterMenu);
  on('btn-pause', () => app.pause());
  on('btn-sound', () => {
    app.settings.sound = !app.settings.sound;
    A.setEnabled(app.settings.sound);
    syncSettingsUi();
  });

  function syncSettingsUi() {
    document.querySelectorAll('[data-set]').forEach((b) => {
      b.classList.toggle('on', app.settings[b.dataset.set] === (b.dataset.val === 'true' ? true : b.dataset.val === 'false' ? false : b.dataset.val));
    });
    $('btn-sound').innerHTML = RW.icon(app.settings.sound ? 'sound' : 'mute', 20);
  }

  document.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => {
    A.unlock();
    A.play('click');
    const v = b.dataset.val === 'true' ? true : b.dataset.val === 'false' ? false : b.dataset.val;
    app.settings[b.dataset.set] = v;
    if (b.dataset.set === 'quality') applyQuality();
    if (b.dataset.set === 'sound') A.setEnabled(v);
    syncSettingsUi();
  }));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && app.paused && $('screen-pause').classList.contains('show')) resume();
  });

  // ---------- Schleife ----------
  let last = performance.now();
  let time = 0;
  const size = new THREE.Vector2();
  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const world = currentWorld();
    if (!world) return;
    if (!app.paused) {
      time += dt;
      if (app.game) app.game.update(dt, time);
      else if (app.menuRig) { app.menuRig.update(dt); world.update(dt, time, app.camera); }
    }
    renderer.getDrawingBufferSize(size);
    world.fx.setScale(size.y, app.camera);
    if (composer && app.settings.quality !== 'low') {
      renderPass.scene = world.scene;
      bloom.strength = app.settings.quality === 'high' ? 0.6 : 0.45;
      composer.render();
    } else {
      renderer.render(world.scene, app.camera);
    }
  }

  applyQuality();
  syncSettingsUi();
  enterMenu();
  frame();
  // Anmeldung bei PlayGrid kann sich ändern: Spielstand neu laden
  RW.Storage.onChange = async () => {
    const s = await RW.Campaign.load();
    if (s) app.camp = s;
    if (!app.game) refreshMenu();
  };
  RW.Storage.ready.then(async () => {
    app.camp = await RW.Campaign.load();
    refreshMenu();
    $('loading-intro').classList.add('hide');
  });
})();
