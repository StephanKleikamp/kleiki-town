# Kleiki-Town

Städtebau-Simulation im Browser mit eigener 3D-Optik:
**<https://kleiki-town.stephan-kleikamp.de>**
Kleiki-Town ist eine **veränderte Fassung** des freien Quellcodes aus
[MicropolisCore](https://github.com/SimHacker/MicropolisCore) und nicht das
Originalprogramm.

[Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner under the Micropolis Public Name License.](https://www.micropolis.com)

## Stand

Phasen 1 bis 5: Die Städte erscheinen als 3D-Karte, man kann bauen und abreißen
(Maus oder Finger) und regiert die Stadt: Haushalt und Steuern, Meldungen auf
Deutsch, Bericht mit Bewertung und Diagrammen, neue Karten, acht Szenarien und
Katastrophen. Autos, Züge, Schiffe, Flugzeug, Hubschrauber, Tornado und Monster
bewegen sich in 3D, es raucht und brennt, Tag und Nacht wechseln, dazu Geräusche
und Einblendungen für Verkehr, Verschmutzung, Kriminalität und Bodenwert.
Städte lassen sich im Browser speichern (drei Plätze und automatisch), als
`.cty`-Datei herunterladen und öffnen, als Bild festhalten; das Spiel ist als App
installierbar und läuft ohne Netz.
Dazu der **Aquarium-Modus** (eine Bau-KI im Browser lässt eine Stadt wachsen, die
Kamera kreist, ein Tippen übergibt) und der **KI-Berater** (drei Tipps auf
Knopfdruck, über Groq).
Die 3D-Karte ist auf Mac und iPad getestet. Veröffentlicht am 2026-12-10.
Entstehungsgeschichte: [docs/plan.md](docs/plan.md).

## Befehle

```bash
npm install
npm run dev                      # Entwicklungsserver
npm test                         # alles, was ohne Browser geht (82 Tests)
npm run build                    # nach dist/
node test/browser.mjs <url>      # Browser-Test gegen eine laufende Instanz (einige Minuten)
node tools/shot.mjs <url> <ordner>  # Bildschirmfotos der Karte, Optionen im Dateikopf
tools/build-engine.sh            # Engine neu bauen (braucht nur Docker, ~30 s)
tools/build-engine.sh debug      # Engine mit AddressSanitizer
ENGINE_DIR=.build/debug-out test/fuzz.sh 8   # alle Städte durchprüfen (einige Minuten)
```

Nach jeder Änderung am C++-Code: Debug-Engine bauen, `fuzz.sh` laufen lassen,
dann die normale Engine bauen und `src/engine/wasm` mit einchecken.

## Betrieb

Läuft unter <https://kleiki-town.stephan-kleikamp.de>: nginx liefert das Spiel aus,
daneben läuft im selben Container der KI-Berater (`server/advisor.js`, Node ohne
Abhängigkeiten, `start.sh`). Er braucht die Umgebungsvariable `GROQ_API_KEY`; fehlt
sie, meldet er sich als nicht erreichbar und das Spiel läuft sonst normal. Ein Push
auf `main` veröffentlicht die neue Fassung.
Lokal genauso bauen:

```bash
docker build -t kleiki-town-local . && docker run -d --rm -p 127.0.0.1:8099:80 --name kleiki-town-local kleiki-town-local
```

Die Seite zählt Aufrufe ohne Cookies über `stats.stephan-kleikamp.de` (Skript in
`index.html`, erlaubt in der CSP). Wer eine eigene Kopie betreibt, nimmt beides heraus.
Der Datenschutz-Text zum Spiel liegt in
[docs/datenschutz-abschnitt-39.html](docs/datenschutz-abschnitt-39.html); ändert sich,
was im Browser gespeichert wird oder was an den Berater geht, muss er mitgeändert
werden.

## Aufbau

- `src/engine/engine.js` – Schicht um die WebAssembly-Engine
- `src/engine/wasm/` – gebaute Engine samt der 32 Städte
- `src/map/tiles.js` – Kachelnummer der Engine → Bodenart und Modelle (ohne Grafik)
- `src/render/models.js` – alle Modelle, im Code aus Grundkörpern gebaut (`shapes.js`)
- `src/render/cityView.js` – die Stadt als `InstancedMesh` je Modell (`pool.js`),
  baut nur geänderte Felder neu
- `src/render/stage.js` – Renderer, Licht, Schatten, Kamera
- `src/build/tools.js` – Werkzeuge, Preise, getroffene Felder
- `src/build/builder.js` – Vorschau und Bauen mit der Engine
- `src/build/input.js` – Zeiger und Tasten beim Bauen
- `src/render/preview.js`, `src/ui/toolbar.js` – Vorschau in 3D, Werkzeugleiste
- `src/game/game.js` – Haushalt, Bericht, Verlauf, Szenarien, Katastrophen (ohne Grafik)
- `src/game/texts.js` – alle deutschen Texte des Spielsystems
- `src/ui/dialogs.js`, `src/ui/notices.js`, `src/ui/chart.js` – Fenster, Meldungen, Diagramme
- `src/life/` – Positionen der Figuren, fahrende Autos, Tageslauf, Einblendungen (ohne Grafik)
- `src/render/life.js` – fasst `actors.js` (Figuren), `cars.js`, `effects.js` (Rauch,
  Feuer, Explosionen) und `overlay.js` zusammen
- `src/audio/sounds.js` – alle Geräusche per Web Audio, keine Tondateien
- `src/ui/viewtools.js` – Knöpfe für Einblendungen, Tageszeit und Ton
- `src/game/saves.js` – Format und Ablage der Spielstände (ohne Oberfläche)
- `src/ui/savesDialog.js` – Fenster „Speichern und Laden“, Dateien
- `src/sw.js` – Service Worker; `vite.config.js` setzt beim Bauen die Dateiliste davor
- `public/` – Symbol (`icon.svg`, daraus die PNGs), Manifest, Lizenztexte
- `src/ai/mayor.js` – die Bau-KI (ohne Grafik)
- `src/ui/aquarium.js` – Aquarium-Modus: Takt der Bau-KI, Kameraflug, Anzeige
- `src/game/adviceFields.js` – die Zahlen, die der Berater bekommt (Browser und Server)
- `src/game/advice.js`, `src/ui/advisor.js` – Zahlen aus der Engine lesen, Fenster
- `server/advisor.js` – nimmt die Zahlen an, fragt Groq, bremst
- `src/main.js` – Spieltakt und Oberfläche
- `vendor/micropolis/` – C++-Quellcode und Städte, Änderungen in
  [AENDERUNGEN.md](vendor/micropolis/AENDERUNGEN.md)

## Gut zu wissen über die Engine

- Karte: 120 × 100 Felder, **spaltenweise** (`x * 100 + y`). Die unteren 10 Bit
  sind die Kachelnummer, der Rest Flags (Strom, Zonenmitte, …).
- `map()` liefert eine Sicht in den Speicher der Engine. Nicht aufheben.
- 768 Aufrufe von `simTick()` sind bei Tempo 3 ein Spieljahr.
- Jede Rückmeldung in `CALLBACKS` muss als Funktion existieren.
- `setCallback()` muss vor `init()` kommen.
- Nachfrage (`updateDemand`) reicht bis ±1500 (Wohnen intern bis 2000).
- `seedRandom(n)` nach dem Laden macht einen Verlauf wiederholbar.

## Gut zu wissen über die 3D-Karte

- Ein Feld ist eine Einheit groß, x zeigt nach Osten, z nach Süden, die Kartenmitte
  liegt im Ursprung.
- Gebäude hängen an ihrer Zonenmitte (Flag `ZONEBIT`), die übrigen Felder der
  Grundfläche färben nur den Boden.
- Zu jedem Modellnamen aus `tiles.js` muss es ein Modell geben. `npm test` prüft
  das für alle 1024 Kachelnummern.
- Dreiecke sparen: Flaches mit `Shapes.flat()`, keine Unterseiten. Eine große Stadt
  hat etwa 600.000 Dreiecke in rund 80 Zeichenaufrufen.
- Schatten werden nur nach Änderungen neu berechnet, höchstens einmal pro Sekunde.
  Bleibt die Bildrate dauerhaft unter 30, schaltet `stage.js` die Schatten ab und
  senkt die Auflösung.
- `?debug` an der Adresse zeigt Bildrate, Zeichenaufrufe und Grafikchip.

## Gut zu wissen übers Bauen

- Die Vorschau ist ein Probelauf in der Engine (`engine.dryRun`): bauen, Preis und
  Ergebnis ablesen, Karte und Kasse zurücksetzen. So stimmen Preis und Regeln immer.
- Gebaut wird erst beim Loslassen. Ein zweiter Finger bricht ab.
- Beim Bauen gehören linke Maustaste und einzelner Finger dem Werkzeug; Kamera über
  rechte Taste (drehen), Leertaste oder mittlere Taste (verschieben), zwei Finger.
- Die Engine reißt Gebäude nur an der Mitte ab, `buildingAt` findet sie von jedem
  Feld aus. Beim Flughafen erkennt die Engine die Mitte nicht (Fehler im Original),
  dort wird das Feld rechts daneben getroffen.
- Gebiete wachsen nur mit Strom und einer Straße direkt daneben.

## Gut zu wissen übers Spielsystem

- Der Haushalt läuft ohne den Automatik-Modus der Engine (`setAutoBudget(false)`):
  Mit Automatik rechnet sie gekürzte Beträge ab, tut aber so, als wäre voll bezahlt.
- `showBudgetAndWait` kommt mitten in `simTick()`, vor der Abrechnung.
- Solange ein Fenster offen ist, steht die Zeit.
- Feuer und Überschwemmung können in der Engine ins Leere gehen (kein Ufer, nichts
  Brennbares). `trigger()` versucht es mehrmals und meldet sonst, warum nichts passiert.

## Gut zu wissen über Leben und Ton

- Die Engine meldet Figuren in Pixeln der alten 2D-Grafik (16 je Feld), gemessen an
  einer Ecke. Die Versätze zur Mitte stehen in `src/life/sprites.js`; ein Test prüft,
  dass Züge genau auf Schienen liegen.
- Die fahrenden Autos sind Zierde ohne Einfluss auf die Simulation. Wo die Engine
  Verkehr meldet, sind mehr unterwegs.
- Datenschichten: 60 × 50 Bytes (Blöcke von 2 × 2 Feldern), spaltenweise.
- Fenster leuchten nachts über das Eckattribut `lamp` (`shapes.js`, `material.js`).
- Tag und Nacht laufen nach echter Zeit (4 Minuten je Umlauf) und stehen bei Pause.
- Geräusche meldet die Engine nur mit `setEnableSound(true)`. Der Browser erlaubt Ton
  erst nach einem Klick („Stadt starten“).
- Weder Ton- noch Tageszeit-Einstellung wird gespeichert.

## Gut zu wissen über Speichern und App

- Ein Spielstand ist die `.cty`-Datei der Engine (27120 Bytes) plus das, was darin
  fehlt: Name, Schwierigkeit, Zuschüsse, Szenario-Aufgabe mit Restzeit,
  Katastrophen-Schalter. Eine heruntergeladene Datei enthält nur die `.cty`.
- Die Verkehrsdichte gehört nicht zum Format: Nach dem Laden sind die Straßen erst
  leer, und einzelne Häuser verändern sich sofort. Das ist im Original genauso.
- Fremde Dateien prüft `isCityFile` (Länge, Kachelnummern), bevor die Engine sie sieht.
  `repairCityFile` nimmt Gebäuden die Mitte, die über den Kartenrand ragen würden:
  Die Engine schriebe sonst in fremden Speicher und stürzte ab. `test/import-fuzz.mjs`
  (Teil von `fuzz.sh`) prüft das mit absichtlich verfälschten Dateien.
- Automatisch gespeichert wird nur, wenn man selbst etwas verändert hat (bauen,
  Haushalt, Katastrophe, Laden): alle 15 s, beim Wegwischen und vor einem
  Stadtwechsel. So überschreibt das Ansehen einer Beispielstadt nichts.
- Im Browser liegen `localStorage` `kleiki-town.save.auto|1|2|3` und der
  Zwischenspeicher `kleiki-town-<version>` des Service Workers. Keine Cookies.
- Der Service Worker meldet sich erst nach „Stadt starten“ an. Antwortet der Server
  mit 401 (Passwortschutz), meldet er sich ab, damit der Browser nach dem Passwort fragt.
- Eine neue Fassung lädt beim nächsten Öffnen aus dem Netz; ohne Netz gilt die alte,
  bis alle Tabs einmal geschlossen waren.

## Gut zu wissen über Aquarium und Berater

- Die Bau-KI legt ein Raster aus Blöcken (4 × 2 Gebiete) auf das größte
  zusammenhängende Stück Land, mit Industrie auf einer Seite, und baut, wonach
  gefragt wird. Geht das Geld aus, bekommt sie Zuschuss.
- Über Straßen mit Verkehr nimmt die Engine keine Stromleitung an; die KI reißt das
  Feld kurz ab und baut es neu.
- Eine neue Stadt beginnt nach 80 Spieljahren oder wenn kein Platz mehr ist, außer
  man hat selbst daran weitergebaut.
- Eine Aquarium-Stadt wird erst gespeichert, wenn man selbst etwas ändert. Die
  bisherige automatisch gespeicherte Stadt zieht dann auf einen freien Speicherplatz
  um; ist keiner frei, bleibt sie, und die neue wird nicht automatisch gespeichert.
- Der Berater bekommt nur Zahlen (`clean()` verwirft alles andere), kein freier Text
  gelangt in den Prompt.
- Bremse: 5 Fragen je Anschluss in 10 Minuten, 4 je Minute und 300 je Tag insgesamt,
  weil sich mehrere Apps das Groq-Kontingent teilen.

## Gut zu wissen über Gebäude, Effekte und Musik

- Die Gebäude stammen aus Kenneys City Kits (CC0). `node tools/kenney.mjs <suburban>
  <commercial> <industrial>` packt eine Auswahl in `public/models/kenney.bin`; die
  Farben setzt `src/render/kenney.js`. Die selbst gebauten Gebäude in `models.js`
  sind in den Einstellungen als „Klassisch“ wählbar.
- Grafik-Effekte (`src/render/postfx.js`: N8AO, postprocessing) und Musik
  (`src/audio/music.js`) sind aus, bis man sie einschaltet. Die Musik liegt nicht
  im Offline-Speicher.
- Gespeichert wird nur, was vom Standard abweicht: `kleiki-town.houses`,
  `kleiki-town.options` (steht in der Datenschutzerklärung, Abschnitt 39).
- Ohne Grafikkarte ist der Browser-Test mit den neuen Gebäuden oder Effekten sehr
  langsam. Er läuft deshalb meist klassisch und braucht trotzdem gut 25 Minuten.

## Gut zu wissen über Hilfen im Spiel

- **Blitz** (`src/render/alerts.js`): Gebäudemitten ohne das Strom-Bit der Engine.
- **Info** (`src/game/inspect.js`): Werte aus dem Abfrage-Werkzeug der Engine
  (`engine.query`), Art und Versorgung aus der Karte. Dazu **Balken zur
  Auslastung** (`bars`): Stromnetz (Felder mit Strom gegen die Leistung aller
  Kraftwerke, 700 je Kohle, 2.000 je Atom), Finanzierung von Polizei und Feuerwehr,
  Versorgung mit Krankenhäusern, Belegung von Gebieten, Verkehr auf Straßen.
  Die Zähler kommen aus `engine.stats()` und stehen auf einer frischen Karte bis
  zur ersten Zählung auf 0 (dann „Wird gezählt“). Die Abdeckungskarten für Polizei
  und Feuerwehr gibt die Engine nicht nach außen, deshalb zeigt die Wache die
  Finanzierung statt der Reichweite.
- **Sprechblase** (`src/ui/tooltip.js`): am Rechner nach kurzem Ruhen der Maus, am
  Handy nach einem Tipp (verschwindet nach 8 s), nur ohne Bauwerkzeug und nicht
  über freiem Gelände. Zeichnet mit denselben Bausteinen wie die Info-Karte
  (`src/ui/detail.js`), speichert nichts. Balkenbreite per CSS-Variable, weil die
  CSP Inline-Stile verbietet.
- **Erste Schritte** (`src/game/guide.js`): Die Aufgaben werden an der Karte
  erkannt, gespeichert wird nichts.
- **Rückgängig** (`src/build/history.js`): merkt sich je Aktion die geänderten
  Felder und den Preis, eine Minute lang.
- **Übersichtskarte** (`src/map/minimap.js`, `src/ui/minimap.js`).
- **Erfolge** (`src/game/achievements.js`): zählen nur in Städten mit dem Vermerk
  `own` (neue Karte oder Anleitung), Szenario-Siege immer. Gespeichert in
  `kleiki-town.achievements` (Datenschutz, Abschnitt 39).

## Lizenz

GPL-3.0-oder-neuer mit Zusatzbedingungen von Electronic Arts:
[LICENSE](LICENSE), [MicropolisGPLLicenseNotice.md](MicropolisGPLLicenseNotice.md).
Für den Namen gilt die
[Micropolis Public Name License](MicropolisPublicNameLicense.md).
