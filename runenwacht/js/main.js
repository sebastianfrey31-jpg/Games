// Runenwacht – Hauptprogramm: Szene, Eingabe, HUD und Spielschleife
(function () {
  const T = RW.TILE;
  const COLOR_ONE = 0x4fa3ff;  // mit 1 Aktion erreichbar
  const COLOR_TWO = 0xffc84a;  // mit 2 Aktionen erreichbar
  const COLOR_BAD = 0xff6b5a;

  const $ = (id) => document.getElementById(id);

  function showError(text) {
    $('error').textContent = text;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
  } catch (e) {
    showError('WebGL wird von diesem Browser nicht unterstützt. Runenwacht braucht WebGL.');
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
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 80;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const map = new RW.Map(scene);
  const rig = new RW.CameraRig(camera, map);

  // ---------- Einheiten ----------
  const heroes = RW.HEROES.map((def, i) => {
    const s = map.spawns[i];
    return new RW.Unit(def, map, scene, s.x, s.z);
  });

  function unitAt(x, z) {
    return heroes.find((u) => u.x === x && u.z === z) || null;
  }

  // ---------- Markierungen ----------
  const flatPlane = new THREE.PlaneGeometry(T * 0.92, T * 0.92);
  flatPlane.rotateX(-Math.PI / 2);
  const matOne = new THREE.MeshBasicMaterial({ color: COLOR_ONE, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  const matTwo = new THREE.MeshBasicMaterial({ color: COLOR_TWO, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
  const rangeGroup = new THREE.Group();
  scene.add(rangeGroup);

  const cursorGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.95, 0, -0.95), new THREE.Vector3(0.95, 0, -0.95),
    new THREE.Vector3(0.95, 0, 0.95), new THREE.Vector3(-0.95, 0, 0.95),
  ]);
  const cursorMat = new THREE.LineBasicMaterial({ color: 0xffffff, toneMapped: false });
  const cursor = new THREE.LineLoop(cursorGeo, cursorMat);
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

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xf1d48a, transparent: true, opacity: 0.9, depthWrite: false })
  );
  ring.position.y = 0.04;
  ring.visible = false;
  scene.add(ring);

  // ---------- Spielzustand ----------
  let turn = 1;
  let selected = null;
  let reach = null;
  let busy = false;
  let hoverTile = null;

  function clearGroup(g) {
    while (g.children.length) g.remove(g.children[0]);
  }

  function computeReach(unit) {
    return RW.findReachable(map, { x: unit.x, z: unit.z }, unit.ap * unit.mobility,
      (x, z) => { const u = unitAt(x, z); return u && u !== unit; });
  }

  function showRange() {
    clearGroup(rangeGroup);
    if (!selected || !reach) return;
    reach.dist.forEach((d, k) => {
      if (d === 0) return;
      const x = k % map.w;
      const z = Math.floor(k / map.w);
      const tile = new THREE.Mesh(flatPlane, d <= selected.mobility + 1e-6 ? matOne : matTwo);
      tile.position.copy(map.toWorld(x, z, 0.03));
      rangeGroup.add(tile);
    });
  }

  function select(unit, focusCamera) {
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

  function moveSelected(x, z) {
    const cost = RW.costTo(reach, x, z);
    if (!isFinite(cost) || cost === 0) return;
    const path = RW.buildPath(reach, x, z);
    if (!path.length) return;
    const unit = selected;
    unit.ap -= cost <= unit.mobility + 1e-6 ? 1 : 2;
    busy = true;
    reach = null;
    clearGroup(rangeGroup);
    clearGroup(pathGroup);
    clearGroup(coverGroup);
    cursor.visible = false;
    updateHud();
    unit.startMove(path, () => {
      busy = false;
      if (unit.ap > 0) select(unit, false);
      else selectNext();
    });
  }

  function endTurn() {
    if (busy) return;
    turn++;
    heroes.forEach((u) => { u.ap = 2; });
    showBanner('Runde ' + turn);
    selectNext(true);
  }

  // ---------- Hover: Pfad, Cursor, Deckung ----------
  function updateHover() {
    clearGroup(pathGroup);
    clearGroup(coverGroup);
    if (!hoverTile || busy) { cursor.visible = false; $('tile-info').textContent = ''; return; }
    const { x, z } = hoverTile;
    cursor.visible = true;
    cursor.position.copy(map.toWorld(x, z, 0.06));

    const t = map.type(x, z);
    const unit = unitAt(x, z);
    let info = t.name;
    if (t.cover === 2) info += ' – volle Deckung';
    else if (t.cover === 1) info += ' – halbe Deckung';
    if (unit) info = unit.name + ' (' + unit.info.label + ')';

    const cost = reach ? RW.costTo(reach, x, z) : Infinity;
    if (unit) {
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
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color })
    );
    pathGroup.add(line);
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

  // ---------- Eingabe ----------
  const canvas = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const mouse = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const keys = {};
  let drag = null;

  function pickTile(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    mouse.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);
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
    if (!d || d.moved || d.button !== 0 || e.target !== canvas || busy) return;
    const tile = pickTile(e.clientX, e.clientY);
    if (!tile) return;
    const unit = unitAt(tile.x, tile.z);
    if (unit) select(unit, true);
    else if (selected && reach) moveSelected(tile.x, tile.z);
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    rig.zoom(Math.sign(e.deltaY) * 3);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k === 'q') rig.rotate(-1);
    else if (k === 'e') rig.rotate(1);
    else if (k === 'tab') { e.preventDefault(); if (!busy) selectNext(); }
    else if (k === 'enter') endTurn();
    else if (k === ' ') { e.preventDefault(); if (selected) rig.focus(selected.mesh.position); }
    else if (k === 'escape') { if (!busy) select(null); }
    else if (k.startsWith('arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  $('end-turn').addEventListener('click', endTurn);

  // ---------- HUD ----------
  const cards = heroes.map((u) => {
    const card = document.createElement('div');
    card.className = 'unit-card';
    const name = document.createElement('div');
    name.className = 'name';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = '#' + u.info.color.toString(16).padStart(6, '0');
    name.appendChild(sw);
    name.appendChild(document.createTextNode(u.name));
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
    card.addEventListener('click', () => { if (!busy) select(u, true); });
    $('unit-cards').appendChild(card);
    return { u, card, hpFill, pips };
  });

  function updateHud() {
    $('turn-label').textContent = 'Runde ' + turn;
    cards.forEach(({ u, card, hpFill, pips }) => {
      card.classList.toggle('selected', u === selected);
      card.classList.toggle('done', u.ap === 0);
      hpFill.style.width = (u.hp / u.maxHp * 100) + '%';
      pips.forEach((p, i) => p.classList.toggle('on', i < u.ap));
    });
    const allDone = heroes.every((u) => u.ap === 0);
    $('end-turn').classList.toggle('pulse', allDone);
    if (allDone) $('hint').textContent = 'Alle Einheiten haben gehandelt – Runde beenden';
    else if (selected && selected.ap > 0) $('hint').textContent = 'Ziel wählen: blau = 1 Aktion, gelb = 2 Aktionen';
    else $('hint').textContent = 'Einheit auswählen';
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
    if (busy && selected) rig.focus(selected.mesh.position);

    if (selected) {
      ring.visible = true;
      ring.position.x = selected.mesh.position.x;
      ring.position.z = selected.mesh.position.z;
      ring.material.opacity = 0.6 + Math.sin(time * 4) * 0.3;
    } else {
      ring.visible = false;
    }

    map.update(time);
    rig.update(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  updateHud();
  frame();
})();
