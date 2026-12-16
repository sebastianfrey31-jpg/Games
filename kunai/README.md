# Kunai (Arbeitstitel)

Schneller 2D-Pixel-Plattformer in fernöstlicher Fantasy-Welt. Du wirfst ein Kunai und teleportierst dich dorthin.
Du spielst ein weißes Fuchsmädchen mit Schweif und roter Schleife. Eigenes Spiel, inspiriert vom Spielgefühl von INARI.

**Stand: Schritt 1** – Bewegung, Wandsprung, Kunai werfen und teleportieren, ein Testlevel.

Auflösung: 480×270 Pixel, skaliert auf den Bildschirm.

## Starten
`index.html` öffnen (Doppelklick reicht). Für PlayGrid: Inhalt dieses Ordners als ZIP hochladen (`index.html` im Hauptordner).

## Steuerung
| Aktion | Tastatur/Maus | Controller |
| --- | --- | --- |
| Laufen | A / D | linker Stick |
| Springen | Leertaste | A |
| Zielen | Maus oder WASD | rechter Stick |
| Kunai werfen | Linksklick / J | X / RT |
| Teleport | Rechtsklick / K / Shift | B / RB |
| Durch Holzstege fallen | S + Leertaste | |
| Neustart am Checkpoint | R | Y |
| Pause | Esc | Start |

## Plan
1. ✅ Bewegung, Wandsprung, Kunai-Teleport, Testlevel
2. Gegner (Schwert, Bogen), Ein-Treffer-Tod, Checkpoints
3. Perfect Dodge, Attentate, Treffer-Effekte
4. Mehrere Level und ein Boss
5. Menü, Sound, Zeit/Tode pro Level

## Aufbau
- `js/core.js` Grundlagen und Pixel-Schrift
- `js/input.js` Tastatur, Maus, Controller
- `js/sprites.js` lädt die Sprite-Sheets der Figur aus `art/` (64×64 pro Bild, Pixel-Art erstellt mit CellCog nach `art/fox_reference.png`)
- `js/fx.js` Partikel, Nachbilder, Screenshake
- `js/bg.js` Parallax-Hintergrund
- `js/map.js` Testlevel als Text-Karte
- `js/level.js` Kacheln (schattierte Steine, Gras, Moos, Ranken), Kollision, Objekte
- `js/deco.js` Kulisse: Tempel, Torii, Pagode, Kirschbaum, Papierlaternen, Licht und Schatten, Glühwürmchen, Mondstrahlen, Vordergrund
- `js/player.js` Spielfigur und Kunai
- `js/main.js` Spielschleife, Kamera, HUD
