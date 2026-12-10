// Prüft die Übersetzung der Kacheln und den Teil-Neuaufbau der 3D-Stadt, ohne Browser.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine, TILE_MASK, WORLD_H, WORLD_W } from '../src/engine/engine.js';
import { BUILDING_SIZE, describeTile, ZONEBIT } from '../src/map/tiles.js';
import { buildModel } from '../src/render/models.js';
import { CityView } from '../src/render/cityView.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);
const GROUNDS = new Set(['grass', 'forest', 'park', 'water', 'shore', 'flood', 'res', 'com', 'ind', 'civic', 'burnt']);
const start = () => createEngine({ createModule, locateFile: (f) => fileURLToPath(new URL(f, dir)) });
const cities = readdirSync(new URL('../vendor/micropolis/content/micropolis/cities/', import.meta.url))
  .filter((file) => file.endsWith('.cty'))
  .map((file) => file.replace('.cty', ''));

const at = (engine, x, y) => engine.map()[x * WORLD_H + y];
const models = (engine, x, y) => describeTile(at(engine, x, y), x, y).parts.map((p) => p.model);

/** Karte ohne Wasser und Wald, damit man überall bauen kann. */
async function emptyLand() {
  const engine = await start();
  engine.generate(1);
  engine.sim.clearMap();
  engine.sim.totalFunds = 1_000_000;
  return engine;
}

const build = (engine, tool, x, y) => engine.sim.doTool(engine.module.EditingTool[tool], x, y);

test('Jede Kachelnummer hat eine Bodenart und baubare Modelle', () => {
  const built = new Set();
  for (let t = 0; t < 1024; t++) {
    for (const word of [t, t | ZONEBIT]) {
      for (const [x, y] of [[0, 0], [7, 3], [50, 99]]) {
        const { ground, parts } = describeTile(word, x, y);
        assert.ok(GROUNDS.has(ground), `Kachel ${t}: Boden ${ground}`);
        for (const { model } of parts) {
          if (built.has(model)) continue;
          const geometry = buildModel(model);
          assert.ok(geometry.attributes.position.count > 0, model);
          assert.equal(geometry.attributes.color.count, geometry.attributes.position.count, model);
          built.add(model);
        }
      }
    }
  }
  assert.ok(built.size > 100, `nur ${built.size} Modelle`);
});

test('Straße, Schiene und Strom zeigen in die richtige Richtung', async () => {
  const engine = await emptyLand();
  for (let x = 10; x <= 14; x++) build(engine, 'TOOL_ROAD', x, 10);
  for (let y = 20; y <= 24; y++) build(engine, 'TOOL_RAILROAD', 30, y);
  for (let x = 40; x <= 44; x++) build(engine, 'TOOL_WIRE', x, 40);
  assert.deepEqual(models(engine, 12, 10), ['road:10']); // Ost + West
  assert.deepEqual(models(engine, 30, 22), ['rail:5']); // Nord + Süd
  assert.deepEqual(models(engine, 42, 40), ['wire:10']);

  // Kreuzung Straße (Ost-West) mit Stromleitung (Nord-Süd)
  for (let y = 8; y <= 12; y++) build(engine, 'TOOL_WIRE', 12, y);
  assert.deepEqual(models(engine, 12, 10), ['road:10', 'wire:5']);
});

test('Gebäude stehen genau auf ihrer Grundfläche', async () => {
  const engine = await emptyLand();
  const cases = [
    ['TOOL_RESIDENTIAL', 'empty', 'empty:res', 'res'],
    ['TOOL_COMMERCIAL', 'empty', 'empty:com', 'com'],
    ['TOOL_INDUSTRIAL', 'empty', 'empty:ind', 'ind'],
    ['TOOL_POLICESTATION', 'police', 'police', 'civic'],
    ['TOOL_FIRESTATION', 'firestation', 'firestation', 'civic'],
    ['TOOL_STADIUM', 'stadium', 'stadium:0', 'civic'],
    ['TOOL_COALPOWER', 'coal', 'coal', 'civic'],
    ['TOOL_NUCLEARPOWER', 'nuclear', 'nuclear', 'civic'],
    ['TOOL_SEAPORT', 'port', 'port', 'civic'],
    ['TOOL_AIRPORT', 'airport', 'airport', 'civic'],
  ];
  let x = 5;
  let y = 10;
  for (const [tool, name, model, ground] of cases) {
    const size = BUILDING_SIZE[name];
    build(engine, tool, x, y);
    assert.deepEqual(models(engine, x, y), [model], tool);
    for (let dx = -1; dx < size - 1; dx++) {
      for (let dy = -1; dy < size - 1; dy++) {
        assert.equal(describeTile(at(engine, x + dx, y + dy)).ground, ground, `${tool} bei ${dx}/${dy}`);
      }
    }
    // Rechts daneben ist wieder freies Land.
    assert.equal(at(engine, x + size - 1, y) & TILE_MASK, 0, `${tool}: zu breit`);
    // Das Modell sitzt in der Mitte der Grundfläche.
    const [part] = describeTile(at(engine, x, y), x, y).parts;
    assert.equal(part.offset, (size - 3) / 2, tool);
    x += size + 3;
    if (x > 100) [x, y] = [5, y + 10];
  }
});

test('Nur geänderte Felder werden neu gebaut', async () => {
  const engine = await emptyLand();
  const view = new CityView();
  assert.equal(view.update(engine.map()), WORLD_W * WORLD_H);
  assert.equal(view.update(engine.map()), 0);
  assert.equal(view.instanceCount(), 0);

  build(engine, 'TOOL_ROAD', 12, 10);
  assert.equal(view.update(engine.map()), 1);
  assert.equal(view.instanceCount(), 1);

  build(engine, 'TOOL_BULLDOZER', 12, 10);
  assert.equal(view.update(engine.map()), 1);
  assert.equal(view.instanceCount(), 0);
});

test('Nach vielen Änderungen stimmt die Ansicht mit einem Neuaufbau überein', async () => {
  const engine = await start();
  engine.loadCity('deadwood');
  engine.sim.seedRandom(2);
  const view = new CityView();
  for (let i = 0; i < 40; i++) {
    view.update(engine.map());
    engine.tick(200);
  }
  view.update(engine.map());
  const fresh = new CityView();
  fresh.update(engine.map());

  // Je Modell dieselbe Menge an Positionen, die Reihenfolge ist egal.
  const snapshot = (v) => Object.fromEntries([...v.pools]
    .filter(([, pool]) => pool.count)
    .map(([key, pool]) => [key, Array.from({ length: pool.count }, (_, n) => pool.mesh.instanceMatrix.array.slice(n * 16, n * 16 + 16).join(',')).sort()])
    .sort(([a], [b]) => a.localeCompare(b)));
  assert.deepEqual(snapshot(view), snapshot(fresh));
});

test('Alle mitgelieferten Städte lassen sich darstellen', async () => {
  const engine = await start();
  const view = new CityView();
  for (const city of cities) {
    engine.loadCity(city);
    engine.tick(300);
    view.update(engine.map());
  }
  assert.ok(view.instanceCount() > 500);
});
