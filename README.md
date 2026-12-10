# Kleiki-Town

Städtebau-Simulation im Browser mit eigener 3D-Optik (in Arbeit).
Kleiki-Town ist eine **veränderte Fassung** des freien Quellcodes aus
[MicropolisCore](https://github.com/SimHacker/MicropolisCore) und nicht das
Originalprogramm.

[Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner under the Micropolis Public Name License.](https://www.micropolis.com)

## Stand

Phasen 1 und 2: Die mitgelieferten Städte erscheinen als 3D-Karte, die Simulation
läuft darin weiter, und man kann bauen und abreißen (Maus oder Finger). Stephan hat
die 3D-Karte am 2026-12-10 auf Mac und iPad für gut befunden.
Noch nicht gespeichert wird (Phase 5). Noch nicht veröffentlicht.
Weitere Phasen: [docs/plan.md](docs/plan.md).

## Befehle

```bash
npm install
npm run dev                      # Entwicklungsserver
npm test                         # Engine, Kacheln, 3D-Aufbau und Bauen ohne Browser (25 Tests)
npm run build                    # nach dist/
node test/browser.mjs <url>      # Browser-Test gegen eine laufende Vorschau (~4 min)
node tools/shot.mjs <url> <ordner>  # Bildschirmfotos der Karte, Optionen im Dateikopf
tools/build-engine.sh            # Engine neu bauen (braucht nur Docker, ~30 s)
tools/build-engine.sh debug      # Engine mit AddressSanitizer
ENGINE_DIR=.build/debug-out test/fuzz.sh 8   # alle Städte durchprüfen (einige Minuten)
```

Nach jeder Änderung am C++-Code: Debug-Engine bauen, `fuzz.sh` laufen lassen,
dann die normale Engine bauen und `src/engine/wasm` mit einchecken.

## Vorschau

<https://kleiki-town.stephan-kleikamp.de> mit Passwort (Benutzer `stephan`,
Passwort auf dem Server in `/root/.kleiki-town-preview-password`).
Coolify-Projekt `qkzafugvg18rby6pb9hddqav`, App `enbdbsknxc4dcdglut1xbo9l`;
ein Push auf `main` deployt. Lokal wie in Coolify bauen:

```bash
docker build -t kleiki-town-local . && docker run -d --rm -p 127.0.0.1:8099:80 --name kleiki-town-local kleiki-town-local
```

Browser-Test gegen die Vorschau:

```bash
E2E_AUTH="stephan:$(cat /root/.kleiki-town-preview-password)" node test/browser.mjs https://kleiki-town.stephan-kleikamp.de/
```

Bei der Veröffentlichung: Passwortschutz aus, `X-Robots-Tag` in `nginx.conf` entfernen,
Cockpit-Tracker einbauen (siehe [docs/plan.md](docs/plan.md), Phase 6).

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

## Lizenz

GPL-3.0-oder-neuer mit Zusatzbedingungen von Electronic Arts:
[LICENSE](LICENSE), [MicropolisGPLLicenseNotice.md](MicropolisGPLLicenseNotice.md).
Für den Namen gilt die
[Micropolis Public Name License](MicropolisPublicNameLicense.md).
