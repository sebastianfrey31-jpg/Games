// Runenwacht – Symbole als SVG (feste Grafiken, keine Nutzerdaten)
(function () {
  const P = {
    sword: '<path d="M19 3l-9.5 9.5M19 3h-4M19 3v4"/><path d="M7 11l6 6M5.5 15.5l3 3M4 20l3-3"/>',
    bow: '<path d="M6 3c8 2 13 7 15 15"/><path d="M6 3l15 15"/><path d="M3 21l10-10M10 11h3v3"/>',
    bolt: '<path d="M13 2L5 13h6l-2 9 9-12h-6l1-8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    staff: '<path d="M6 21L16 7"/><circle cx="17.5" cy="5.5" r="3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    shield: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5l8-3z"/><path d="M12 6v12"/>',
    fire: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-2 4-3 5-1-2-1-4-3-6-1 4-4 6-4 11 0 4 3 7 7 7z"/><path d="M12 22c-2 0-3-1.5-3-3.5S11 15 12 13c1 2 3 3.5 3 5.5S14 22 12 22z"/>',
    heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    hunker: '<path d="M12 3v11M7 9l5 5 5-5"/><path d="M4 20h16"/>',
    skull: '<path d="M12 3c-4.5 0-8 3-8 7.5 0 2.5 1 4 2.5 5V19h11v-3.5c1.5-1 2.5-2.5 2.5-5C20 6 16.5 3 12 3z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10 19v-2M14 19v-2"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    exit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M8 11l4-4 4 4"/>',
    crown: '<path d="M3 18h18L19 7l-4 4-3-6-3 6-4-4z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9c1.5 1.5 1.5 4.5 0 6M19 6c3 3 3 9 0 12"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    charge: '<path d="M3 12h10M3 7h6M3 17h6"/><path d="M13 5l7 7-7 7"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    chain: '<path d="M4 3l5 7-3 2 6 9"/><path d="M14 3l3 5-2 2 5 7"/>',
    ward: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5l8-3z"/><path d="M12 8v7M8.5 11.5h7"/>',
    rank1: '<path d="M5 15l7-5 7 5"/>',
    rank2: '<path d="M5 12l7-5 7 5M5 18l7-5 7 5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  };

  RW.icon = function (name, size) {
    const s = size || 22;
    return '<svg class="ico" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  };
})();
