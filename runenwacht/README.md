# Runenwacht

Rundenbasiertes Fantasy-Taktikspiel in 3D (im Stil von XCOM), gestaltet im düsteren Stil „Eisen und Blut“: dunkle Silhouetten mit Randlicht, schwarzes Eisen, Blutrot. Die Runenwacht – Ritter, Bogenschützin, Magier und Priesterin – kämpft in fünf Missionen gegen Orks, Goblins, Wargs, Untote und ihre Anführer.

## Starten

Ein lokaler Webserver ist nötig:

```
cd runenwacht
python -m http.server 8000
```

Dann `http://localhost:8000` öffnen.

## Inhalt

- **Hauptmenü** mit lebendigem 3D-Hintergrund, Missionsauswahl, Anleitung, Einstellungen (Grafik Hoch/Mittel/Niedrig, Schwierigkeit Normal/Schwer, Ton)
- **5 Missionen**
  1. *Das brennende Dorf* – alle Feinde besiegen (Abenddämmerung, brennende Häuser, Tipps für Einsteiger)
  2. *Friedhof der Stille* – den Nekromanten töten; er erweckt alle 2 Runden Skelette (Mitternacht)
  3. *Flucht durch den Dunkelwald* – alle Helden zum Runenkreis bringen; alle 2 Runden kommen Verfolger (Morgengrauen)
  4. *Die Orkfestung* – den Ork-Häuptling besiegen; Orks in seiner Nähe bekommen +10 Zielen (Gewitter mit Regen und Blitzen, Palisaden, Zelte)
  5. *Die Brücke halten* – 6 Runden gegen anstürmende Wellen überleben (Blutmond)
- **Truppe und Ränge**: Helden sammeln Erfahrung (1 EP pro Feind, 3 pro Boss, 1 für eine überlebte gewonnene Mission). Rekrut → Veteran (3 EP: +1 LP, +5 Zielen, neue Fähigkeit) → Meister (7 EP: +2 LP, +10 Zielen, +10 % Krit). Übersicht im Bildschirm „Truppe“. Der Fortschritt gilt, solange das Spiel offen ist.
- **Flanken-Anzeige**: beim Überfahren eines Feldes zeigt ein goldenes Fadenkreuz, wen du von dort flankierst, ein rotes Auge, wer dich dort ungedeckt sieht
- **Explodierende Fässer**: Feuer bringt Fässer zur Explosion (3×3, 2 Schaden, Kettenreaktion)
- **Kampfkamera** über die Schulter bei Angriffen, **schneller Gegnerzug** (beides in den Einstellungen)
- **Nebel des Krieges**: Gegner sind verborgen, bis ein Held sie sieht. Entdeckte Gruppen werden aktiv und gehen sofort in Deckung.
- **Gegner-KI**: sucht Deckung, flankiert, wählt das Ziel mit der besten Trefferchance, spurtet heran, wenn kein Angriff möglich ist
- **Pause, Sieg- und Niederlagen-Bildschirm** mit Statistik
- **Klang** komplett mit der Web-Audio-API erzeugt (Effekte, Atmosphäre, Musik-Flächen)

## Steuerung

| Taste | Aktion |
| --- | --- |
| Linksklick | Held auswählen, bewegen, Gegner angreifen |
| 1–4 | Fähigkeiten |
| Tab | nächster Held / nächstes Ziel |
| Enter | bestätigen / Runde beenden |
| Esc | abbrechen / Pause |
| Q / E | Kamera drehen |
| Mausrad | Zoom |
| WASD, Pfeiltasten, rechte Maus ziehen | Kamera schieben |
| Leertaste | Kamera auf Held |

## Regeln

Jeder Held hat 2 Aktionen pro Runde. Bewegen kostet 1 Aktion (blau umrandet) oder 2 (gelb). Angriffe und die meisten Fähigkeiten beenden den Zug.

| Klasse | LP | Angriff | Fähigkeiten |
| --- | --- | --- | --- |
| Ritter | 9 | Schwerthieb (Nahkampf, 3–5) | Schildwall (−30 Zielen für Gegner), Abducken |
| Bogenschützin | 6 | Pfeilschuss (Reichweite 13, 2–4) | Wache, Abducken |
| Magier | 5 | Arkaner Blitz (Reichweite 9, 2–4) | Feuerball (3×3, trifft immer, zerstört halbe Deckung, Abklingzeit 3), Wache, Abducken |
| Priesterin | 6 | Heiliges Licht (Reichweite 8, 1–3) | Heilen (+3 LP, nur 1 Aktion, Abklingzeit 2), Wache, Abducken |

Ab Veteran:

| Klasse | Neue Fähigkeit |
| --- | --- |
| Ritter | Ansturm – bis zu 6 Felder zum Gegner stürmen und sofort zuschlagen (+10 Zielen, Abklingzeit 3) |
| Bogenschützin | Gezielter Schuss – +25 Zielen, +1 Schaden (Abklingzeit 2) |
| Magier | Kettenblitz – trifft sicher (2–3) und springt auf 2 weitere Gegner (1–2), Abklingzeit 3 |
| Priesterin | Lichtschild – Verbündeter in 6 Feldern fängt 3 Schaden ab, 1 Aktion, Abklingzeit 2 |

**Trefferchance** = Zielen − Deckung (halb −20, voll −40, im Nahkampf nur die Hälfte; abgeduckt doppelt) ± Entfernung (bis 3 Felder +10, weit weg weniger). Ungedeckte Ziele: +30 % Krit (+2 Schaden). **Wache** schießt im feindlichen Zug auf den ersten Gegner, der sich in Sicht bewegt (−15, kein Krit).

## Technik

- Three.js 0.187 mit Bloom-Nachbearbeitung, lokal in `vendor/three.min.js` (MIT, Lizenz in `vendor/THREE-LICENSE.txt`)
- Schriften Cormorant SC und Barlow Condensed lokal in `fonts/` (SIL Open Font License, Lizenztexte liegen bei)
- Figuren in `js/models.js` (Randlicht-Shader), 3D-Vorschau aller Figuren in `modelle.html`
- Alle Texturen, Modelle, Partikel und Klänge werden im Browser erzeugt – keine Bild- oder Tondateien
- Keine Build-Schritte, normale `<script>`-Dateien in `js/`
- PlayGrid-tauglich: keine externen Quellen, kein `localStorage`, keine Cookies, kein `alert()`, keine Formulare, kein Vollbild

## Stand

- [x] Schritt 1: Karte, Kamera, Bewegung
- [x] Schritt 2: Kampf, Deckung, Trefferchance
- [x] Schritt 3: Gegner-KI, Nebel des Krieges, Wache
- [x] Schritt 4: Klassen und Fähigkeiten
- [x] Schritt 5: Missionen, Menü, Sound
- [ ] Schritt 6: PlayGrid-ZIP mit Cover
