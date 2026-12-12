// Rückgängig gegen die echte Engine.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine } from '../src/engine/engine.js';
import { apply } from '../src/build/builder.js';
import { createHistory, UNDO_SECONDS } from '../src/build/history.js';
import { linePath, toolById } from '../src/build/tools.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);

async function setup() {
  const engine = await createEngine({ createModule, locateFile: (f) => fileURLToPath(new URL(f, dir)) });
  engine.generate(1);
  engine.sim.clearMap();
  engine.sim.totalFunds = 50_000;
  let now = 0;
  const history = createHistory(engine, () => now);
  const build = (id, tiles) => history.record(toolById(id).label, () => apply(engine, toolById(id), tiles));
  return { engine, history, build, wait: (seconds) => (now += seconds) };
}

test('Rückgängig stellt Felder und Geld wieder her, das Jüngste zuerst', async () => {
  const { engine, history, build } = await setup();
  const empty = engine.map().slice();
  build('road', linePath([10, 10], [20, 10]));
  const withRoad = engine.map().slice();
  build('res', [[15, 20]]);
  engine.tick(400); // inzwischen läuft die Stadt weiter

  assert.equal(history.undo().label, 'Wohnen');
  assert.equal(engine.map()[14 * 100 + 19], withRoad[14 * 100 + 19]);
  assert.equal(history.undo().label, 'Straße');
  assert.deepEqual(engine.map(), empty);
  assert.equal(engine.sim.totalFunds, 50_000);
  assert.equal(history.undo(), null);
});

test('Auch ein Abriss lässt sich zurücknehmen', async () => {
  const { engine, history, build } = await setup();
  build('police', [[30, 30]]);
  const standing = engine.map().slice();
  build('bulldoze', [[31, 31]]);
  assert.notDeepEqual(engine.map(), standing);
  history.undo();
  assert.deepEqual(engine.map(), standing);
  assert.equal(engine.sim.totalFunds, 49_500);
});

test('Nach einer Minute und nach Fehlversuchen gibt es nichts zurückzunehmen', async () => {
  const { history, build, wait } = await setup();
  build('res', [[20, 20]]);
  build('res', [[20, 20]]); // steht schon
  assert.equal(history.last().label, 'Wohnen');
  history.undo();
  assert.equal(history.last(), null);
  build('res', [[20, 20]]);
  wait(UNDO_SECONDS + 1);
  assert.equal(history.undo(), null);
});
