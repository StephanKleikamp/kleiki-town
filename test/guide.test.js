// „Erste Schritte“ gegen die echte Engine: Wer die Aufgaben befolgt, kommt durch.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine, TILE_MASK, WORLD_H } from '../src/engine/engine.js';
import { apply } from '../src/build/builder.js';
import { linePath, toolById } from '../src/build/tools.js';
import { findSite, progress, STEPS } from '../src/game/guide.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);
const start = () => createEngine({ createModule, locateFile: (f) => fileURLToPath(new URL(f, dir)) });

test('Die Aufgaben werden nacheinander erkannt', async () => {
  const engine = await start();
  engine.generate(1);
  engine.sim.clearMap();
  engine.sim.totalFunds = 100_000;
  const build = (id, tiles) => assert.ok(apply(engine, toolById(id), tiles).count, `${id} nicht gebaut`);
  const step = () => {
    engine.tick(64); // Strom verteilt die Engine erst mit der Zeit
    return progress(engine.map());
  };
  assert.equal(step(), 0);
  build('coal', [[10, 20]]);
  assert.equal(step(), 1);
  build('res', [[18, 20]]);
  assert.equal(step(), 2);
  build('wire', linePath([13, 20], [16, 20]));
  assert.equal(step(), 3);
  build('road', linePath([14, 22], [30, 22]));
  assert.equal(step(), 4);
  build('com', [[22, 20]]);
  build('ind', [[27, 20]]);
  assert.equal(step(), 5, 'noch ohne Strom');
  build('wire', [[20, 20]]);
  build('wire', linePath([24, 20], [25, 20]));
  assert.equal(step(), STEPS.length, 'Gewerbe und Industrie liegen an Strom und Straße');
});

test('Die Anleitung beginnt auf freiem Land', async () => {
  const engine = await start();
  for (const seed of [1, 7, 4711]) {
    engine.generate(seed);
    const [x, y] = findSite(engine.map());
    const map = engine.map();
    let water = 0;
    for (let dx = -5; dx < 5; dx++) for (let dy = -4; dy < 4; dy++) {
      const t = map[(x + dx) * WORLD_H + y + dy] & TILE_MASK;
      if (t >= 2 && t <= 20) water++;
    }
    assert.ok(water < 16, `Seed ${seed}: ${water} Felder Wasser`);
  }
});
