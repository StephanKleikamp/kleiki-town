// Lädt absichtlich verfälschte Stadt-Dateien und lässt sie laufen. Beim Öffnen
// einer Datei bekommt die C++-Engine fremde Daten, sie darf daran nicht abstürzen.
//   ENGINE_DIR=.build/debug-out node test/import-fuzz.mjs [anzahl] [ab]
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createEngine, SAVE_SIZE } from '../src/engine/engine.js';
import * as game from '../src/game/game.js';

const [count = '120', from = '0'] = process.argv.slice(2);
const dir = process.env.ENGINE_DIR
  ? pathToFileURL(`${resolve(process.env.ENGINE_DIR)}/`)
  : new URL('../src/engine/wasm/', import.meta.url);
const { default: createModule } = await import(new URL('micropolisengine.js', dir));
const engine = await createEngine({ createModule, locateFile: (file) => fileURLToPath(new URL(file, dir)) });

const cities = new URL('../vendor/micropolis/content/micropolis/cities/', import.meta.url);
const files = readdirSync(cities).filter((f) => f.endsWith('.cty')).sort();
const HEAD = 3120; // Verlauf und Einstellungen, danach die Karte

for (let run = Number(from); run < Number(from) + Number(count); run++) {
  let random = run * 7919 + 13;
  const next = (n) => (random = (random * 48271) % 2147483647) % n;
  const bytes = new Uint8Array(readFileSync(new URL(files[next(files.length)], cities))).slice(0, SAVE_SIZE);
  const tile = (i) => {
    const word = next(1019) | (next(64) << 10);
    bytes[HEAD + i * 2] = word >> 8;
    bytes[HEAD + i * 2 + 1] = word & 255;
  };
  const kind = run % 5;
  if (kind === 0) for (let i = 0; i < HEAD; i++) bytes[i] = next(256); // Kopf reiner Zufall
  if (kind === 1) for (let i = 0; i < 300; i++) bytes[next(HEAD)] = [0, 1, 127, 128, 255][next(5)];
  if (kind === 2) for (let i = 0; i < 12000; i++) tile(i); // Karte reiner Zufall
  if (kind === 3) for (let i = 0; i < 600; i++) tile(next(12000)); // Karte angeknabbert
  if (kind === 4) bytes.fill([0, 127, 128, 255][next(4)], 0, HEAD); // Extremwerte

  try {
    if (!engine.loadBytes(bytes)) throw new Error('abgelehnt');
    engine.sim.seedRandom(run);
    engine.setDisasters(true);
    for (let step = 1; step <= 1200; step++) {
      engine.tick();
      if (step % 7 === 0) engine.sprites();
      if (step % 300 === 0) {
        game.budget(engine);
        game.report(engine);
        game.history(engine, 'money', step % 600 === 0);
        for (let layer = 0; layer < 4; layer++) engine.layer(layer).reduce((sum, v) => sum + v, 0);
        game.trigger(engine, ['fire', 'flood', 'tornado', 'quake', 'monster', 'meltdown'][next(6)]);
      }
    }
    engine.saveBytes();
  } catch (error) {
    console.log(`ABSTURZ bei Datei ${run} (Art ${kind}): ${error.message}`);
    if (process.env.VERBOSE) console.log(error.stack);
    process.exit(1);
  }
  if ((run + 1) % 20 === 0) console.log(`${run + 1} Dateien ohne Absturz`);
}
console.log(`OK: ${count} verfälschte Dateien`);
