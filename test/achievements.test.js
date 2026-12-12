// Erfolge: gegen die echte Engine und mit einem nachgemachten Speicher.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine } from '../src/engine/engine.js';
import { apply } from '../src/build/builder.js';
import { linePath, toolById } from '../src/build/tools.js';
import { ACHIEVEMENTS, createRecord, measure } from '../src/game/achievements.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);
const start = () => createEngine({ createModule, locateFile: (f) => fileURLToPath(new URL(f, dir)) });

function memory() {
  const entries = new Map();
  return { entries, getItem: (k) => entries.get(k) ?? null, setItem: (k, v) => entries.set(k, v), removeItem: (k) => entries.delete(k) };
}

test('Eine neue Stadt hat noch nichts erreicht, auch nach einer großen', async () => {
  const engine = await start();
  engine.loadCity('haight');
  engine.tick(800);
  engine.generate(3);
  engine.tick(800);
  const record = createRecord(memory());
  assert.deepEqual(record.check(measure(engine)), []);
  assert.equal(record.next().id, 'plant');
});

test('Gebautes wird erkannt und nur einmal gemeldet', async () => {
  const engine = await start();
  engine.generate(1);
  engine.sim.clearMap();
  engine.sim.totalFunds = 100_000;
  apply(engine, toolById('coal'), [[10, 20]]);
  apply(engine, toolById('park'), linePath([5, 40], [34, 40]));
  const storage = memory();
  const record = createRecord(storage);
  assert.deepEqual(record.check(measure(engine)).map((a) => a.id), ['plant', 'parks', 'rich']);
  assert.deepEqual(record.check(measure(engine)), []);
  // Nach dem Neuladen noch da, nach dem Löschen nicht mehr gespeichert.
  assert.equal(createRecord(storage).count(), 3);
  record.clear();
  assert.equal(storage.entries.size, 0);
});

test('Kaputtes oder Fremdes im Speicher stört nicht', () => {
  for (const saved of ['{', '"x"', 'null', '{"plant":"gestern","gibtsnicht":1}']) {
    const storage = memory();
    storage.setItem('kleiki-town.achievements', saved);
    assert.equal(createRecord(storage).count(), 0, saved);
  }
  assert.equal(createRecord(null).unlock('scenario').title, 'Krisenfest');
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
});
