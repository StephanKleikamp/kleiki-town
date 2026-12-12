// „Was steht da?“ gegen die echte Engine.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine } from '../src/engine/engine.js';
import { apply } from '../src/build/builder.js';
import { linePath, toolById } from '../src/build/tools.js';
import { inspect } from '../src/game/inspect.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);

async function emptyLand() {
  const engine = await createEngine({ createModule, locateFile: (f) => fileURLToPath(new URL(f, dir)) });
  engine.generate(1);
  engine.sim.clearMap();
  engine.sim.totalFunds = 100_000;
  return engine;
}

const value = (info, label) => info.rows.find((row) => row.label === label)?.value;

test('Ein Gebiet ohne Strom und Straße sagt, was fehlt', async () => {
  const engine = await emptyLand();
  apply(engine, toolById('res'), [[20, 20]]);
  // Auch eine Ecke des Gebiets gehört dazu.
  const info = inspect(engine, 21, 21);
  assert.equal(info.title, 'Wohngebiet (noch leer)');
  assert.equal(value(info, 'Strom'), 'Nein');
  assert.equal(value(info, 'Straße'), 'Nein');
  assert.equal(value(info, 'Dichte'), undefined);
  assert.match(info.hint, /Stromleitung/);
  assert.equal(info.tiles.length, 9);

  apply(engine, toolById('road'), linePath([19, 22], [22, 22]));
  assert.equal(value(inspect(engine, 20, 20), 'Straße'), 'Ja');
});

test('Die Abfrage kostet nichts und ändert die Karte nicht', async () => {
  const engine = await emptyLand();
  engine.loadCity('haight');
  engine.tick(200);
  const before = engine.map().slice();
  const funds = engine.sim.totalFunds;
  const titles = new Set();
  for (let x = 0; x < 120; x += 3) for (let y = 0; y < 100; y += 3) {
    const info = inspect(engine, x, y);
    titles.add(info.title);
    for (const row of info.rows) assert.ok(row.value, `${info.title}: ${row.label} ohne Wert`);
  }
  assert.deepEqual(engine.map(), before);
  assert.equal(engine.sim.totalFunds, funds);
  for (const title of ['Wohngebiet', 'Gewerbegebiet', 'Industriegebiet', 'Straße']) assert.ok(titles.has(title), `${title} fehlt: ${[...titles]}`);
});

test('Außerhalb der Karte steht nichts', async () => {
  const engine = await emptyLand();
  assert.equal(inspect(engine, -1, 5), null);
  assert.equal(inspect(engine, 120, 5), null);
  assert.equal(inspect(engine, 5, 5).title, 'Freies Land');
});
