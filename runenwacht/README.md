# Runenwacht

Rundenbasiertes Fantasy-Taktikspiel in 3D. Die Runenwacht (Ritter, Bogenschützin, Magier, Priesterin) verteidigt ein Dorf gegen Untote und Orks.

## Starten

Ein lokaler Webserver ist nötig, zum Beispiel:

```
cd runenwacht
python -m http.server 8000
```

Dann im Browser `http://localhost:8000` öffnen.

## Steuerung

| Taste | Aktion |
| --- | --- |
| Linksklick | Einheit auswählen / Ziel anklicken |
| Q / E | Kamera um 45° drehen |
| Mausrad | Zoom |
| WASD, Pfeiltasten, rechte Maus ziehen | Kamera schieben |
| Tab | nächste Einheit |
| Leertaste | Kamera auf Einheit |
| Enter | Runde beenden |
| Esc | Auswahl aufheben |

Jede Einheit hat 2 Aktionspunkte. Blaue Felder kosten 1 Aktion, gelbe 2. Schilde am Zielfeld zeigen Deckung: groß = volle, klein = halbe Deckung.

## Stand

- [x] Schritt 1: Karte, Kamera, Bewegung
- [ ] Schritt 2: Kampf, Deckung, Trefferchance
- [ ] Schritt 3: Gegner-KI
- [ ] Schritt 4: Klassen und Fähigkeiten
- [ ] Schritt 5: Missionen, Menü, Sound
- [ ] Schritt 6: PlayGrid-ZIP mit Cover

## Technik

- Three.js 0.187 (MIT), lokal in `vendor/three.min.js` gebündelt, Lizenz in `vendor/THREE-LICENSE.txt`
- Keine Build-Schritte, normale `<script>`-Dateien
- Kein Speichern (PlayGrid-Sandbox erlaubt kein `localStorage`)
