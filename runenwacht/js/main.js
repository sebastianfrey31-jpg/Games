// Runenwacht – Hauptprogramm: Szene, Eingabe, HUD und Spielschleife
(function () {
  const T = RW.TILE;
  const COLOR_ONE = 0x4fa3ff;  // mit 1 Aktion erreichbar
  const COLOR_TWO = 0xffc84a;  // mit 2 Aktionen erreichbar
  const COLOR_BAD = 0xff6b5a;

  const $ = (id) => document.getElementById(id);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
  } catch (e) {
    $('error').textContent = 'WebGL wird von diesem Browser nicht unterstützt. Runenwacht braucht WebGL.';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // ---------- Szene ----------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2233);
  scene.fog = new THREE.Fog(0x1a2233, 45, 95);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 200);

  scene.add(new THREE.HemisphereLight(0xb8c8ff, 0x2a2416, 0.9));
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.2);
  sun.position.set(-18, 30, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 80 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const map = new RW.Map(scene);
  const rig = new RW.CameraRig(camera, map);

  // ---------- Einheiten ----------
  const heroes = RW.HEROES.map((def, i) => {
    const s = map.spawns[i];
    return new RW.Unit(def, map, scene, s.x, s.z, 'hero');
  });
  let enemies = RW.ENEMIES.map((def) => new RW.Unit(def, map, scene, def.x, def.z, 'enemy'));
  const dyingUnits = [];

  function unitAt(x, z) {
    return heroes.find((u) => u.x === x && u.z === z) || enemies.find((u) => u.x === x && u.z === z) || null;
  }

  // ---------- Markierungen ----------
  const flatPlane = new THREE.PlaneGeometry(T * 0.92, T * 0.92);
  flatPlane.rotateX(-Math.PI / 2);
  const matOne = new THREE.MeshBasicMaterial({ color: COLOR_ONE, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  const matTwo = new THREE.MeshBasicMaterial({ color: COLOR_TWO, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
  const rangeGroup = new THREE.Group();
  scene.add(rangeGroup);

  const cursorMat = new THREE.LineBasicMaterial({ color: 0xffffff, toneMapped: false });
  const cursor = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.95, 0, -0.95), new THREE.Vector3(0.95, 0, -0.95),
    new THREE.Vector3(0.95, 0, 0.95), new THREE.Vector3(-0.95, 0, 0.95),
  ]), cursorMat);
  cursor.visible = false;
  scene.add(cursor);

  const pathGroup = new THREE.Group();
  scene.add(pathGroup);
  const dotGeo = new THREE.CircleGeometry(0.16, 12);
  dotGeo.rotateX(-Math.PI / 2);

  const coverGroup = new THREE.Group();
  scene.add(coverGroup);
  const coverFull = new THREE.MeshBasicMaterial({ color: 0x6fc3ff, transparent: true, opacity: 0.85 });
  const coverHalf = new THREE.MeshBasicMaterial({ color: 0xb8e1ff, transparent: true, opacity: 0.7 });

  function makeRing(color) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })
    );
    r.position.y = 0.04;
    r.visible = false;
    scene.add(r);
    return r;
  }
  const ring = makeRing(0xf1d48a);
  const targetRing = makeRing(0xff4a3a);

  const aimLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff6b5a, toneMapped: false }));
  aimLine.visible = false;
  scene.add(aimLine);

  const projectiles = [];

  // ---------- Spielzustand ----------
  let turn = 1;
  let selected = null;
  let reach = null;
  let busy = false;
  let hoverTile = null;
  let mode = 'move';
  let targeting = null; // { list, idx }
  let gameOver = false;

  function clearGroup(g) {
    while (g.children.length) g.remove(g.children[0]);
  }

  function computeReach(unit) {
    return RW.findReachable(map, { x: unit.x, z: unit.z }, unit.ap * unit.mobility,
      (x, z) => { const u = unitAt(x, z); return u && u !== unit; });
  }

  function showRange() {
    clearGroup(rangeGroup);
    if (!selected || !reach || mode !== 'move') return;
    reach.dist.forEach((d, k) => {
      if (d === 0) return;
      const tile = new THREE.Mesh(flatPlane, d <= selected.mobility + 1e-6 ? matOne : matTwo);
      tile.position.copy(map.toWorld(k % map.w, Math.floor(k / map.w), 0.03));
      rangeGroup.add(tile);
    });
  }

  function select(unit, focusCamera) {
    if (mode === 'target') exitTarget(true);
    selected = unit;
    reach = unit && unit.ap > 0 ? computeReach(unit) : null;
    showRange();
    updateHover();
    if (unit && focusCamera) rig.focus(unit.mesh.position);
    updateHud();
  }

  function selectNext(fromStart) {
    const startIdx = fromStart || !selected ? -1 : heroes.indexOf(selected);
    for (let i = 1; i <= heroes.length; i++) {
      const u = heroes[(startIdx + i + heroes.length) % heroes.length];
      if (u.ap > 0) { select(u, true); return; }
    }
    select(null);
  }

  function hideMoveHelpers() {
    clearGroup(rangeGroup);
    clearGroup(pathGroup);
    clearGroup(coverGroup);
    cursor.visible = false;
  }

  function moveSelected(x, z) {
    const cost = RW.costTo(reach, x, z);
    if (!isFinite(cost) || cost === 0) return;
    const path = RW.buildPath(reach, x, z);
    if (!path.length) return;
    const unit = selected;
    unit.ap -= cost <= unit.mobility + 1e-6 ? 1 : 2;
    unit.hunkered = false;
    busy = true;
    reach = null;
    hideMoveHelpers();
    updateHud();
    unit.startMove(path, () => {
      busy = false;
      if (unit.ap > 0) select(unit, false);
      else selectNext();
    });
  }

  function endTurn() {
    if (busy || gameOver) return;
    if (mode === 'target') exitTarget(true);
    turn++;
    heroes.forEach((u) => { u.ap = 2; u.hunkered = false; });
    showBanner('Runde ' + turn);
    selectNext(true);
  }

  // ---------- Angriff ----------
  function targetsFor(hero) {
    return enemies
      .map((e) => ({ e, info: RW.hitChance(map, hero, e) }))
      .filter((t) => t.info.ok)
      .sort((a, b) => b.info.chance - a.info.chance);
  }

  function enterTarget(preferred) {
    if (!selected || selected.ap <= 0 || busy) return;
    const list = targetsFor(selected);
    if (!list.length) {
      flashHint('Kein Gegner in Reichweite und Sicht');
      return;
    }
    mode = 'target';
    let idx = preferred ? list.findIndex((t) => t.e === preferred) : 0;
    if (idx < 0) idx = 0;
    targeting = { list, idx };
    hideMoveHelpers();
    $('tile-info').textContent = '';
    showTarget();
  }

  function exitTarget(silent) {
    mode = 'move';
    targeting = null;
    targetRing.visible = false;
    aimLine.visible = false;
    $('target-panel').classList.remove('show');
    if (!silent) {
      if (selected) rig.focus(selected.mesh.position);
      showRange();
      updateHud();
    }
  }

  function cycleTarget(dir) {
    if (!targeting) return;
    const n = targeting.list.length;
    targeting.idx = (targeting.idx + dir + n) % n;
    showTarget();
  }

  function showTarget() {
    const { e, info } = targeting.list[targeting.idx];
    selected.faceTo(e.x, e.z);
    targetRing.visible = true;
    targetRing.position.set(e.mesh.position.x, 0.05, e.mesh.position.z);
    aimLine.geometry.setFromPoints([selected.mesh.position.clone().setY(1.2), e.mesh.position.clone().setY(1.1)]);
    aimLine.visible = true;
    rig.focus(selected.mesh.position.clone().lerp(e.mesh.position, 0.5));

    $('tp-title').textContent = selected.attack.name + ' → ' + e.name;
    $('tp-chance').textContent = info.chance + '%';
    $('tp-crit').textContent = 'Krit ' + info.crit + '%';
    $('tp-dmg').textContent = 'Schaden ' + info.dmg[0] + '–' + info.dmg[1];
    const list = $('tp-parts');
    list.textContent = '';
    info.parts.forEach((p) => {
      const li = document.createElement('li');
      const a = document.createElement('span');
      a.textContent = p.label;
      const b = document.createElement('span');
      b.textContent = (p.value > 0 && p.label !== 'Zielen' ? '+' : '') + p.value;
      b.className = p.value < 0 ? 'neg' : 'pos';
      li.append(a, b);
      list.appendChild(li);
    });
    $('tp-count').textContent = targeting.list.length > 1
      ? 'Ziel ' + (targeting.idx + 1) + '/' + targeting.list.length + ' · Tab wechseln' : '';
    $('target-panel').classList.add('show');
    updateHud();
  }

  function fire() {
    if (mode !== 'target' || busy) return;
    const hero = selected;
    const { e: target, info } = targeting.list[targeting.idx];
    const result = RW.rollAttack(info);
    exitTarget(true);
    busy = true;
    hero.ap = 0;
    hero.hunkered = false;
    hero.faceTo(target.x, target.z);
    updateHud();

    const done = () => resolveAttack(target, result);
    if (hero.attack.melee) {
      hero.lunge(target, done);
    } else {
      const from = hero.mesh.position.clone().setY(1.2);
      let to = target.mesh.position.clone().setY(1.1);
      if (!result.hit) {
        const dir = to.clone().sub(from).normalize();
        const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((Math.random() < 0.5 ? -1 : 1) * 1.1);
        to = to.add(side).addScaledVector(dir, 3);
      }
      const mesh = RW.makeProjectile(hero.attack.projectile);
      mesh.position.copy(from);
      mesh.lookAt(to);
      scene.add(mesh);
      projectiles.push({ mesh, from, to, t: 0, dur: Math.max(0.25, from.distanceTo(to) / 28), onDone: done });
    }
  }

  function resolveAttack(target, result) {
    if (!result.hit) {
      floatText(target.headPos, 'Verfehlt', 'miss');
    } else {
      target.hp = Math.max(0, target.hp - result.dmg);
      floatText(target.headPos, (result.crit ? 'Kritisch! ' : '') + '−' + result.dmg, result.crit ? 'crit' : 'hit');
      if (target.hp <= 0) {
        enemies = enemies.filter((u) => u !== target);
        dyingUnits.push(target);
        removeLabel(target);
        target.die(() => {
          const i = dyingUnits.indexOf(target);
          if (i >= 0) dyingUnits.splice(i, 1);
        });
      } else {
        target.flinch();
      }
    }
    updateHud();
    setTimeout(() => {
      busy = false;
      if (!enemies.length) { victory(); return; }
      selectNext();
    }, 900);
  }

  function hunker() {
    if (!selected || selected.ap <= 0 || busy || gameOver) return;
    if (mode === 'target') exitTarget(true);
    selected.hunkered = true;
    selected.ap = 0;
    floatText(selected.headPos, 'Abgeduckt', 'info');
    selectNext();
  }

  function victory() {
    gameOver = true;
    select(null);
    $('victory').classList.add('show');
  }

  // ---------- Hover: Pfad, Cursor, Deckung ----------
  function updateHover() {
    clearGroup(pathGroup);
    clearGroup(coverGroup);
    if (!hoverTile || busy || mode !== 'move' || gameOver) {
      cursor.visible = false;
      if (mode !== 'target') $('tile-info').textContent = '';
      return;
    }
    const { x, z } = hoverTile;
    cursor.visible = true;
    cursor.position.copy(map.toWorld(x, z, 0.06));

    const t = map.type(x, z);
    const unit = unitAt(x, z);
    let info = t.name;
    if (t.cover === 2) info += ' – volle Deckung';
    else if (t.cover === 1) info += ' – halbe Deckung';

    const cost = reach ? RW.costTo(reach, x, z) : Infinity;
    if (unit && unit.side === 'enemy') {
      info = unit.name + ' · ' + unit.hp + '/' + unit.maxHp + ' LP';
      if (selected && selected.ap > 0) {
        const hc = RW.hitChance(map, selected, unit);
        info += hc.ok ? ' · Treffer ' + hc.chance + '% – klicken zum Angreifen' : ' · ' + hc.reason;
        cursorMat.color.setHex(hc.ok ? COLOR_BAD : 0x888888);
      } else {
        cursorMat.color.setHex(COLOR_BAD);
      }
    } else if (unit) {
      info = unit.name + ' (' + unit.info.label + ') · ' + unit.hp + '/' + unit.maxHp + ' LP';
      cursorMat.color.setHex(0xf1d48a);
    } else if (selected && isFinite(cost) && cost > 0) {
      const one = cost <= selected.mobility + 1e-6;
      const color = one ? COLOR_ONE : COLOR_TWO;
      cursorMat.color.setHex(color);
      info += ' · ' + (one ? '1 Aktion' : '2 Aktionen');
      drawPath(RW.buildPath(reach, x, z), color);
      drawCover(x, z);
    } else if (selected && !map.walkable(x, z)) {
      cursorMat.color.setHex(COLOR_BAD);
    } else {
      cursorMat.color.setHex(0xffffff);
    }
    $('tile-info').textContent = info;
  }

  function drawPath(path, color) {
    const pts = [selected.mesh.position.clone().setY(0.12)];
    path.forEach((p) => pts.push(map.toWorld(p.x, p.z, 0.12)));
    pathGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color })));
    const dotMat = new THREE.MeshBasicMaterial({ color });
    path.forEach((p) => {
      const d = new THREE.Mesh(dotGeo, dotMat);
      d.position.copy(map.toWorld(p.x, p.z, 0.08));
      pathGroup.add(d);
    });
  }

  // Schild-Symbole an den Seiten mit Deckung
  function drawCover(x, z) {
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
      const c = map.cover(x + dx, z + dz);
      if (!c) return;
      const h = c === 2 ? 0.9 : 0.5;
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.9, h, 0.06), c === 2 ? coverFull : coverHalf);
      const p = map.toWorld(x, z);
      shield.position.set(p.x + dx * (T / 2 - 0.15), 0.25 + h / 2, p.z + dz * (T / 2 - 0.15));
      if (dx !== 0) shield.rotation.y = Math.PI / 2;
      coverGroup.add(shield);
    });
  }

  // ---------- Lebensbalken und schwebende Texte ----------
  const labels = new Map();
  function labelFor(u) {
    if (labels.has(u)) return labels.get(u);
    const el = document.createElement('div');
    el.className = 'bar ' + u.side;
    const pips = [];
    for (let i = 0; i < u.maxHp; i++) {
      const p = document.createElement('span');
      el.appendChild(p);
      pips.push(p);
    }
    $('labels').appendChild(el);
    const l = { el, pips, hp: -1 };
    labels.set(u, l);
    return l;
  }
  function removeLabel(u) {
    const l = labels.get(u);
    if (l) { l.el.remove(); labels.delete(u); }
  }

  const tmpV = new THREE.Vector3();
  function toScreen(v) {
    tmpV.copy(v).project(camera);
    return { x: (tmpV.x + 1) / 2 * window.innerWidth, y: (1 - tmpV.y) / 2 * window.innerHeight, visible: tmpV.z < 1 };
  }

  function updateLabels() {
    heroes.concat(enemies).forEach((u) => {
      const l = labelFor(u);
      if (l.hp !== u.hp) {
        l.pips.forEach((p, i) => p.classList.toggle('on', i < u.hp));
        l.hp = u.hp;
      }
      const s = toScreen(u.headPos);
      l.el.style.display = s.visible ? '' : 'none';
      l.el.style.transform = 'translate(' + (s.x - l.el.offsetWidth / 2) + 'px,' + s.y + 'px)';
      l.el.classList.toggle('hunker', u.hunkered);
    });
  }

  const floats = [];
  function floatText(worldPos, text, kind) {
    const el = document.createElement('div');
    el.className = 'float ' + kind;
    el.textContent = text;
    $('labels').appendChild(el);
    floats.push({ el, pos: worldPos.clone(), t: 0 });
  }
  function updateFloats(dt) {
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.t += dt;
      const s = toScreen(f.pos);
      f.el.style.transform = 'translate(' + (s.x - f.el.offsetWidth / 2) + 'px,' + (s.y - 20 - f.t * 40) + 'px)';
      f.el.style.opacity = String(Math.max(0, 1 - Math.max(0, f.t - 0.9) / 0.6));
      if (f.t > 1.5) { f.el.remove(); floats.splice(i, 1); }
    }
  }

  // ---------- Eingabe ----------
  const canvas = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const mouse = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const keys = {};
  let drag = null;

  // Erst die Figuren treffen (sie sind hoch), sonst den Boden
  function pickTile(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    mouse.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);
    const units = heroes.concat(enemies);
    const hits = raycaster.intersectObjects(units.map((u) => u.mesh), true);
    if (hits.length) {
      const u = units.find((un) => {
        for (let o = hits[0].object; o; o = o.parent) if (o === un.mesh) return true;
        return false;
      });
      if (u) return { x: u.x, z: u.z };
    }
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
    return map.toTile(hit);
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    drag = { x: e.clientX, y: e.clientY, button: e.button, moved: false };
  });

  window.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
      if (drag.moved) {
        const f = rig.dist * 0.0022;
        rig.pan(-dx * f, dy * f);
        drag.x = e.clientX;
        drag.y = e.clientY;
      }
    }
    if (e.target !== canvas) return;
    const tile = pickTile(e.clientX, e.clientY);
    const changed = (tile && hoverTile) ? (tile.x !== hoverTile.x || tile.z !== hoverTile.z) : tile !== hoverTile;
    if (changed) {
      hoverTile = tile;
      updateHover();
    }
  });

  window.addEventListener('pointerup', (e) => {
    const d = drag;
    drag = null;
    if (!d || d.moved || e.target !== canvas || busy || gameOver) return;
    if (d.button === 2 && mode === 'target') { exitTarget(); return; }
    if (d.button !== 0) return;
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    const unit = unitAt(tile.x, tile.z);
    if (mode === 'target') {
      const idx = unit ? targeting.list.findIndex((t) => t.e === unit) : -1;
      if (idx >= 0) {
        if (idx === targeting.idx) fire();
        else { targeting.idx = idx; showTarget(); }
      }
      return;
    }
    if (unit && unit.side === 'hero') select(unit, true);
    else if (unit && unit.side === 'enemy') {
      if (selected && selected.ap > 0) {
        const hc = RW.hitChance(map, selected, unit);
        if (hc.ok) enterTarget(unit);
        else flashHint(hc.reason);
      }
    } else if (selected && reach) moveSelected(tile.x, tile.z);
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    rig.zoom(Math.sign(e.deltaY) * 3);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (gameOver) return;
    if (k === 'q') rig.rotate(-1);
    else if (k === 'e') rig.rotate(1);
    else if (k === 'tab') {
      e.preventDefault();
      if (mode === 'target') cycleTarget(e.shiftKey ? -1 : 1);
      else if (!busy) selectNext();
    } else if (k === 'enter') { if (mode === 'target') fire(); else endTurn(); }
    else if (k === '1') { if (mode === 'target') fire(); else enterTarget(); }
    else if (k === '2') hunker();
    else if (k === ' ') { e.preventDefault(); if (selected) rig.focus(selected.mesh.position); }
    else if (k === 'escape') { if (mode === 'target') exitTarget(); else if (!busy) select(null); }
    else if (k.startsWith('arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  $('end-turn').addEventListener('click', endTurn);
  $('btn-attack').addEventListener('click', () => { if (mode === 'target') fire(); else enterTarget(); });
  $('btn-hunker').addEventListener('click', hunker);
  $('tp-fire').addEventListener('click', fire);
  $('tp-cancel').addEventListener('click', () => exitTarget());
  $('restart').addEventListener('click', () => window.location.reload());

  // ---------- HUD ----------
  const cards = heroes.map((u) => {
    const card = document.createElement('div');
    card.className = 'unit-card';
    const name = document.createElement('div');
    name.className = 'name';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = '#' + u.info.color.toString(16).padStart(6, '0');
    name.append(sw, document.createTextNode(u.name));
    const cls = document.createElement('div');
    cls.className = 'cls';
    cls.textContent = u.info.label;
    const hp = document.createElement('div');
    hp.className = 'hp';
    const hpFill = document.createElement('div');
    hp.appendChild(hpFill);
    const ap = document.createElement('div');
    ap.className = 'ap';
    const pips = [document.createElement('span'), document.createElement('span')];
    pips.forEach((p) => ap.appendChild(p));
    card.append(name, cls, hp, ap);
    card.addEventListener('click', () => { if (!busy && !gameOver) select(u, true); });
    $('unit-cards').appendChild(card);
    return { u, card, hpFill, pips };
  });

  let hintTimer = null;
  let hintFlash = '';
  function flashHint(text) {
    hintFlash = text;
    updateHud();
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hintFlash = ''; updateHud(); }, 1800);
  }

  function updateHud() {
    $('turn-label').textContent = 'Runde ' + turn + ' · Gegner: ' + enemies.length;
    cards.forEach(({ u, card, hpFill, pips }) => {
      card.classList.toggle('selected', u === selected);
      card.classList.toggle('done', u.ap === 0);
      hpFill.style.width = (u.hp / u.maxHp * 100) + '%';
      pips.forEach((p, i) => p.classList.toggle('on', i < u.ap));
    });
    const allDone = heroes.every((u) => u.ap === 0);
    $('end-turn').classList.toggle('pulse', allDone && !gameOver);

    const canAct = selected && selected.ap > 0 && !busy && !gameOver;
    $('action-bar').classList.toggle('show', !!canAct);
    if (canAct) {
      $('btn-attack-name').textContent = mode === 'target' ? 'Feuer!' : selected.attack.name;
      $('btn-attack').disabled = mode !== 'target' && !targetsFor(selected).length;
    }

    let hint;
    if (gameOver) hint = '';
    else if (hintFlash) hint = hintFlash;
    else if (mode === 'target') hint = 'Ziel bestätigen: Enter oder Klick auf das Ziel · Esc abbrechen';
    else if (allDone) hint = 'Alle Einheiten haben gehandelt – Runde beenden';
    else if (selected && selected.ap > 0) hint = 'Bewegen: blau = 1 Aktion, gelb = 2 · Gegner anklicken = Angriff';
    else hint = 'Einheit auswählen';
    $('hint').textContent = hint;
  }

  let bannerTimer = null;
  function showBanner(text) {
    const b = $('banner');
    b.textContent = text;
    b.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.remove('show'), 1400);
  }

  // ---------- Größe ----------
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // Kleiner Zugriff für Tests in der Browser-Konsole
  RW.state = { heroes, camera, map, get enemies() { return enemies; }, get mode() { return mode; }, get busy() { return busy; } };

  // ---------- Start ----------
  canvas.tabIndex = 0;
  rig.focus(heroes[0].mesh.position, true);
  select(heroes[0], false);
  showBanner('Die Runenwacht rückt aus');

  // ---------- Spielschleife ----------
  let last = performance.now();
  let time = 0;
  function frame() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;

    const panSpeed = 18 * (rig.dist / 26) * dt;
    let px = 0;
    let pz = 0;
    if (keys.a || keys.arrowleft) px -= 1;
    if (keys.d || keys.arrowright) px += 1;
    if (keys.w || keys.arrowup) pz += 1;
    if (keys.s || keys.arrowdown) pz -= 1;
    if (px || pz) rig.pan(px * panSpeed, pz * panSpeed);

    heroes.forEach((u) => u.update(dt, time));
    enemies.forEach((u) => u.update(dt, time));
    dyingUnits.forEach((u) => u.update(dt, time));
    if (busy && selected && selected.moving) rig.focus(selected.mesh.position);

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      p.mesh.position.lerpVectors(p.from, p.to, k);
      p.mesh.position.y += Math.sin(k * Math.PI) * 0.4;
      if (k >= 1) {
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
        p.onDone();
      }
    }

    if (selected) {
      ring.visible = true;
      ring.position.x = selected.mesh.position.x;
      ring.position.z = selected.mesh.position.z;
      ring.material.opacity = 0.6 + Math.sin(time * 4) * 0.3;
    } else {
      ring.visible = false;
    }
    if (targetRing.visible) targetRing.material.opacity = 0.6 + Math.sin(time * 6) * 0.3;

    map.update(time);
    rig.update(dt);
    renderer.render(scene, camera);
    updateLabels();
    updateFloats(dt);
    requestAnimationFrame(frame);
  }
  updateHud();
  frame();
})();
