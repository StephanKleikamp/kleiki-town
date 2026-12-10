// SPDX-License-Identifier: GPL-3.0-or-later
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine } from '../src/engine/engine.js';
import { createMayor, mainland, powered, survey } from '../src/ai/mayor.js';

const wasm = new URL('../src/engine/wasm/', import.meta.url).pathname;
let engine;
before(async () => {
  engine = await createEngine({ createModule, locateFile: (file) => wasm + file });
});

/** Lässt die Bau-KI so viele Jahre arbeiten (32 Schritte je Jahr). */
function grow(seed, years) {
  engine.setDisasters(false);
  engine.generate(seed, 'LEVEL_EASY', 'Test');
  engine.sim.seedRandom(seed);
  const mayor = createMayor(engine, { seed });
  for (let i = 0; i < 32 * years; i++) {
    engine.tick(24);
    mayor.step();
  }
  const map = engine.map();
  return { mayor, map, ...survey(map) };
}

// Karte 1 hat einen Fluss quer durch das beste Bauland.
for (const seed of [1, 7, 11]) {
  test(`Karte ${seed}: In 20 Jahren wächst eine Stadt mit Strom`, () => {
    const { map, count, centers } = grow(seed, 20);
    assert.ok(engine.state().population > 8000, `nur ${engine.state().population} Einwohner`);
    for (const zone of ['res', 'com', 'ind']) assert.ok(count[zone] >= 15, `${zone}: ${count[zone]}`);
    assert.ok(count.coal >= 1 && count.police >= 1 && count.fire >= 1);
    const on = powered(map, centers);
    const dark = centers.filter((c) => !on[c.x * 100 + c.y]);
    assert.equal(dark.length, 0, `${dark.length} Gebäude ohne Strom`);
    assert.ok(engine.state().funds > 0);
  });
}

test('Die KI baut nur auf zusammenhängendem Land', () => {
  engine.generate(1, 'LEVEL_EASY', 'Test');
  const main = mainland(engine.map()).slice();
  const { centers } = grow(1, 20);
  for (const c of centers) assert.equal(main[c.x * 100 + c.y], 1, `${c.kind} bei ${c.x},${c.y} liegt abseits`);
});

test('Auch nach einem leeren Konto baut die KI weiter', () => {
  engine.generate(3, 'LEVEL_HARD', 'Test');
  engine.sim.totalFunds = 0;
  const mayor = createMayor(engine, { seed: 3 });
  for (let i = 0; i < 40; i++) {
    engine.tick(24);
    mayor.step();
  }
  assert.ok(survey(engine.map()).centers.length > 10);
});
