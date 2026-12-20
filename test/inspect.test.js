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

const bar = (info, label) => info.bars.find((b) => b.label === label);

test('Kraftwerk: Stromnetz-Auslastung steigt mit den Verbrauchern', async () => {
  const engine = await emptyLand();
  apply(engine, toolById('coal'), [[30, 30]]);
  apply(engine, toolById('road'), linePath([26, 34], [40, 34]));
  engine.tick(300);
  const alone = inspect(engine, 30, 30);
  assert.equal(alone.kind, 'zone');
  assert.equal(value(alone, 'Leistung'), '700 Einheiten');
  const first = bar(alone, 'Stromnetz');
  assert.ok(first, 'Balken fehlt');
  assert.ok(first.value > 0 && first.value < 0.2, `Leerlauf: ${first.value}`);
  assert.match(first.text, /von 700$/);
  // Leitung und Wohngebiete ziehen mehr Strom.
  apply(engine, toolById('wire'), linePath([33, 31], [40, 31]));
  for (let i = 0; i < 6; i++) apply(engine, toolById('res'), [[34 + i * 3, 33]]);
  engine.tick(300);
  const loaded = bar(inspect(engine, 30, 30), 'Stromnetz');
  assert.ok(loaded.value > first.value, `${loaded.value} <= ${first.value}`);
  assert.ok(loaded.value <= 1);
});

test('Polizei und Feuerwehr zeigen ihre Finanzierung, Gebiete ihre Belegung und Nachfrage', async () => {
  const engine = await emptyLand();
  apply(engine, toolById('police'), [[20, 20]]);
  apply(engine, toolById('fire'), [[30, 20]]);
  engine.tick(50);
  engine.sim.policePercent = 0.4;
  const police = inspect(engine, 20, 20);
  assert.equal(bar(police, 'Finanzierung').text, '40 %');
  assert.equal(bar(police, 'Finanzierung').bad, true);
  assert.match(police.hint, /Haushalt/);
  assert.equal(bar(inspect(engine, 30, 20), 'Finanzierung').text, '100 %');

  engine.loadCity('haight');
  engine.tick(300);
  let zones = 0;
  const seen = new Set();
  for (let x = 0; x < 120; x += 2) for (let y = 0; y < 100; y += 2) {
    const info = inspect(engine, x, y);
    for (const b of info.bars) {
      assert.ok(b.value >= 0 && b.value <= 1, `${info.title}: ${b.label} ${b.value}`);
      assert.ok(b.text, `${info.title}: ${b.label} ohne Text`);
      seen.add(`${info.kind}:${b.label}`);
    }
    if (info.title === 'Wohngebiet') {
      zones++;
      assert.ok(bar(info, 'Belegung'), 'Wohngebiet ohne Belegung');
      assert.match(value(info, 'Nachfrage Wohnen'), /^(Keine|Gering|Mittel|Hoch)$/);
    }
    if (info.kind === 'ground') assert.deepEqual(info.bars, []);
  }
  assert.ok(zones > 0);
  assert.ok(seen.has('way:Auslastung'), 'Straßen ohne Auslastung');
});
