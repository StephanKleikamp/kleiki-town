// Prüft Fahrzeuge, Verkehr, Rauch, Einblendungen und Tageslauf ohne Browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine, LAYER_H, LAYER_W, TILE_MASK, WORLD_H, WORLD_W } from '../src/engine/engine.js';
import { CYCLE, nightness } from '../src/life/daylight.js';
import { LAYERS, paintLayer } from '../src/life/layers.js';
import { SPRITES, spriteTile } from '../src/life/sprites.js';
import { Traffic } from '../src/life/traffic.js';
import { roadTile } from '../src/map/tiles.js';
import { findEmitters } from '../src/render/effects.js';
import { buildModel } from '../src/render/models.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);

async function start() {
  const sounds = [];
  const engine = await createEngine({
    createModule,
    locateFile: (file) => fileURLToPath(new URL(file, dir)),
    onEvent: (name, data) => name === 'makeSound' && sounds.push(data.sound),
  });
  return { engine, sounds };
}

/** Wiederholbarer Zufall. */
function random(seed = 7) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

const word = (engine, x, y) => engine.map()[Math.floor(x) * WORLD_H + Math.floor(y)];

test('Züge fahren dort, wo die Schienen liegen', async () => {
  const { engine } = await start();
  engine.loadCity('kyoto');
  let seen = 0;
  for (let i = 0; i < 600; i++) {
    engine.tick(1);
    for (const sprite of engine.sprites()) {
      if (SPRITES[sprite.type].name !== 'train') continue;
      const [x, y] = spriteTile(sprite);
      const tile = word(engine, x, y) & TILE_MASK;
      assert.ok(tile >= 221 && tile <= 238, `Zug auf Kachel ${tile} bei ${x}, ${y}`);
      seen++;
    }
  }
  assert.ok(seen > 100, `Zug nur ${seen}-mal gesehen`);
});

test('Tornado und Monster erscheinen als Figuren mit eigener Kennung, das Monster brüllt', async () => {
  const { engine, sounds } = await start();
  engine.loadCity('kyoto');
  engine.sim.seedRandom(3); // fester Zufall: nicht in jedem Verlauf kommt das Monster zum Brüllen
  engine.sim.makeTornado();
  engine.sim.makeMonster();
  engine.tick(20);
  const sprites = engine.sprites();
  const names = sprites.map((s) => SPRITES[s.type].name);
  assert.ok(names.includes('tornado') && names.includes('monster'), names.join());
  assert.equal(new Set(sprites.map((s) => s.id)).size, sprites.length);
  engine.tick(400);
  assert.ok(sounds.includes('Monster'), sounds.join());
});

test('Der Probelauf beim Bauen macht kein Geräusch', async () => {
  const { engine, sounds } = await start();
  engine.loadCity('kyoto');
  sounds.length = 0;
  engine.dryRun(() => engine.sim.makeSound('city', 'Siren', 1, 1));
  assert.deepEqual(sounds, []);
  engine.sim.makeSound('city', 'Siren', 1, 1);
  assert.deepEqual(sounds, ['Siren']);
});

test('Autos fahren nur auf Straßen, bei Pause stehen sie, ohne Straßen verschwinden sie', async () => {
  const { engine } = await start();
  engine.loadCity('kyoto');
  engine.tick(300);
  const traffic = new Traffic(random());
  traffic.scan(engine.map());
  for (let i = 0; i < 30; i++) traffic.step(engine.map(), 0.1);
  assert.ok(traffic.cars.length > 50, `${traffic.cars.length} Autos`);

  const before = traffic.cars.map((car) => traffic.place(car));
  for (let i = 0; i < 300; i++) {
    traffic.step(engine.map(), 0.1);
    for (const car of traffic.cars) assert.ok(roadTile(engine.map()[car.from]) && roadTile(engine.map()[car.to]));
  }
  assert.notDeepEqual(traffic.cars.map((car) => traffic.place(car)), before);

  const paused = JSON.stringify(traffic.cars);
  traffic.step(engine.map(), 0);
  assert.equal(JSON.stringify(traffic.cars), paused);

  const map = engine.map();
  for (let i = 0; i < map.length; i++) if (roadTile(map[i])) map[i] = 0;
  traffic.step(map, 0.1);
  traffic.scan(map);
  traffic.step(map, 0.1);
  assert.equal(traffic.cars.length, 0);
});

test('Autos halten sich rechts', () => {
  const traffic = new Traffic();
  const from = 10 * WORLD_H + 20;
  const east = traffic.place({ from, to: from + WORLD_H, t: 0.5 });
  const west = traffic.place({ from, to: from - WORLD_H, t: 0.5 });
  assert.ok(east.y > 20.5, 'Richtung Osten ist rechts im Süden');
  assert.ok(west.y < 20.5, 'Richtung Westen ist rechts im Norden');
});

test('Datenschichten: in einer Stadt gefüllt, auf einer neuen Karte ohne Verkehr', async () => {
  const { engine } = await start();
  engine.loadCity('kyoto');
  engine.tick(800);
  for (const layer of LAYERS) {
    const values = engine.layer(layer.index);
    assert.equal(values.length, LAYER_W * LAYER_H);
    assert.ok(values.filter((v) => v > 0).length > 100, `${layer.label} ist leer`);
  }
  engine.generate(1);
  engine.tick(100);
  assert.ok(engine.layer(0).every((v) => v === 0), 'Verkehr ohne Straßen');
});

test('Einblendung: Norden steht oben, mehr leuchtet heller', () => {
  const layer = LAYERS[0];
  const values = new Uint8Array(LAYER_W * LAYER_H);
  values[3 * LAYER_H] = 255; // x = 3, ganz im Norden
  const pixels = new Uint8Array(LAYER_W * LAYER_H * 4);
  paintLayer(layer, values, pixels);
  const north = ((LAYER_H - 1) * LAYER_W + 3) * 4; // letzte Bildzeile = Norden
  const south = 3 * 4;
  assert.deepEqual([...pixels.slice(north, north + 3)], layer.high);
  assert.deepEqual([...pixels.slice(south, south + 3)], layer.low);
  assert.ok(pixels[north + 3] > pixels[south + 3]);
});

test('Es raucht bei Feuer und bei Fabriken mit Strom', async () => {
  const { engine } = await start();
  engine.generate(1);
  engine.sim.clearMap();
  assert.deepEqual(findEmitters(engine.map()), []);
  const map = engine.map();
  map[10 * WORLD_H + 10] = 57; // Feuer
  map[40 * WORLD_H + 40] = 634 | 0x0400; // Fabrik ohne Strom
  map[60 * WORLD_H + 60] = 634 | 0x0400 | 0x8000; // Fabrik mit Strom
  const emitters = findEmitters(map);
  assert.deepEqual(emitters.map((e) => e.kind), ['fire', 'chimney']);
  assert.ok(Math.abs(emitters[1].x - (60.5 - WORLD_W / 2)) < 1.5);
});

test('Tag und Nacht wechseln weich, von Hand lässt es sich festhalten', () => {
  assert.equal(nightness(0), 0);
  assert.equal(nightness(180), 1);
  assert.equal(nightness(CYCLE), 0);
  for (let t = 0; t < CYCLE; t++) assert.ok(Math.abs(nightness(t + 1) - nightness(t)) < 0.08, `Sprung bei ${t}`);
  assert.equal(nightness(180, 'day'), 0);
  assert.equal(nightness(0, 'night'), 1);
});

test('Hochhäuser haben Fenster, die nachts leuchten können', () => {
  const lamps = (model) => buildModel(model).attributes.lamp.array.filter((v) => v > 0).length;
  assert.ok(lamps('res:2:3') > 0);
  assert.ok(lamps('house:1') > 0);
  assert.equal(lamps('trees:1'), 0);
});
