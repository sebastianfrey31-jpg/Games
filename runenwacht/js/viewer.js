// Runenwacht – 3D-Vorschau der Figuren
(function () {
  const ROSTER = [
    { cls: 'knight', name: 'Aldric', kind: 'Ritter · 9 LP', text: 'Topfhelm mit leuchtendem Sehschlitz, Drachenschild mit blauer Rune, Langschwert, zerrissener Umhang.' },
    { cls: 'archer', name: 'Sera', kind: 'Bogenschützin · 6 LP', text: 'Kapuze mit dunklem Gesicht, grüner Schal, Langbogen und Köcher mit grün befiederten Pfeilen.' },
    { cls: 'mage', name: 'Morwen', kind: 'Magier · 5 LP', text: 'Breitkrempiger Spitzhut, grauer Bart, violette Runen am Saum und ein Stab mit leuchtendem Kristall.' },
    { cls: 'priest', name: 'Elia', kind: 'Priesterin · 6 LP', text: 'Schleier, goldener Heiligenschein, Sonnenstab und ein goldbesticktes Ordensband.' },
    { cls: 'assassin', name: 'Assassine', kind: 'Neue Klasse · 5 LP', text: 'Maske und Kapuze, roter Schal, zwei Dolche. Kann sich im Schatten verbergen.' },
    { cls: 'gunner', name: 'Kanonier', kind: 'Neue Klasse · 8 LP', text: 'Zwerg mit Rauschebart, Eisenhelm und schwerer Handkanone auf der Schulter.' },
    { cls: 'druid', name: 'Druidin', kind: 'Neue Klasse · 6 LP', text: 'Blätterumhang, Geweihkrone und ein Stab mit grün leuchtender Knospe. Ruft Wölfe.' },
    { cls: 'wolf', name: 'Wolf', kind: 'Beschworen · 5 LP', text: 'Grauer Wolf der Druidin mit eisblauen Augen.' },
    { cls: 'skeleton', name: 'Skelett', kind: 'Untot · 3 LP', text: 'Knochengerüst mit glühend roten Augen, rostiger Klinge und morschem Rundschild.', enemy: true },
    { cls: 'orc', name: 'Ork-Krieger', kind: 'Ork · 6 LP', text: 'Breite Schultern mit Eisenpanzern und Stacheln, Hauer, orange glühende Augen, schwere Axt.', enemy: true },
    { cls: 'goblin', name: 'Goblin-Schütze', kind: 'Goblin · 3 LP', text: 'Klein und gebückt, riesige Ohren, gelbe Augen, Spitzhaube und Kurzbogen.', enemy: true },
    { cls: 'warg', name: 'Warg', kind: 'Bestie · 4 LP', text: 'Schneller Wolf mit Stachelkamm auf dem Rücken, roten Augen und gefletschten Zähnen.', enemy: true },
    { cls: 'warchief', name: 'Grumak', kind: 'Ork-Häuptling · Boss · 12 LP', text: 'Hörnerhelm, Pelzkragen, Kriegsbanner auf dem Rücken und eine riesige Doppelaxt.', enemy: true },
    { cls: 'troll', name: 'Troll', kind: 'Bestie · 10 LP', text: 'Riesig und gebückt, mit Moos bewachsen und einer schweren Keule. Regeneriert.', enemy: true },
    { cls: 'spider', name: 'Riesenspinne', kind: 'Bestie · 4 LP', text: 'Acht Beine, sechs rote Augen, giftige Kieferzangen. Spinnt Netze.', enemy: true },
    { cls: 'ghost', name: 'Geist', kind: 'Untot · 4 LP', text: 'Durchscheinender Schemen, der durch Wände gleitet und Angst verbreitet.', enemy: true },
    { cls: 'cultist', name: 'Kultist', kind: 'Mensch · 5 LP', text: 'Blutrote Robe, leuchtendes Siegel, ein dunkles Buch. Schützt andere mit Schilden.', enemy: true },
    { cls: 'necromancer', name: 'Nekromant', kind: 'Untot · Boss · 10 LP', text: 'Zerfetzte Robe, Totenschädel mit giftgrünen Augen, Stab mit violetter Kugel, kreisende Schädel.', enemy: true },
    { cls: 'dragon', name: 'Vyrnax', kind: 'Drache · Boss · 26 LP', text: 'Gewaltiger Drache mit Hörnern, Flügeln und Glutaugen. Speit Feuer.', enemy: true },
    { cls: 'lich', name: 'Morgath', kind: 'Lich-König · Endgegner · 24 LP', text: 'Gekrönter Totenkönig in eisblauem Licht, schwebend, mit Frostkristall-Stab.', enemy: true },
  ];

  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070606);
  scene.fog = new THREE.Fog(0x120a0b, 14, 40);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0x6a6070, 0x100808, 0.5));
  const key = new THREE.DirectionalLight(0xffe0c0, 1.1);
  key.position.set(4, 8, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 8, bottom: -8 });
  scene.add(key);
  const rimA = new THREE.DirectionalLight(0xe6ddcc, 2.2);
  rimA.position.set(-6, 4, -8);
  scene.add(rimA);
  const rimB = new THREE.DirectionalLight(0xc0181f, 2.6);
  rimB.position.set(7, 3, -6);
  scene.add(rimB);

  // Boden aus dunklem Stein mit rotem Nebelschein
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x141012, roughness: 1 }));
  floor.receiveShadow = true;
  scene.add(floor);
  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(14, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x5a0a0e, transparent: true, opacity: 0.25, depthWrite: false }));
  glowDisc.position.y = 0.01;
  scene.add(glowDisc);

  const figures = ROSTER.map((r, i) => {
    const root = new THREE.Group();
    const x = (i - (ROSTER.length - 1) / 2) * 2.6;
    root.position.set(x, 0, -Math.abs(x) * 0.12);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e1b1f, roughness: 0.9, metalness: 0.2 }));
    ped.position.y = 0.11;
    ped.receiveShadow = true;
    ped.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.015, 4, 48).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: r.enemy ? 0xc0181f : 0xe6ddcc }));
    ring.position.y = 0.23;
    const model = RW.Models.build(r.cls);
    model.position.y = 0.22;
    root.add(ped, ring, model);
    scene.add(root);
    return { r, root, model };
  });

  // Kamera: dreht um die gewählte Figur
  let sel = 0;
  let yaw = 0.35;
  let pitch = 0.18;
  let dist = 6.5;
  const target = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let spin = true;

  function select(i) {
    sel = i;
    const f = figures[i];
    const box = new THREE.Box3().setFromObject(f.model);
    goal.copy(f.root.position).setY((box.max.y + 0.2) / 2);
    dist = Math.max(6, (box.max.y + 0.2) * 2.6);
    document.getElementById('info-name').textContent = f.r.name;
    document.getElementById('info-kind').textContent = f.r.kind;
    document.getElementById('info-text').textContent = f.r.text;
    document.querySelectorAll('nav button').forEach((b, k) => b.classList.toggle('on', k === i));
  }

  const nav = document.getElementById('nav');
  ROSTER.forEach((r, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = r.name;
    if (r.enemy) b.className = 'enemy';
    b.addEventListener('click', () => select(i));
    nav.appendChild(b);
  });
  const all = document.createElement('button');
  all.type = 'button';
  all.textContent = 'Alle';
  all.addEventListener('click', () => { sel = -1; goal.set(0, 1.2, -3); dist = 46; document.querySelectorAll('nav button').forEach((b) => b.classList.remove('on')); all.classList.add('on'); });
  nav.appendChild(all);

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; spin = false; });
  window.addEventListener('pointerup', () => { drag = null; });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    yaw -= (e.clientX - drag.x) * 0.008;
    pitch = Math.max(-0.1, Math.min(0.9, pitch + (e.clientY - drag.y) * 0.005));
    drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(3, Math.min(22, dist + Math.sign(e.deltaY) * 0.8)); }, { passive: false });

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  select(0);
  target.copy(goal);

  let last = performance.now();
  let time = 0;
  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    if (spin) yaw += dt * 0.35;
    target.lerp(goal, 1 - Math.exp(-dt * 5));
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target);
    figures.forEach((f, i) => {
      RW.Models.animate(f.model, time);
      const s = 1 + Math.sin(time * 2 + i) * 0.012;
      f.model.scale.y = f.model.scale.x * s;
    });
    renderer.render(scene, camera);
  }
  frame();
  window.RWViewer = { select, setYaw: (v) => { yaw = v; spin = false; }, setDist: (v) => { dist = v; } };
})();
