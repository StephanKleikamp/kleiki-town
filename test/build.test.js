// Prüft das Bauen gegen die echte Engine, ohne Browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine, TILE_MASK, WORLD_H, WORLD_W } from '../src/engine/engine.js';
import { describeTile } from '../src/map/tiles.js';
import { anchorFor, footprint, linePath, toolById, TOOLS } from '../src/build/tools.js';
import { apply, buildingAt, plan } from '../src/build/builder.js';
import { buildModel } from '../src/render/models.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);
const events = [];
const start = () => createEngine({
  createModule,
  locateFile: (f) => fileURLToPath(new URL(f, dir)),
  onEvent: (name) => events.push(name),
});

/** Karte ohne Wasser und Wald, damit man überall bauen kann. */
async function emptyLand(funds = 1_000_000) {
  const engine = await start();
  engine.generate(1);
  engine.sim.clearMap();
  engine.sim.totalFunds = funds;
  return engine;
}

const word = (engine, x, y) => engine.map()[x * WORLD_H + y];
const models = (engine, x, y) => describeTile(word(engine, x, y), x, y).parts.map((p) => p.model);
const row = (x, y, length) => linePath([x, y], [x + length - 1, y]);

test('Linien sind gerade oder haben genau einen Knick', () => {
  assert.deepEqual(linePath([3, 3], [3, 3]), [[3, 3]]);
  assert.deepEqual(linePath([3, 3], [6, 3]), [[3, 3], [4, 3], [5, 3], [6, 3]]);
  assert.deepEqual(linePath([6, 3], [4, 4]), [[6, 3], [5, 3], [4, 3], [4, 4]]);
  assert.deepEqual(linePath([3, 3], [4, 6]), [[3, 3], [3, 4], [3, 5], [3, 6], [4, 6]]);
});

test('Gebäude liegen mittig unter dem Zeiger und nie neben der Karte', () => {
  assert.deepEqual(anchorFor(1, 10.9, 20.1), [10, 20]);
  assert.deepEqual(anchorFor(3, 10.5, 20.5), [10, 20]); // Zeiger auf der Mitte
  for (const size of [1, 3, 4, 6]) {
    for (const [px, py] of [[0, 0], [119.9, 99.9], [60.3, 40.7]]) {
      const tiles = footprint(size, anchorFor(size, px, py));
      assert.equal(tiles.length, size * size);
      assert.ok(tiles.every(([x, y]) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H), `${size} bei ${px}/${py}`);
      const middle = (axis) => tiles.reduce((sum, t) => sum + t[axis] + 0.5, 0) / tiles.length;
      if (px > 10 && px < 100) {
        assert.ok(Math.abs(middle(0) - px) <= 0.75, `${size}: x ${middle(0)} statt ${px}`);
        assert.ok(Math.abs(middle(1) - py) <= 0.75, `${size}: y ${middle(1)} statt ${py}`);
      }
    }
  }
});

test('Jedes Werkzeug baut, kostet wie angezeigt und trifft seine Vorschau', async () => {
  const engine = await emptyLand();
  let x = 5;
  for (const tool of TOOLS) {
    if (tool.id === 'bulldoze') continue;
    if (tool.model) buildModel(tool.model);
    const tiles = [anchorFor(tool.size, x + tool.size / 2, 20 + tool.size / 2)];
    const preview = plan(engine, tool, tiles);
    assert.equal(preview.reason, null, tool.id);
    assert.equal(preview.cost, tool.cost, `${tool.id}: Preis laut Engine`);
    assert.equal(preview.marks.length, tool.size ** 2, tool.id);

    const funds = engine.sim.totalFunds;
    assert.equal(apply(engine, tool, tiles).cost, tool.cost, tool.id);
    assert.equal(engine.sim.totalFunds, funds - tool.cost, tool.id);
    for (const { x: mx, y: my } of preview.marks) assert.notEqual(word(engine, mx, my) & TILE_MASK, 0, `${tool.id}: ${mx}/${my} leer`);
    x += tool.size + 2;
  }
});

test('Die Vorschau ändert weder Karte noch Kasse und bleibt stumm', async () => {
  const engine = await emptyLand(5000);
  engine.tick(20);
  const before = engine.map().slice();
  const funds = engine.sim.totalFunds;
  events.length = 0;
  assert.equal(plan(engine, toolById('road'), row(10, 10, 8)).cost, 80);
  assert.equal(plan(engine, toolById('airport'), [[30, 30]]).reason, 'money');
  assert.equal(plan(engine, toolById('coal'), [[40, 40]]).cost, 3000);
  assert.deepEqual(engine.map(), before);
  assert.equal(engine.sim.totalFunds, funds);
  assert.deepEqual(events, []);
});

test('Straße zieht sich als Linie, auch als Brücke über Wasser', async () => {
  const engine = await emptyLand();
  const road = toolById('road');
  const RIVER = 2;
  for (let x = 13; x <= 15; x++) engine.map()[x * WORLD_H + 10] = RIVER;
  const result = apply(engine, road, row(10, 10, 9));
  assert.equal(result.count, 9);
  assert.equal(result.cost, 6 * 10 + 3 * 50);
  assert.deepEqual(models(engine, 14, 10), ['bridge:h']);
  assert.deepEqual(models(engine, 17, 10), ['road:10']);

  // Nochmal darüber ziehen kostet nichts und ist kein Fehler.
  const again = plan(engine, road, row(10, 10, 9));
  assert.equal(again.cost, 0);
  assert.equal(again.reason, 'same');
  assert.ok(again.marks.every((m) => m.state === 'same'));
});

test('Abriss: Ein Klick irgendwo auf ein Gebäude entfernt es ganz', async () => {
  const engine = await emptyLand();
  for (const [id, size] of [['res', 3], ['police', 3], ['coal', 4], ['airport', 6]]) {
    apply(engine, toolById(id), [[20, 20]]);
    // untere rechte Ecke
    const corner = [20 + size - 2, 20 + size - 2];
    assert.deepEqual(buildingAt(engine.map(), ...corner), { center: [20, 20], size }, id);
    const preview = plan(engine, toolById('bulldoze'), [corner]);
    assert.equal(preview.reason, null, id);
    assert.equal(preview.marks.length, size * size, id);
    assert.equal(apply(engine, toolById('bulldoze'), [corner]).count, 1, id);
    // Auf der ganzen Grundfläche steht nichts mehr, daneben wurde nichts beschädigt.
    for (const [x, y] of footprint(size, [20, 20])) {
      assert.equal(buildingAt(engine.map(), x, y), null, id);
      assert.notEqual(word(engine, x, y) & TILE_MASK, 0, `${id}: kein Schutt bei ${x}/${y}`);
    }
    assert.equal(engine.map().filter((w) => w & TILE_MASK).length, size * size, id);
    engine.sim.clearMap();
  }
});

test('Verständliche Gründe, wenn nichts geht', async () => {
  const engine = await emptyLand(150);
  assert.equal(plan(engine, toolById('bulldoze'), [[5, 5]]).reason, 'blocked'); // nichts da
  apply(engine, toolById('res'), [[10, 10]]); // 100 von 150
  assert.equal(plan(engine, toolById('road'), [[10, 10]]).reason, 'blocked');
  assert.equal(plan(engine, toolById('com'), [[10, 10]]).reason, 'bulldoze');
  assert.equal(plan(engine, toolById('com'), [[30, 30]]).reason, 'money');
  assert.equal(apply(engine, toolById('com'), [[30, 30]]).reason, 'money');
  assert.equal(engine.sim.totalFunds, 50);

  // Reicht das Geld nur für einen Teil der Linie, wird so weit gebaut.
  const road = apply(engine, toolById('road'), row(40, 40, 8));
  assert.equal(road.count, 5);
  assert.equal(road.reason, 'money');
  assert.equal(engine.sim.totalFunds, 0);
});

test('Neu gebaute Gebiete wachsen mit Strom und Straße', async () => {
  const engine = await emptyLand();
  apply(engine, toolById('coal'), [[20, 20]]);
  apply(engine, toolById('wire'), row(23, 20, 4));
  for (const [i, id] of ['res', 'res', 'ind', 'res', 'com', 'res'].entries()) apply(engine, toolById(id), [[28 + i * 3, 20]]);
  apply(engine, toolById('road'), row(26, 22, 20)); // direkt an den Gebieten
  engine.tick(768 * 3);
  assert.ok(engine.state().population > 0, `Einwohner: ${engine.state().population}`);
});
