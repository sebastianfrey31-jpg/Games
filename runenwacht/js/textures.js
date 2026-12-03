// Runenwacht – Prozedurale Texturen (werden im Browser gezeichnet, keine Bilddateien)
(function () {
  const cache = {};

  function make(name, size, draw, repeat) {
    if (cache[name]) return cache[name];
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const rand = RW.seededRandom(name.length * 977 + size);
    draw(g, size, rand);
    // Stil „Eisen und Blut“: Farben entsättigen und abdunkeln (außer Boden und Rune)
    if (name !== 'ground' && name !== 'rune') {
      const img = g.getImageData(0, 0, size, size);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        d[i] = (d[i] * 0.55 + l * 0.45) * 0.78;
        d[i + 1] = (d[i + 1] * 0.55 + l * 0.45) * 0.78;
        d[i + 2] = (d[i + 2] * 0.55 + l * 0.45) * 0.78;
      }
      g.putImageData(img, 0, 0);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (repeat) tex.repeat.set(repeat[0], repeat[1]);
    cache[name] = tex;
    return tex;
  }

  // Helle Grundtextur mit Flecken und Halmen – wird mit Feldfarbe multipliziert
  function ground() {
    return make('ground', 256, (g, s, r) => {
      g.fillStyle = '#d8d8d8';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 1400; i++) {
        const v = 170 + Math.floor(r() * 85);
        g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
        const w = 2 + r() * 6;
        g.globalAlpha = 0.5;
        g.fillRect(r() * s, r() * s, w, w * (0.4 + r()));
      }
      g.globalAlpha = 0.35;
      g.strokeStyle = '#ffffff';
      for (let i = 0; i < 260; i++) {
        const x = r() * s;
        const y = r() * s;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 6);
        g.stroke();
      }
      g.globalAlpha = 1;
      // weicher Rand, damit Felder leicht abgesetzt wirken
      const grad = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s * 0.75);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.12)');
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    });
  }

  function stone() {
    return make('stone', 256, (g, s, r) => {
      g.fillStyle = '#5a5650';
      g.fillRect(0, 0, s, s);
      const rows = 8;
      const h = s / rows;
      for (let row = 0; row < rows; row++) {
        const off = row % 2 ? 0 : h * 0.9;
        for (let x = -off; x < s; x += h * 1.8) {
          const v = 120 + Math.floor(r() * 50);
          g.fillStyle = 'rgb(' + v + ',' + (v - 4) + ',' + (v - 10) + ')';
          g.fillRect(x + 2, row * h + 2, h * 1.8 - 4, h - 4);
          g.fillStyle = 'rgba(255,255,255,0.08)';
          g.fillRect(x + 2, row * h + 2, h * 1.8 - 4, 3);
          g.fillStyle = 'rgba(0,0,0,0.15)';
          g.fillRect(x + 2, row * h + h - 6, h * 1.8 - 4, 4);
        }
      }
      for (let i = 0; i < 500; i++) {
        g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
        g.fillRect(r() * s, r() * s, 2, 2);
      }
    });
  }

  // Verputzte Hauswand mit Fachwerk
  function timber() {
    return make('timber', 256, (g, s, r) => {
      g.fillStyle = '#e6dcc4';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = 'rgba(120,100,70,' + (r() * 0.12) + ')';
        g.fillRect(r() * s, r() * s, 3, 3);
      }
      g.fillStyle = '#4a3020';
      const b = 18;
      g.fillRect(0, 0, s, b);
      g.fillRect(0, s - b, s, b);
      g.fillRect(0, 0, b, s);
      g.fillRect(s - b, 0, b, s);
      g.fillRect(s / 2 - b / 2, 0, b, s);
      g.lineWidth = 14;
      g.strokeStyle = '#4a3020';
      g.beginPath();
      g.moveTo(b, s - b); g.lineTo(s / 2, b);
      g.moveTo(s / 2, b); g.lineTo(s - b, s - b);
      g.stroke();
    });
  }

  function roof() {
    return make('roof', 256, (g, s, r) => {
      g.fillStyle = '#6b3a2a';
      g.fillRect(0, 0, s, s);
      const rows = 10;
      const h = s / rows;
      for (let row = 0; row < rows; row++) {
        const off = row % 2 ? h * 0.5 : 0;
        for (let x = -off; x < s; x += h) {
          const v = 80 + Math.floor(r() * 50);
          g.fillStyle = 'rgb(' + (v + 40) + ',' + Math.floor(v * 0.55) + ',' + Math.floor(v * 0.4) + ')';
          g.fillRect(x + 1, row * h + 1, h - 2, h - 2);
          g.fillStyle = 'rgba(0,0,0,0.3)';
          g.fillRect(x + 1, row * h + h - 4, h - 2, 3);
        }
      }
    });
  }

  function wood() {
    return make('wood', 128, (g, s, r) => {
      g.fillStyle = '#7a5232';
      g.fillRect(0, 0, s, s);
      const planks = 4;
      for (let i = 0; i < planks; i++) {
        const v = 100 + Math.floor(r() * 40);
        g.fillStyle = 'rgb(' + (v + 30) + ',' + Math.floor(v * 0.7) + ',' + Math.floor(v * 0.45) + ')';
        g.fillRect(0, i * s / planks + 1, s, s / planks - 2);
        g.strokeStyle = 'rgba(0,0,0,0.15)';
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          const y = i * s / planks + r() * s / planks;
          g.moveTo(0, y);
          g.bezierCurveTo(s * 0.3, y + 3, s * 0.6, y - 3, s, y);
          g.stroke();
        }
      }
    });
  }

  function water() {
    return make('water', 128, (g, s, r) => {
      g.fillStyle = '#9fc4dd';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 40; i++) {
        const x = r() * s;
        const y = r() * s;
        g.lineWidth = 1 + r();
        g.beginPath();
        g.arc(x, y, 6 + r() * 14, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      }
    });
  }

  // Leuchtender Runenkreis (Ausgang)
  function rune() {
    return make('rune', 256, (g, s) => {
      g.clearRect(0, 0, s, s);
      g.translate(s / 2, s / 2);
      g.strokeStyle = 'rgba(160,255,230,0.95)';
      g.lineWidth = 6;
      g.beginPath(); g.arc(0, 0, s * 0.42, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, s * 0.33, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 8; i++) {
        g.save();
        g.rotate(i * Math.PI / 4);
        g.beginPath();
        g.moveTo(0, -s * 0.33); g.lineTo(-10, -s * 0.24); g.lineTo(10, -s * 0.24); g.closePath();
        g.stroke();
        g.restore();
      }
    });
  }

  RW.Tex = { ground, stone, timber, roof, wood, water, rune };
})();
