# Runenwacht

Rundenbasiertes Fantasy-Taktikspiel in 3D im Stil von XCOM. Der Grafikstil heißt „Eisen und Blut“: dunkle Figuren mit Randlicht, schwarzes Eisen und Blutrot. Die Runenwacht zieht in einer Kampagne mit sieben Kapiteln gegen Orks, Untote, einen Drachen und den Lich-König Morgath.

## Starten

Ein lokaler Webserver ist nötig:

```
cd runenwacht
python -m http.server 8000
```

Dann `http://localhost:8000` öffnen.

## Spielmodi

- **Kampagne**: Weltkarte mit Hauptmissionen (Geschichte) und je zwei zufälligen Nebenmissionen pro Kapitel. Dazu kommt ein Lager mit Truppe, Händler, Rekrutierung und einer Ehrentafel für Gefallene. Die Kampagne wird automatisch gespeichert.
- **Schnelles Gefecht**: Zufallskarte mit frei gewählter Truppe (Auftrag, Gebiet, Rang, Klassen). Zählt nicht für die Kampagne.

## Kampagne

1. *Glut über Hagenau*: Dorf befreien (Einstieg mit Tipps)
2. *Flucht in den Dunkelwald*: alle Helden zum Runenkreis bringen, Verfolger rücken nach
3. *Die Toten erwachen*: Nekromanten töten (beginnt verborgen)
4. *Grumaks Horde*: Ork-Häuptling besiegen (beginnt verborgen)
5. *Die letzte Brücke*: 6 Runden gegen Wellen halten
6. *Feuer am Aschegrat*: den Drachen Vyrnax erschlagen (Lava, Feueratem)
7. *Der Thron des Lich-Königs*: Morgath vernichten (Seelenfrost, erweckt Tote, beginnt verborgen)

**Nebenmissionen** werden zufällig erzeugt, mit Karten in fünf Gebieten (Dorf, Wald, Friedhof, Ruinen, Sumpf):
- Säubern: alle Feinde besiegen
- Befreien: Dorfbewohner befreien (Held daneben stellen)
- Artefakt: Siegel holen und zum Runenkreis bringen. Fällt der Träger, bleibt es liegen.
- Geleitschutz: Ein Wagen fährt jede Runde 3 Felder zum Runenkreis und darf nicht zerstört werden.

**Belohnungen und Verluste**
- Gold und Beute für Siege
- Erfahrung: 1 EP pro Feind, 3 pro Boss, 1 für einen Sieg
- Verwundete fallen 1–2 Einsätze aus. Heilen kostet 30 Gold pro Einsatz.
- **Gefallene Helden sind für immer weg.** Neue Rekruten kosten 80 Gold.
- Ist die Truppe zu klein und das Gold aufgebraucht, kommen zwei Freiwillige.

**Ränge**
- Rekrut
- Veteran ab 3 EP: +1 LP, +5 Zielen
- Meister ab 7 EP: +2 LP, +10 Zielen, +10 % Krit

Bei jedem Rangaufstieg wählt der Held **eine von zwei Fähigkeiten**.

**Ausrüstung**
- Waffen: Meisterhaft und Runengeschmiedet (+Zielen, +Schaden)
- Rüstungen:
  - Lederwams
  - Kettenhemd
  - Plattenpanzer: −1 Schaden pro Treffer
  - Schattenmantel: schwer zu treffen, +1 Bewegung
- Gegenstände (Meister tragen 2):
  - Heiltrank
  - Feuerbombe
  - Rauchbombe

## Klassen

| Klasse | Start | Veteran (eine wählen) | Meister (eine wählen) |
|---|---|---|---|
| Ritter | Schwerthieb, Schildwall | Ansturm / Spott | Eiserne Haut / Klingenwirbel |
| Bogenschützin | Pfeilschuss, Wache | Gezielter Schuss / Schnellschuss | Scharfschützin / Pfeilhagel |
| Magier | Arkaner Blitz, Feuerball, Wache | Kettenblitz / Frostnova | Arkane Macht / Teleport |
| Priesterin | Heiliges Licht, Heilen, Wache | Lichtschild / Segen | Massenheilung / Heiliger Zorn |
| Assassine | Dolchstoß, Schatten | Giftklinge / Hinterhältig | Todesstoß / Schattenschritt |
| Kanonier | Handkanone, Sprengladung, Wache | Bollwerk / Schwere Ladung | Mörser / Ruhige Hand |
| Druidin | Dornenranke, Wolf rufen, Regeneration | Wurzelgriff / Rudelführerin | Sturmruf / Borkenhaut |

## Gegner

**Gewöhnliche Gegner**
- Skelett, Ork-Krieger, Goblin-Schütze, Warg
- Troll: regeneriert
- Riesenspinne: Netz, Giftbiss
- Geist: schwebt durch Hindernisse, macht Angst
- Kultist: Blutschild für Verbündete

**Bosse**
- Ork-Häuptling Grumak: Kriegsschrei
- Nekromant: erweckt Skelette
- Drache Vyrnax: fliegt, Feueratem
- Lich-König Morgath: Seelenfrost betäubt, erweckt Skelette und Geister. Fällt er, zerfallen alle Untoten.

## Regeln

**Tarnung**
- Viele Missionen beginnen verborgen: Ihr seht die Gegner, sie euch noch nicht.
- Rote Felder zeigen, wo eine Wache euch bemerkt (4 Felder mit Sichtlinie).
- Ein Angriff bricht die Tarnung. Helden auf Wache schießen dann auf die Gegner, die in Deckung rennen (Hinterhalt).
- Unentdeckte Gruppen laufen Streife.
- Die Assassine kann sich mit „Schatten“ einzeln verbergen.

**Trefferchance**
- Grundwert ist das Zielen.
- Deckung: halbe −20, volle −40, im Nahkampf nur die Hälfte, abgeduckt doppelt
- Entfernung: bis 3 Felder +10, weiter weg weniger
- Anhöhe: +10
- Rauch: −20
- Ausweichen oder Rüstung des Ziels zieht ab.
- Zustände ändern das Zielen (Segen +20, Angst −20, Gift −10).
- Ungedeckte Ziele: +30 % Krit (+2 Schaden)

**Gelände**
- Anhöhen geben +10 Zielen, kosten aber mehr Bewegung.
- Sumpf kostet mehr Bewegung.
- Explosionen reißen Kisten, Zäune und Mauern ein.
- Feuer auf dem Boden lässt Einheiten brennen.
- Fässer explodieren in Ketten.

**Zustände**

| Zustand | Wirkung |
|---|---|
| Brennt | 2 Schaden pro Runde |
| Gift | 1 Schaden pro Runde, −10 Zielen |
| Betäubt | verliert den nächsten Zug (Bosse sind immun) |
| Gefesselt | keine Bewegung |
| Angst | −20 Zielen |
| Segen | +20 Zielen |
| Regeneration | heilt pro Runde |
| Verspottet | muss den Ritter angreifen |

## Steuerung

| Eingabe | Aktion |
|---|---|
| Klick | auswählen, bewegen, angreifen |
| 1–9 | Fähigkeiten und Gegenstände |
| Tab | nächster Held / nächstes Ziel |
| Q / E | Kamera drehen |
| Mausrad | Zoom |
| WASD / Maus ziehen | Kamera schieben |
| Enter | bestätigen / Runde beenden |
| Esc | zurück / Pause |

## Speichern (für PlayGrid)

`js/storage.js` wählt automatisch, wo gespeichert wird:

1. **PlayGrid-Konto**: wenn die Seite das Spiel im iframe einbettet und ein Nutzer angemeldet ist
2. **Browser** (`localStorage`): wenn erlaubt
3. **Nur Sitzung**: sonst. Dann hilft der **Speichercode** unter „Speicherstand“ (`RW1-<Prüfsumme>-<Base64-JSON>`), den man kopieren und später wieder laden kann.

Protokoll über `postMessage` zwischen Spiel (iframe) und PlayGrid-Seite (`parent`). Alle Nachrichten haben `game: 'runenwacht'`.

| Richtung | Nachricht | Antwort |
|---|---|---|
| Spiel → Seite | `{ type: 'playgrid:hello' }` | `{ type: 'playgrid:ready', loggedIn: true/false }` |
| Spiel → Seite | `{ type: 'playgrid:save', id, key, data }` (`data` = JSON-Text) | `{ type: 'playgrid:saved', id, ok: true/false }` |
| Spiel → Seite | `{ type: 'playgrid:load', id, key }` | `{ type: 'playgrid:loaded', id, data: JSON-Text oder null }` |

Hinweise dazu:
- Das Spiel nimmt nur Nachrichten von `window.parent` an.
- Wenn die Seite nach dem Laden nicht innerhalb von 0,8 s auf `hello` antwortet, nutzt das Spiel Browser oder Sitzung.
- `playgrid:ready` darf jederzeit erneut geschickt werden (z. B. nach dem Anmelden). Das Spiel lädt dann den Spielstand aus dem Konto.
- Speichern und Laden warten höchstens 4 s auf eine Antwort.
- Aktuell gibt es nur den Schlüssel `kampagne`.

## Technik

- Three.js 0.187 mit Bloom-Nachbearbeitung, lokal in `vendor/three.min.js` (MIT, Lizenz in `vendor/THREE-LICENSE.txt`)
- Schriften Cormorant SC und Barlow Condensed lokal in `fonts/` (SIL Open Font License, Lizenztexte liegen bei)
- Figuren in `js/models.js` (Randlicht-Shader), 3D-Vorschau aller Figuren in `modelle.html`
- Alle Texturen, Modelle, Partikel und Klänge entstehen im Browser. Es gibt keine Bild- oder Tondateien.
- Keine Build-Schritte, normale `<script>`-Dateien in `js/`:

| Datei | Inhalt |
|---|---|
| `config.js` | Werte |
| `missions.js` | Story-Karten |
| `mapgen.js` | Zufallskarten |
| `campaign.js` | Kampagne |
| `storage.js` | Speichern |
| `game.js` | Zugablauf, Tarnung, Ziele |
| `abilities.js` | Fähigkeiten |
| `ai.js` | Gegner-KI |
| `main.js` | Menüs, Lager |

- PlayGrid-tauglich:
  - keine externen Quellen
  - kein `alert()`, keine Formulare, kein Vollbild
  - `localStorage` nur mit Absicherung

## Stand

- [x] Karte, Kampf, KI, Klassen, Missionen, Menü, Sound
- [x] Kampagne mit Weltkarte, Lager, Gold, Wunden und Permadeath
- [x] Ausrüstung, Fähigkeitsbäume, Assassine, Kanonier, Druidin
- [x] Speichern (Browser, Speichercode, PlayGrid-Schnittstelle)
- [x] Tarnung und Hinterhalte
- [x] Neue Gegner und Bosse
- [x] Anhöhen, Zerstörung, Feuer, Rauch, Zustände
- [x] Neue Auftragsarten und Zufallskarten
- [ ] Zwischensequenzen, Erfolge, PlayGrid-ZIP mit Cover
