// Prüft die Engine ohne Grafik: node --test
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine, TILE_MASK, WORLD_H, WORLD_W } from '../src/engine/engine.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);
const YEAR = 768; // Simulationsschritte

async function start() {
  const events = new Map();
  const engine = await createEngine({
    createModule,
    locateFile: (file) => fileURLToPath(new URL(file, dir)),
    onEvent: (name, data) => {
      if (!events.has(name)) events.set(name, []);
      events.get(name).push(data);
    },
  });
  return { engine, events };
}

const tiles = (engine) => Array.from(engine.map(), (value) => value & TILE_MASK);

test('Stadt laden: Datum, Geld und Einwohner ändern sich', async () => {
  const { engine } = await start();
  assert.equal(engine.loadCity('haight'), true);
  engine.sim.seedRandom(1);
  const before = engine.state();
  engine.tick(2 * YEAR);
  const after = engine.state();

  assert.equal(after.year, before.year + 2);
  assert.notEqual(after.funds, before.funds);
  assert.notEqual(after.population, before.population);
  assert.ok(after.population > 10_000);
});

test('Rückmeldungen der Engine kommen mit ihren Werten in JavaScript an', async () => {
  const { engine, events } = await start();
  engine.loadCity('haight');
  engine.tick(YEAR);

  assert.match(events.get('didLoadCity')[0].filename, /haight\.cty$/);
  assert.equal(events.get('updateCityName').at(-1).cityName, 'haight');
  const date = events.get('updateDate').at(-1);
  assert.equal(date.year, engine.state().year);
  assert.ok(date.month >= 0 && date.month < 12);
  assert.equal(events.get('updateFunds').at(-1).funds, engine.state().funds);
  assert.equal(typeof events.get('updateDemand').at(-1).residential, 'number');
});

test('Fehlende Stadt wird gemeldet', async () => {
  const { engine, events } = await start();
  assert.equal(engine.loadCity('gibt-es-nicht'), false);
  assert.equal(events.get('didntLoadCity').length, 1);
});

test('Karte hat 120 × 100 Felder und verändert sich', async () => {
  const { engine } = await start();
  engine.loadCity('haight');
  engine.sim.seedRandom(1);
  const before = tiles(engine);
  assert.equal(before.length, WORLD_W * WORLD_H);
  engine.tick(YEAR);
  assert.notDeepEqual(tiles(engine), before);
});

test('Gleiche Zahl erzeugt die gleiche Karte', async () => {
  const a = (await start()).engine;
  const b = (await start()).engine;
  a.generate(4711);
  b.generate(4711);
  assert.deepEqual(tiles(a), tiles(b));
  b.generate(4712);
  assert.notDeepEqual(tiles(a), tiles(b));
});

test('Bauen kostet Geld', async () => {
  const { engine } = await start();
  engine.generate(1);
  engine.sim.totalFunds = 10_000;
  const { EditingTool } = engine.module;
  // Auf einer Zufallskarte ist nicht jede Stelle bebaubar.
  for (let x = 10; x < 110 && engine.state().funds === 10_000; x += 7) {
    engine.sim.doTool(EditingTool.TOOL_ROAD, x, 50);
  }
  assert.ok(engine.state().funds < 10_000);
});

test('Alle mitgelieferten Städte laden und laufen ein Jahr', async () => {
  const { engine } = await start();
  const cities = readdirSync(new URL('../vendor/micropolis/content/micropolis/cities/', import.meta.url))
    .filter((file) => file.endsWith('.cty'))
    .map((file) => file.replace('.cty', ''));
  assert.equal(cities.length, 32);
  for (const city of cities) {
    assert.equal(engine.loadCity(city), true, city);
    engine.tick(YEAR);
  }
});

// Diese Läufe stürzten mit der unveränderten Engine ab
// ("memory access out of bounds"), siehe vendor/micropolis/AENDERUNGEN.md.
for (const [city, seed] of [['haight', 1], ['deadwood', 2], ['deadwood', 3], ['deadwood', 6]]) {
  test(`Kein Absturz mit Katastrophen: ${city}, Startwert ${seed}`, async () => {
    const { engine } = await start();
    engine.loadCity(city);
    engine.sim.seedRandom(seed);
    engine.sim.setEnableDisasters(true);
    engine.tick(15 * YEAR);
    assert.ok(engine.state().time > 0);
  });
}
