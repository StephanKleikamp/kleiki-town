// Lässt eine Stadt lange laufen und meldet, ob und wann die Engine abstürzt.
// Aufruf: node test/stress.mjs <stadt|gen:123|SC_HAMBURG> <jahre> [disasters=0|1] [zufallsstart]
// TOOLS=1 lässt nebenbei an zufälligen Stellen bauen und abreißen.
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createEngine } from '../src/engine/engine.js';
import * as game from '../src/game/game.js';

const [city = 'haight', years = '10', disasters = '1', seed = '1'] = process.argv.slice(2);
// ENGINE_DIR=.build/debug-out prüft die Engine mit AddressSanitizer.
const dir = process.env.ENGINE_DIR
  ? pathToFileURL(`${resolve(process.env.ENGINE_DIR)}/`)
  : new URL('../src/engine/wasm/', import.meta.url);
const { default: createModule } = await import(new URL('micropolisengine.js', dir));
const recent = [];
let ticks = 0;
const engine = await createEngine({
  createModule,
  locateFile: (file) => fileURLToPath(new URL(file, dir)),
  onEvent: (name, data) => {
    if (name === 'simulateRobots') return;
    recent.push(`${ticks} ${name} ${JSON.stringify(data)}`);
    if (recent.length > 8) recent.shift();
  },
});
if (city.startsWith('gen:')) engine.generate(Number(city.slice(4)));
else if (city.startsWith('SC_')) engine.loadScenario(city);
else if (!engine.loadCity(city)) throw new Error(`Stadt ${city} nicht gefunden`);
engine.sim.seedRandom(Number(seed)); // gleicher Startwert = gleicher Verlauf
engine.setDisasters(disasters === '1');
try {
  const tools = Object.keys(engine.module.EditingTool).filter((key) => key.startsWith('TOOL_'));
  let random = Number(seed) + 7;
  const next = (n) => (random = (random * 48271) % 2147483647) % n;
  for (; ticks < Number(years) * 768; ticks++) {
    if (process.env.TOOLS && ticks % 5 === 0) {
      engine.sim.totalFunds = 1_000_000;
      engine.sim.doTool(engine.module.EditingTool[tools[next(tools.length)]], next(120), next(100));
    }
    engine.tick();
    if (ticks % 7 === 0) engine.sprites(); // das Spiel fragt die Figuren in jedem Bild ab
    // Ab und zu alles aufrufen, was das Spiel von der Engine abfragt.
    if (ticks % 400 === 200) {
      for (let layer = 0; layer < 4; layer++) engine.layer(layer).reduce((sum, v) => sum + v, 0);
      game.budget(engine);
      game.report(engine);
      game.history(engine, 'crime', next(2) === 1);
      if (process.env.TOOLS) {
        game.setTax(engine, next(21));
        game.setFunding(engine, ['roads', 'police', 'fire'][next(3)], next(101));
        game.trigger(engine, ['fire', 'flood', 'tornado', 'quake', 'monster', 'meltdown'][next(6)]);
      }
    }
  }
  console.log(`${city} disasters=${disasters} seed=${seed}: OK ${years} Jahre, Einwohner ${engine.state().population}`);
} catch (error) {
  const s = engine.sim;
  console.log(`${city} disasters=${disasters} seed=${seed}: ABSTURZ bei Schritt ${ticks} (${(ticks / 768).toFixed(2)} Jahre) phase=${s.phaseCycle} simCycle=${s.simCycle} time=${s.cityTime}: ${error.message}`);
  if (process.env.VERBOSE) console.log(recent.join('\n'), '\n', error.stack);
}
