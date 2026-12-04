// Runenwacht – Speichern mit austauschbarem Speicherort
//
// Reihenfolge der Speicherorte:
//  1. PlayGrid (später): das Portal antwortet per postMessage, wenn ein Nutzer angemeldet ist.
//  2. localStorage, falls der Browser es erlaubt (z. B. lokal oder ohne Sandbox).
//  3. Arbeitsspeicher: der Stand bleibt, solange das Spiel offen ist.
// Zusätzlich gibt es einen Speichercode zum Kopieren und Einfügen.
//
// PlayGrid-Protokoll (für das Portal):
//  Spiel → Portal:  { type: 'playgrid:hello', game: 'runenwacht' }
//  Portal → Spiel:  { type: 'playgrid:ready', loggedIn: true }
//  Spiel → Portal:  { type: 'playgrid:save', game, key, data, id }      Portal → Spiel: { type: 'playgrid:saved', id, ok }
//  Spiel → Portal:  { type: 'playgrid:load', game, key, id }            Portal → Spiel: { type: 'playgrid:loaded', id, data }  (data = String oder null)
(function () {
  const GAME = 'runenwacht';
  const memory = {};

  const providers = {
    memory: {
      name: 'Sitzung',
      async load(key) { return memory[key] || null; },
      async save(key, data) { memory[key] = data; return true; },
    },
    local: {
      name: 'Browser',
      ok: (() => {
        try { const k = '__rw_test'; window.localStorage.setItem(k, '1'); window.localStorage.removeItem(k); return true; } catch (e) { return false; }
      })(),
      async load(key) { try { return window.localStorage.getItem('rw:' + key); } catch (e) { return null; } },
      async save(key, data) { try { window.localStorage.setItem('rw:' + key, data); return true; } catch (e) { return false; } },
    },
    playgrid: {
      name: 'PlayGrid-Konto',
      ok: false,
      pending: {},
      seq: 0,
      request(msg, timeout) {
        return new Promise((resolve) => {
          const id = 'rw' + (++this.seq);
          this.pending[id] = resolve;
          try { window.parent.postMessage(Object.assign({ game: GAME, id }, msg), '*'); } catch (e) { resolve(null); return; }
          setTimeout(() => { if (this.pending[id]) { delete this.pending[id]; resolve(null); } }, timeout || 4000);
        });
      },
      async load(key) { const r = await this.request({ type: 'playgrid:load', key }); return r ? r.data : null; },
      async save(key, data) { const r = await this.request({ type: 'playgrid:save', key, data }); return !!(r && r.ok); },
    },
  };

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || typeof m !== 'object' || typeof m.type !== 'string' || m.type.indexOf('playgrid:') !== 0) return;
    if (e.source !== window.parent) return;
    const pg = providers.playgrid;
    if (m.type === 'playgrid:ready') {
      const was = pg.ok;
      pg.ok = !!m.loggedIn;
      if (helloDone) helloDone();
      if (pg.ok !== was && RW.Storage.onChange) RW.Storage.onChange();
    }
    if ((m.type === 'playgrid:saved' || m.type === 'playgrid:loaded') && pg.pending[m.id]) {
      const r = pg.pending[m.id];
      delete pg.pending[m.id];
      r(m);
    }
  });

  // Beim Start nachfragen, ob ein PlayGrid-Portal mit angemeldetem Nutzer da ist
  // Warten auf die Antwort der PlayGrid-Seite. Die Wartezeit beginnt erst, wenn die Seite fertig geladen ist,
  // damit langsame Geräte die Antwort nicht verpassen.
  let helloDone = null;
  const hello = new Promise((resolve) => {
    helloDone = resolve;
    if (window.parent === window) { resolve(); return; }
    try { window.parent.postMessage({ type: 'playgrid:hello', game: GAME }, '*'); } catch (e) { resolve(); return; }
    const later = () => setTimeout(resolve, 800);
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
  });

  function current() {
    if (providers.playgrid.ok) return providers.playgrid;
    if (providers.local.ok) return providers.local;
    return providers.memory;
  }

  // ---------- Speichercode ----------
  function checksum(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }
  function toCode(obj) {
    const json = JSON.stringify(obj);
    const b64 = btoa(unescape(encodeURIComponent(json)));
    return 'RW1-' + checksum(json) + '-' + b64;
  }
  function fromCode(code) {
    const m = /^RW1-([a-z0-9]+)-([A-Za-z0-9+/=]+)$/.exec(String(code || '').replace(/\s+/g, ''));
    if (!m) throw new Error('Das ist kein gültiger Speichercode.');
    let json;
    try { json = decodeURIComponent(escape(atob(m[2]))); } catch (e) { throw new Error('Der Speichercode ist beschädigt.'); }
    if (checksum(json) !== m[1]) throw new Error('Der Speichercode ist unvollständig oder verändert.');
    return JSON.parse(json);
  }

  RW.Storage = {
    ready: hello,
    get where() { return current().name; },
    get persistent() { return current() !== providers.memory; },
    async save(key, obj) {
      const data = JSON.stringify(obj);
      memory[key] = data;
      const p = current();
      if (p === providers.memory) return true;
      return p.save(key, data);
    },
    async load(key) {
      const p = current();
      let data = await p.load(key);
      if (!data && p !== providers.memory) data = memory[key] || null;
      if (!data) return null;
      try { return JSON.parse(data); } catch (e) { return null; }
    },
    toCode,
    fromCode,
  };
})();
