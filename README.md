# Kleiki-Town

Städtebau-Simulation im Browser mit eigener 3D-Optik (in Arbeit).
Kleiki-Town ist eine **veränderte Fassung** des freien Quellcodes aus
[MicropolisCore](https://github.com/SimHacker/MicropolisCore) und nicht das
Originalprogramm.

[Micropolis is a registered trademark of Micropolis Corporation (Micropolis GmbH) and is licensed here as a courtesy of the owner under the Micropolis Public Name License.](https://www.micropolis.com)

## Stand

Phase 0 fertig: Die Simulation läuft im Browser und in Node, Datum, Kasse und
Einwohner ändern sich, die Rückmeldungen der Engine kommen in JavaScript an.
Noch keine Karte, noch nicht veröffentlicht. Weitere Phasen: [docs/plan.md](docs/plan.md).

## Befehle

```bash
npm install
npm run dev                      # Entwicklungsserver
npm test                         # Engine ohne Grafik (11 Tests)
npm run build                    # nach dist/
node test/browser.mjs <url>      # Browser-Test gegen eine laufende Vorschau
tools/build-engine.sh            # Engine neu bauen (braucht nur Docker, ~30 s)
tools/build-engine.sh debug      # Engine mit AddressSanitizer
ENGINE_DIR=.build/debug-out test/fuzz.sh 8   # alle Städte durchprüfen (einige Minuten)
```

Nach jeder Änderung am C++-Code: Debug-Engine bauen, `fuzz.sh` laufen lassen,
dann die normale Engine bauen und `src/engine/wasm` mit einchecken.

## Aufbau

- `src/engine/engine.js` – Schicht um die WebAssembly-Engine
- `src/engine/wasm/` – gebaute Engine samt der 32 Städte
- `src/main.js` – vorläufige Oberfläche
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

## Lizenz

GPL-3.0-oder-neuer mit Zusatzbedingungen von Electronic Arts:
[LICENSE](LICENSE), [MicropolisGPLLicenseNotice.md](MicropolisGPLLicenseNotice.md).
Für den Namen gilt die
[Micropolis Public Name License](MicropolisPublicNameLicense.md).
