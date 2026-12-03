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
| Linksklick | Einheit auswählen / Ziel anklicken / Gegner angreifen |
| 1 | Angriff (Zielmodus), im Zielmodus: Feuer |
| 2 | Abducken (Deckung zählt doppelt, beendet den Zug) |
| Q / E | Kamera um 45° drehen |
| Mausrad | Zoom |
| WASD, Pfeiltasten, rechte Maus ziehen | Kamera schieben |
| Tab | nächste Einheit, im Zielmodus: nächstes Ziel |
| Leertaste | Kamera auf Einheit |
| Enter | Runde beenden, im Zielmodus: Feuer |
| Esc | Zielmodus abbrechen / Auswahl aufheben |

Jede Einheit hat 2 Aktionspunkte. Blaue Felder kosten 1 Aktion, gelbe 2. Schilde am Zielfeld zeigen Deckung: groß = volle, klein = halbe Deckung.

## Kampf

Ein Angriff beendet den Zug der Einheit. Die Trefferchance setzt sich zusammen aus:

- Zielen der Klasse (Ritter 90 im Nahkampf, Bogenschützin 75, Magier 70, Priesterin 65)
- Deckung des Ziels zur Seite des Angreifers: halb −20, voll −40 (Nahkampf nur die Hälfte), abgeduckt doppelt
- Entfernung: bis 3 Felder +10, ab 60 % der Reichweite −4 pro Feld
- Ungedeckte Ziele: +30 % Kritchance (Krit = +2 Schaden)

Mauern und Bäume blockieren die Sicht, halbe Deckung nicht. Einheiten können um Ecken spähen.

| Klasse | Angriff | Reichweite | Schaden |
| --- | --- | --- | --- |
| Ritter | Schwerthieb | direkt daneben | 3–5 |
| Bogenschützin | Pfeilschuss | 13 | 2–4 |
| Magier | Arkaner Blitz | 9 | 2–4 |
| Priesterin | Heiliges Licht | 8 | 1–3 |

Gegner in Mission 1: 2 Skelette (3 LP), 2 Ork-Krieger (6 LP), 2 Goblin-Schützen (3 LP). Sie handeln noch nicht (kommt in Schritt 3).

## Stand

- [x] Schritt 1: Karte, Kamera, Bewegung
- [x] Schritt 2: Kampf, Deckung, Trefferchance
- [ ] Schritt 3: Gegner-KI
- [ ] Schritt 4: Klassen und Fähigkeiten
- [ ] Schritt 5: Missionen, Menü, Sound
- [ ] Schritt 6: PlayGrid-ZIP mit Cover

## Technik

- Three.js 0.187 (MIT), lokal in `vendor/three.min.js` gebündelt, Lizenz in `vendor/THREE-LICENSE.txt`
- Keine Build-Schritte, normale `<script>`-Dateien
- Kein Speichern (PlayGrid-Sandbox erlaubt kein `localStorage`)
