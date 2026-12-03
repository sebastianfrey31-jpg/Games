// Runenwacht – Klang: alles wird mit der Web-Audio-API erzeugt (keine Sounddateien)
(function () {
  let ctx = null;
  let master;
  let sfxBus;
  let ambBus;
  let musicBus;
  let noiseBuf;
  let ambientNodes = [];
  let musicTimer = null;
  let enabled = true;

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain();
    master.gain.value = enabled ? 0.8 : 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = 0.35; ambBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.22; musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function unlock() {
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function now() { return ctx.currentTime; }

  function env(gainNode, t, a, peak, dcy) {
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(peak, t + a);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
  }

  function tone(type, f1, f2, dur, vol, delay, bus) {
    const t = now() + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, 0.01, vol, dur);
    o.connect(g);
    g.connect(bus || sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(filterType, f1, f2, dur, vol, delay, q) {
    const t = now() + (delay || 0);
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q || 1;
    f.frequency.setValueAtTime(f1, t);
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    env(g, t, 0.01, vol, dur);
    s.connect(f); f.connect(g); g.connect(sfxBus);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  const SFX = {
    click() { tone('triangle', 900, 700, 0.06, 0.15); },
    select() { tone('sine', 660, 0, 0.12, 0.12); tone('sine', 990, 0, 0.15, 0.08, 0.05); },
    step() { noise('lowpass', 400, 200, 0.08, 0.12); },
    arrow() { noise('bandpass', 2500, 600, 0.25, 0.35, 0, 2); tone('triangle', 180, 90, 0.12, 0.2); },
    bolt() { tone('sawtooth', 1200, 200, 0.3, 0.18); noise('highpass', 3000, 1500, 0.3, 0.2); },
    light() { [880, 1108, 1320].forEach((f, i) => tone('sine', f, 0, 0.6, 0.12, i * 0.04)); },
    sword() { noise('highpass', 4000, 2000, 0.12, 0.35); tone('square', 1400, 1200, 0.25, 0.06, 0.02); },
    bite() { noise('lowpass', 900, 200, 0.18, 0.4); tone('sawtooth', 160, 60, 0.2, 0.15); },
    hit() { tone('sine', 140, 50, 0.25, 0.5); noise('lowpass', 1200, 200, 0.15, 0.3); },
    crit() { SFX.hit(); tone('triangle', 1800, 900, 0.3, 0.15, 0.03); },
    miss() { noise('bandpass', 1500, 3500, 0.25, 0.18, 0, 3); },
    death() { tone('sawtooth', 220, 50, 0.8, 0.18); noise('lowpass', 600, 80, 0.7, 0.2); },
    explosion() { noise('lowpass', 1200, 60, 1.4, 0.9); tone('sine', 90, 30, 1.0, 0.6); },
    fireballCast() { noise('bandpass', 400, 1800, 0.4, 0.35, 0, 1.5); },
    heal() { [523, 659, 784, 1046].forEach((f, i) => tone('sine', f, 0, 0.5, 0.12, i * 0.08)); },
    overwatch() { tone('triangle', 520, 0, 0.12, 0.15); tone('triangle', 780, 0, 0.18, 0.15, 0.1); },
    shield() { tone('square', 300, 260, 0.25, 0.08); noise('bandpass', 2000, 1500, 0.2, 0.15, 0, 4); },
    hunker() { noise('lowpass', 500, 200, 0.2, 0.2); },
    spotted() { tone('sawtooth', 220, 0, 0.5, 0.18); tone('sawtooth', 330, 0, 0.7, 0.14, 0.35); },
    turnPlayer() { tone('sine', 392, 0, 0.3, 0.15); tone('sine', 523, 0, 0.5, 0.15, 0.15); },
    turnEnemy() { tone('sawtooth', 110, 0, 0.6, 0.2); noise('lowpass', 300, 100, 0.5, 0.3); },
    raise() { tone('sawtooth', 300, 60, 1.2, 0.15); tone('sine', 600, 120, 1.2, 0.1, 0.1); },
    evac() { [392, 523, 659, 784].forEach((f, i) => tone('triangle', f, 0, 0.4, 0.12, i * 0.07)); },
    victory() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone('triangle', f, 0, 0.6, 0.16, i * 0.14)); },
    defeat() { [392, 349, 311, 261].forEach((f, i) => tone('sawtooth', f, 0, 0.8, 0.1, i * 0.3)); },
    error() { tone('square', 200, 160, 0.15, 0.08); },
    thunder() { noise('lowpass', 500, 40, 2.6, 0.9); tone('sine', 60, 30, 2, 0.4); },
    charge() { noise('lowpass', 800, 200, 0.4, 0.4); tone('sawtooth', 200, 400, 0.3, 0.12); },
    chain() { for (let i = 0; i < 3; i++) { tone('sawtooth', 1600 - i * 300, 120, 0.25, 0.15, i * 0.12); noise('highpass', 4000, 2000, 0.15, 0.2, i * 0.12); } },
    ward() { [660, 880, 1320].forEach((f, i) => tone('sine', f, f * 1.01, 0.7, 0.1, i * 0.05)); },
    barrel() { noise('lowpass', 1600, 80, 1.1, 0.9); tone('sine', 120, 40, 0.8, 0.5); },
    promote() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, 0, 0.5, 0.14, i * 0.1)); },
  };

  function play(name) {
    if (!ctx || !enabled || !SFX[name]) return;
    try { SFX[name](); } catch (e) { /* Ton ist optional */ }
  }

  // ---------- Atmosphäre ----------
  function stopAmbient() {
    ambientNodes.forEach((n) => { try { n.stop(); } catch (e) { /* schon gestoppt */ } });
    ambientNodes = [];
    clearInterval(musicTimer);
    musicTimer = null;
  }

  function windLoop(freq, vol) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoG = ctx.createGain();
    lfoG.gain.value = freq * 0.5;
    lfo.connect(lfoG); lfoG.connect(f.frequency);
    s.connect(f); f.connect(g); g.connect(ambBus);
    s.start(); lfo.start();
    ambientNodes.push(s, lfo);
  }

  const CHORDS = {
    village: [[146.8, 220, 293.7], [130.8, 196, 261.6], [110, 164.8, 220], [123.5, 185, 246.9]],
    night: [[110, 130.8, 164.8], [103.8, 123.5, 155.6], [98, 116.5, 146.8], [92.5, 110, 138.6]],
    storm: [[110, 130.8, 164.8], [98, 123.5, 146.8], [87.3, 110, 130.8], [98, 116.5, 146.8]],
    forest: [[164.8, 246.9, 329.6], [146.8, 220, 293.7], [130.8, 196, 261.6], [146.8, 196, 246.9]],
    menu: [[110, 164.8, 220], [98, 146.8, 196], [87.3, 130.8, 174.6], [98, 146.8, 196]],
  };

  function pad(chord) {
    const t = now();
    chord.forEach((f, i) => {
      [0, 4].forEach((det) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = det - 2;
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 900;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06 / (i + 1), t + 2.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 8.5);
        o.connect(filt); filt.connect(g); g.connect(musicBus);
        o.start(t); o.stop(t + 8.6);
      });
    });
  }

  function ambience(kind) {
    if (!ctx) return;
    stopAmbient();
    windLoop(kind === 'night' ? 300 : 500, kind === 'menu' ? 0.12 : 0.18);
    if (kind === 'storm') {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2500;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      s.connect(f); f.connect(g); g.connect(ambBus);
      s.start();
      ambientNodes.push(s);
    }
    const chords = CHORDS[kind] || CHORDS.menu;
    let i = 0;
    pad(chords[0]);
    musicTimer = setInterval(() => {
      if (!enabled) return;
      i = (i + 1) % chords.length;
      pad(chords[i]);
      // kleine Umgebungsgeräusche
      if (kind === 'village') for (let k = 0; k < 6; k++) noise('highpass', 2000, 0, 0.03, 0.05, Math.random() * 6);
      if (kind === 'night') for (let k = 0; k < 4; k++) tone('sine', 4200, 4000, 0.05, 0.02, Math.random() * 6, ambBus);
      if (kind === 'forest') for (let k = 0; k < 3; k++) { const d = Math.random() * 6; tone('sine', 2600, 3400, 0.08, 0.03, d, ambBus); tone('sine', 3000, 2400, 0.08, 0.03, d + 0.12, ambBus); }
    }, 8000);
  }

  function setEnabled(on) {
    enabled = on;
    if (master) master.gain.value = on ? 0.8 : 0;
  }

  RW.Audio = { unlock, play, ambience, stopAmbient, setEnabled, get enabled() { return enabled; } };
})();
