// Prüft Speichern und Laden: kommt eine Stadt unverändert zurück?
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine, isCityFile, repairCityFile, SAVE_SIZE, TILE_MASK } from '../src/engine/engine.js';
import { apply } from '../src/build/builder.js';
import { linePath, toolById } from '../src/build/tools.js';
import { scenario, setFunding, setTax } from '../src/game/game.js';
import { capture, createStore, fileName, isSave, nameFromFile, restore } from '../src/game/saves.js';
import { SCENARIO_LOST, SCENARIO_WON } from '../src/game/texts.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);

async function start() {
  const messages = [];
  const engine = await createEngine({
    createModule,
    locateFile: (file) => fileURLToPath(new URL(file, dir)),
    onEvent: (name, data) => name === 'sendMessage' && messages.push(data.messageIndex),
  });
  return { engine, messages };
}

// Verkehr gehört nicht zum Dateiformat: nach dem Laden sind die Straßen erst leer.
const withoutTraffic = (word) => {
  const t = word & TILE_MASK;
  return t >= 64 && t <= 207 ? 64 + ((t - 64) & 15) : t;
};

/** Anteil der Felder mit gleichem Inhalt. */
function same(a, b) {
  let equal = 0;
  for (let i = 0; i < a.length; i++) if (withoutTraffic(a[i]) === withoutTraffic(b[i])) equal++;
  return equal / a.length;
}

/** Die Karte, so wie sie in der Datei steht (ab Byte 3120, höherwertiges Byte zuerst). */
const mapInFile = (bytes) => Uint16Array.from({ length: 12000 }, (_, i) => (bytes[3120 + i * 2] << 8) | bytes[3121 + i * 2]);

/** Ein Speicher wie localStorage. */
function memory() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

test('Speichern und Laden: Karte, Kasse, Datum, Steuer, Zuschüsse und Name bleiben', async () => {
  const { engine } = await start();
  engine.loadCity('kyoto');
  engine.tick(1000);
  setTax(engine, 11);
  setFunding(engine, 'roads', 40);
  setFunding(engine, 'police', 70);
  engine.setDisasters(false);
  const map = engine.map().slice();
  const before = engine.state();
  assert.deepEqual(mapInFile(engine.saveBytes()), map, 'die Datei enthält die Karte genau');
  const save = capture(engine, 'Meine Stadt', 1234);
  assert.ok(isSave(save));
  assert.ok(JSON.stringify(save).length < 40_000, 'passt viele Male in den Browser');

  // etwas ganz anderes laden, dann zurück
  engine.generate(5, 'LEVEL_HARD', 'Woanders');
  engine.setDisasters(true);
  assert.equal(restore(engine, JSON.parse(JSON.stringify(save))), true);
  const after = engine.state();
  assert.ok(same(engine.map(), map) > 0.99, `Karte nur zu ${same(engine.map(), map)} gleich`);
  assert.equal(save.name, 'Meine Stadt');
  assert.equal(after.funds, before.funds);
  assert.equal(after.time, before.time);
  assert.equal(after.tax, 11);
  assert.ok(Math.abs(engine.sim.roadPercent - 0.4) < 0.001);
  assert.ok(Math.abs(engine.sim.policePercent - 0.7) < 0.001);
  assert.equal(engine.sim.gameLevel.value, 0);
  assert.equal(engine.disasters, false);
  engine.tick(1000); // läuft normal weiter
  assert.ok(engine.state().time > before.time);
});

test('Schwierigkeit und selbst Gebautes bleiben erhalten', async () => {
  const { engine } = await start();
  engine.generate(7, 'LEVEL_HARD', 'Bergdorf');
  const road = toolById('road');
  let built = 0;
  for (let y = 10; y < 90 && !built; y += 5) built = apply(engine, road, linePath([20, y], [40, y])).count;
  assert.ok(built > 0);
  const map = engine.map().slice();
  const funds = engine.state().funds;
  const save = capture(engine, 'Bergdorf');
  engine.loadCity('haight');
  assert.ok(restore(engine, save));
  assert.ok(same(engine.map(), map) > 0.99);
  assert.equal(engine.state().funds, funds);
  assert.equal(engine.sim.gameLevel.value, 2);
});

test('Ein Szenario behält Aufgabe und Restzeit und wird am Ende gewertet', async () => {
  const { engine, messages } = await start();
  engine.loadScenario('SC_BERN');
  engine.tick(768 * 3);
  const running = scenario(engine);
  const save = capture(engine, 'Bern');
  assert.ok(save.scenario);
  engine.loadCity('haight');
  assert.equal(scenario(engine), null);
  assert.ok(restore(engine, save));
  assert.deepEqual(scenario(engine), running);
  messages.length = 0;
  engine.tick(768 * 8);
  assert.ok(messages.includes(SCENARIO_WON) || messages.includes(SCENARIO_LOST), 'keine Wertung');
});

test('Die gespeicherte Datei ist eine klassische .cty-Datei, alle mitgelieferten lassen sich öffnen', async () => {
  const { engine } = await start();
  engine.loadCity('haight');
  const bytes = engine.saveBytes();
  assert.equal(bytes.length, SAVE_SIZE);
  assert.ok(isCityFile(bytes));
  const cities = new URL('../vendor/micropolis/content/micropolis/cities/', import.meta.url);
  for (const file of readdirSync(cities).filter((f) => f.endsWith('.cty'))) {
    const content = new Uint8Array(readFileSync(new URL(file, cities)));
    assert.deepEqual(repairCityFile(content), content, `${file} wird verändert`);
    assert.ok(engine.loadBytes(content), file);
    engine.tick(100);
  }
});

test('Fremde Dateien werden abgelehnt, die Stadt bleibt', async () => {
  const { engine } = await start();
  engine.loadCity('kyoto');
  const map = engine.map().slice();
  for (const bytes of [new Uint8Array(0), new Uint8Array(100), new Uint8Array(SAVE_SIZE).fill(255), new Uint8Array(SAVE_SIZE + 1)]) {
    assert.equal(engine.loadBytes(bytes), false);
  }
  assert.deepEqual(engine.map(), map);
});

test('Gebäude, die über den Kartenrand ragen würden, werden entschärft', async () => {
  const { engine } = await start();
  engine.loadCity('haight');
  const bytes = engine.saveBytes();
  const put = (x, y, tile) => {
    const word = tile | 0x0400;
    bytes.set([word >> 8, word & 255], 3120 + (x * 100 + y) * 2);
  };
  const centre = (data, x, y) => data[3120 + (x * 100 + y) * 2] & 0x04;
  const impossible = [[119, 50, 784], [118, 20, 800], [116, 40, 716], [50, 0, 716], [0, 60, 244], [60, 99, 750]];
  const possible = [[117, 52, 784], [115, 80, 716], [118, 30, 244], [1, 1, 765]];
  for (const spot of [...impossible, ...possible]) put(...spot);
  const fixed = repairCityFile(bytes);
  for (const [x, y] of impossible) assert.ok(!centre(fixed, x, y), `${x},${y} bleibt`);
  for (const [x, y] of possible) assert.ok(centre(fixed, x, y), `${x},${y} verschwindet`);
  assert.ok(engine.loadBytes(bytes));
  engine.tick(768); // vorher: Absturz
});

test('Beschädigte Spielstände werden übergangen, volle Speicher gemeldet', async () => {
  const { engine } = await start();
  engine.loadCity('haight');
  const good = capture(engine, 'Haight');
  const storage = memory();
  const store = createStore(storage);
  assert.equal(store.read('1'), null);
  assert.ok(store.write('1', good));
  assert.deepEqual(store.read('1'), good);
  for (const broken of [
    'kein json',
    'null',
    JSON.stringify({ ...good, version: 2 }),
    JSON.stringify({ ...good, level: 9 }),
    JSON.stringify({ ...good, funding: [1, 1] }),
    JSON.stringify({ ...good, data: 'AAAA' }),
    JSON.stringify({ ...good, data: '%%%' }),
    JSON.stringify({ ...good, scenario: { id: 99 } }),
  ]) {
    storage.setItem('kleiki-town.save.1', broken);
    assert.equal(store.read('1'), null, broken.slice(0, 60));
  }
  store.remove('1');
  const full = createStore({ ...memory(), setItem: () => { throw new Error('voll'); } });
  assert.equal(full.write('1', good), false);
  assert.equal(createStore(null).read('1'), null);
  assert.equal(createStore(null).write('1', good), false);
});

test('Dateinamen', () => {
  assert.equal(fileName('Köln am Meer', 'cty'), 'Köln-am-Meer.cty');
  assert.equal(fileName('../..\\x?', 'png'), 'x.png');
  assert.equal(fileName('///', 'cty'), 'Stadt.cty');
  assert.equal(nameFromFile('meine_stadt.cty'), 'meine stadt');
  assert.equal(nameFromFile('.cty'), 'Eigene Stadt');
});
