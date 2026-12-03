// Runenwacht – Start, Menüs, Einstellungen, Render-Schleife
(function () {
  const $ = (id) => document.getElementById(id);
  const A = RW.Audio;

  const app = {
    canvas: $('game'),
    settings: { quality: window.innerWidth < 900 ? 'medium' : 'high', difficulty: 'normal', sound: true, actionCam: true, fastEnemy: false },
    roster: RW.HEROES.map((h) => ({ name: h.name, cls: h.cls, xp: 0, rank: 0, kills: 0, missions: 0 })),
    tips: new Set(),
    paused: false,
    game: null,
    menuWorld: null,
    completed: new Set(),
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
  const screens = ['screen-menu', 'screen-missions', 'screen-settings', 'screen-help', 'screen-pause', 'screen-result', 'screen-loading', 'screen-squad'];
  let backTarget = 'screen-menu';
  function show(id) {
    screens.forEach((s) => $(s).classList.toggle('show', s === id));
    document.body.classList.toggle('in-game', !!app.game && !id);
    document.body.classList.toggle('in-menu', !app.game);
  }

  function buildMissionCards() {
    const list = $('mission-list');
    list.textContent = '';
    RW.MISSIONS.forEach((m, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mission-card m-' + m.id + (app.completed.has(m.id) ? ' done' : '');
      card.innerHTML = '<div class="mc-num">' + ['I', 'II', 'III', 'IV', 'V'][i] + '</div>' +
        '<div class="mc-body"><div class="mc-name"></div><div class="mc-place"></div><p class="mc-desc"></p>' +
        '<div class="mc-obj">' + RW.icon(m.objective === 'evac' ? 'exit' : m.objective === 'boss' ? 'crown' : m.objective === 'survive' ? 'shield' : 'flag', 16) + '<span></span></div></div>' +
        (app.completed.has(m.id) ? '<div class="mc-done">' + RW.icon('check', 18) + ' Geschafft</div>' : '');
      card.querySelector('.mc-name').textContent = m.name;
      card.querySelector('.mc-place').textContent = m.place;
      card.querySelector('.mc-desc').textContent = m.desc;
      card.querySelector('.mc-obj span').textContent = m.objectiveText;
      card.addEventListener('click', () => { A.play('click'); startMission(i); });
      list.appendChild(card);
    });
  }

  // ---------- Truppe ----------
  function buildSquad() {
    const list = $('squad-list');
    list.textContent = '';
    app.roster.forEach((r) => {
      const info = RW.CLASSES[r.cls];
      const rk = RW.RANKS[r.rank];
      const next = RW.RANKS[r.rank + 1];
      const hex = '#' + info.color.toString(16).padStart(6, '0');
      const card = document.createElement('div');
      card.className = 'squad-card';
      const pct = next ? Math.round((r.xp - rk.xp) / (next.xp - rk.xp) * 100) : 100;
      card.innerHTML = '<div class="sq-head"><div class="portrait big" style="--c:' + hex + '">' + RW.icon(info.icon, 34) +
        (r.rank ? '<span class="rank-badge">' + RW.icon(r.rank === 1 ? 'rank1' : 'rank2', 16) + '</span>' : '') + '</div>' +
        '<div><div class="sq-name"></div><div class="sq-rank"></div></div></div>' +
        '<div class="xp"><div class="xp-fill" style="width:' + pct + '%"></div></div><div class="xp-text"></div>' +
        '<div class="sq-stats"></div><div class="sq-abilities"></div>';
      card.querySelector('.sq-name').textContent = r.name;
      card.querySelector('.sq-rank').textContent = rk.name + ' · ' + info.label;
      card.querySelector('.xp-text').textContent = next ? r.xp + ' / ' + next.xp + ' EP bis ' + next.name : r.xp + ' EP · höchster Rang';
      const stats = [['LP', info.hp + rk.hp], ['Zielen', info.attack.aim + rk.aim], ['Bewegung', info.mobility], ['Besiegt', r.kills]];
      const st = card.querySelector('.sq-stats');
      stats.forEach(([a, b]) => { const d = document.createElement('div'); d.innerHTML = '<span></span><strong></strong>'; d.firstChild.textContent = a; d.lastChild.textContent = String(b); st.appendChild(d); });
      const ab = card.querySelector('.sq-abilities');
      const keys = info.abilities.slice();
      keys.splice(1, 0, info.promo);
      keys.forEach((k) => {
        const A2 = RW.ABILITIES[k];
        const locked = A2.promo && r.rank < 1;
        const row = document.createElement('div');
        row.className = 'sq-ab' + (locked ? ' locked' : '') + (A2.promo ? ' promo' : '');
        row.innerHTML = RW.icon(locked ? 'lock' : (k === 'attack' ? info.attack.icon : A2.icon), 18) + '<span></span>';
        row.lastChild.textContent = (k === 'attack' ? info.attack.name : A2.name) + (locked ? ' – ab Veteran' : '');
        row.title = k === 'attack' ? info.attack.desc : A2.desc;
        ab.appendChild(row);
      });
      list.appendChild(card);
    });
  }

  function syncSettingsUi() {
    document.querySelectorAll('[data-set]').forEach((b) => {
      b.classList.toggle('on', app.settings[b.dataset.set] === (b.dataset.val === 'true' ? true : b.dataset.val === 'false' ? false : b.dataset.val));
    });
    $('btn-sound').innerHTML = RW.icon(app.settings.sound ? 'sound' : 'mute', 20);
  }

  // ---------- Menü-Hintergrund ----------
  function enterMenu() {
    if (app.game) { app.game.destroy(); app.game = null; }
    $('tipbox').classList.remove('show');
    app.paused = false;
    app.menuWorld = new RW.World(RW.MISSIONS[0], app.settings);
    app.menuWorld.map.activateFow(false);
    app.menuWorld.map.grid.visible = false;
    app.menuRig = new RW.CameraRig(app.camera, app.menuWorld.map);
    app.menuRig.focus(new THREE.Vector3(0, 0, 0), true);
    app.menuRig.goalDist = app.menuRig.dist = 34;
    app.menuRig.pitch = 0.55;
    app.menuRig.orbit = 0.05;
    renderer.toneMappingExposure = RW.MISSIONS[0].theme.exposure;
    show('screen-menu');
    A.ambience('menu');
  }

  function startMission(i) {
    $('tipbox').classList.remove('show');
    show('screen-loading');
    $('loading-name').textContent = RW.MISSIONS[i].name;
    setTimeout(() => {
      if (app.game) app.game.destroy();
      app.game = null;
      app.menuWorld = null;
      app.paused = false;
      const m = RW.MISSIONS[i];
      renderer.toneMappingExposure = m.theme.exposure;
      app.game = new RW.Game(app, i);
      A.ambience(m.theme.sound);
      show(null);
    }, 60);
  }

  app.pause = function () {
    if (!app.game || app.game.over) return;
    app.paused = true;
    A.play('click');
    show('screen-pause');
  };

  function resume() {
    app.paused = false;
    show(null);
  }

  app.missionEnded = function (win, stats, idx, game) {
    const m = RW.MISSIONS[idx];
    if (win) app.completed.add(m.id);
    A.play(win ? 'victory' : 'defeat');
    // Erfahrung verteilen
    const promos = [];
    app.roster.forEach((r) => {
      const u = game.heroes.find((h) => h.name === r.name);
      const kills = game.heroKills[r.name] || 0;
      let gain = kills;
      if (win && u && !u.dead) gain += 1;
      r.kills += kills;
      r.missions++;
      r.xp += gain;
      const nr = RW.rankFor(r.xp);
      if (nr > r.rank) {
        r.rank = nr;
        const info = RW.CLASSES[r.cls];
        promos.push(r.name + ' ist jetzt ' + RW.RANKS[nr].name + (nr === 1 ? ' – neu: ' + RW.ABILITIES[info.promo].name : ' – mehr LP, Zielen und Krit'));
      }
    });
    const pbox = $('result-promos');
    pbox.textContent = '';
    promos.forEach((t) => { const d = document.createElement('div'); d.innerHTML = RW.icon('star', 16) + '<span></span>'; d.lastChild.textContent = t; pbox.appendChild(d); });
    if (promos.length) setTimeout(() => A.play('promote'), 900);
    $('result-title').textContent = win ? 'Sieg' : 'Niederlage';
    $('result-sub').textContent = m.name;
    $('screen-result').classList.toggle('lose', !win);
    const lines = [
      ['Runden', stats.turns],
      ['Besiegte Feinde', stats.kills],
      ['Gefallene Helden', stats.lost],
    ];
    if (m.objective === 'evac') lines.push(['Entkommen', stats.evacuated]);
    const box = $('result-stats');
    box.textContent = '';
    lines.forEach(([a, b]) => {
      const row = document.createElement('div');
      const l = document.createElement('span');
      l.textContent = a;
      const v = document.createElement('strong');
      v.textContent = String(b);
      row.append(l, v);
      box.appendChild(row);
    });
    $('result-text').textContent = win
      ? (stats.lost ? 'Ein teuer erkaufter Sieg. ' : '') + (idx < RW.MISSIONS.length - 1 ? 'Die Runenwacht zieht weiter.' : 'Die Grenzlande sind sicher – für den Moment.')
      : 'Die Runenwacht wurde geschlagen. Versucht es erneut.';
    $('btn-next').style.display = win && idx < RW.MISSIONS.length - 1 ? '' : 'none';
    app.resultIdx = idx;
    show('screen-result');
  };

  // ---------- Knöpfe ----------
  document.addEventListener('pointerdown', () => A.unlock(), { once: false });
  const on = (id, fn) => $(id).addEventListener('click', () => { A.unlock(); A.play('click'); fn(); });
  on('btn-campaign', () => { buildMissionCards(); show('screen-missions'); });
  on('btn-settings', () => { backTarget = 'screen-menu'; syncSettingsUi(); show('screen-settings'); });
  on('btn-help', () => { backTarget = 'screen-menu'; show('screen-help'); });
  on('missions-back', () => show('screen-menu'));
  on('btn-squad', () => { buildSquad(); backTarget = 'screen-menu'; show('screen-squad'); });
  on('btn-missions-squad', () => { buildSquad(); backTarget = 'screen-missions'; show('screen-squad'); });
  on('squad-back', () => show(backTarget));
  on('btn-result-squad', () => { buildSquad(); backTarget = 'screen-result'; show('screen-squad'); });
  on('tip-ok', () => $('tipbox').classList.remove('show'));
  on('settings-back', () => show(backTarget));
  on('help-back', () => show(backTarget));
  on('btn-resume', resume);
  on('btn-restart', () => startMission(app.game.missionIndex));
  on('btn-pause-settings', () => { backTarget = 'screen-pause'; syncSettingsUi(); show('screen-settings'); });
  on('btn-pause-help', () => { backTarget = 'screen-pause'; show('screen-help'); });
  on('btn-quit', enterMenu);
  on('btn-next', () => startMission(app.resultIdx + 1));
  on('btn-retry', () => startMission(app.resultIdx));
  on('btn-result-menu', enterMenu);
  on('btn-pause', () => app.pause());
  on('btn-sound', () => {
    app.settings.sound = !app.settings.sound;
    A.setEnabled(app.settings.sound);
    syncSettingsUi();
  });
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
  $('loading-intro').classList.add('hide');
  frame();
})();
