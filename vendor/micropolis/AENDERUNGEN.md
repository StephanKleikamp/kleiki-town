# Herkunft und Änderungen

Quelle: <https://github.com/SimHacker/MicropolisCore>,
Commit `9818f4f7a0b6f65fbc33f3a57aa02555671baf38` (2026-11-10).

Übernommen: `packages/micropolis-engine` (C++), `content/micropolis/cities`,
`LICENSE`, `MicropolisGPLLicenseNotice.md`, `MicropolisPublicNameLicense.md`.
Die fertig gebaute Engine aus dem Ursprungs-Repo wird **nicht** verwendet.
Kleiki-Town baut sie selbst mit `tools/build-engine.sh` nach `src/engine/wasm`.

## Änderungen am Quellcode (Stand 2026-12-10)

Die unveränderte Engine stürzte bei eingeschalteten Katastrophen nach wenigen
Spieljahren zufällig ab (`memory access out of bounds`). Gefunden mit
AddressSanitizer. Jede Stelle ist im Code mit `Kleiki-Town:` markiert.

| Datei (`packages/micropolis-engine/src`) | Fehler | Korrektur |
| --- | --- | --- |
| `micropolis.cpp` | Zeiger `callback` im Konstruktor nicht gesetzt, `setCallback()` löschte Zufallsspeicher | mit `NULL` vorbelegt |
| `sprite.cpp` | Fahrzeuge per `malloc()` angelegt, `std::string name` nie konstruiert | `new SimSprite()` |
| `evaluate.cpp` | Abstimmung griff auf `problemTable[10]` bei 10 Einträgen zu | `>=` statt `>` |
| `fileio.cpp` | `loadScenario()` baute `std::string` aus `NULL` | leere Zeichenkette |
| `budget.cpp` | `updateFundEffects()` wurde nie aufgerufen, Sparen bei Straßen, Polizei und Feuerwehr hatte keine Folgen | Aufruf nach der Abrechnung ergänzt |

Außerdem macht `emscripten.cpp` für die Oberfläche weitere Funktionen und Werte
sichtbar (Haushalt, neue Städte, Szenarien, Katastrophen, Verlauf, Probleme der
Bürger, Datenschichten für die Einblendungen, eine Kennung je beweglicher Figur,
das Speichern einer Stadt in eine Datei).
Das Verhalten der Simulation ändert sich dadurch nicht.

Vor der Veröffentlichung entfernt: der Markenname von Electronic Arts, wo er nicht
Teil eines Lizenztexts war (drei Kommentare in `emscripten.cpp` und `fileio.cpp`,
sieben Bytes Speicherreste im Verlaufsteil von `cities/neatmap.cty`).

## Bau

Emscripten 7.0.4, `-O2`, zusätzlich `-sDYNAMIC_EXECUTION=0`: Die Engine braucht
kein `eval`, in der Content-Security-Policy genügt `'wasm-unsafe-eval'`.
