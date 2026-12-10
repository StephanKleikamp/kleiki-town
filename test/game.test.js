// Prüft das Spielsystem gegen die echte Engine, ohne Browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import createModule from '../src/engine/wasm/micropolisengine.js';
import { createEngine, TILE_MASK, WORLD_H } from '../src/engine/engine.js';
import { budget, canTrigger, history, report, scenario, setFunding, setTax, trigger } from '../src/game/game.js';
import { CITIES, DISASTERS, LEVELS, message, SCENARIO_LOST, SCENARIO_WON, SCENARIOS } from '../src/game/texts.js';

const dir = new URL('../src/engine/wasm/', import.meta.url);
const YEAR = 768; // Simulationsschritte

async function start() {
  const events = [];
  let onBudget = () => {};
  const engine = await createEngine({
    createModule,
    locateFile: (file) => fileURLToPath(new URL(file, dir)),
    onEvent: (name, data) => {
      if (name === 'showBudgetAndWait') onBudget();
      events.push([name, data]);
    },
  });
  const messages = () => events.filter(([name]) => name === 'sendMessage').map(([, data]) => data.messageIndex);
  return { engine, events, messages, onBudget: (fn) => (onBudget = fn) };
}

/** Haight mit 8 % Steuern, damit etwas in die Kasse kommt. */
async function haight() {
  const game = await start();
  game.engine.loadCity('haight');
  game.engine.setDisasters(false);
  game.engine.sim.seedRandom(1);
  setTax(game.engine, 8);
  return game;
}

test('Neue Stadt: Startgeld nach Schwierigkeit, alles auf Anfang', async () => {
  const { engine } = await start();
  engine.loadCity('haight');
  engine.tick(YEAR);
  for (const level of LEVELS) {
    engine.generate(5, level.engine, 'Testhausen');
    const s = engine.state();
    assert.deepEqual([s.funds, s.year, s.month, s.tax, s.population, s.cityName], [level.funds, 1900, 0, 7, 0, 'Testhausen']);
    assert.equal(report(engine).level, level.label);
    assert.equal(report(engine).cityClass, 'Dorf');
    assert.equal(budget(engine).costs, 0);
    assert.equal(scenario(engine), null);
  }
});

test('Haushalt: Die Vorschau rechnet wie die Engine', async () => {
  const { engine, onBudget } = await haight();
  let seen = null;
  onBudget(() => {
    const s = engine.sim;
    seen = { preview: budget(engine), income: s.taxFund, roads: s.roadFund, police: s.policeFund, fire: s.fireFund, funds: s.totalFunds };
  });
  engine.tick(YEAR);
  assert.ok(seen, 'kein Jahresabschluss');
  assert.ok(seen.income > 0);
  assert.ok(Math.abs(seen.preview.income - seen.income) <= 1, `${seen.preview.income} statt ${seen.income}`);
  const [roads, police, fire] = seen.preview.areas;
  assert.ok(Math.abs(roads.need - seen.roads) <= 1, `${roads.need} statt ${seen.roads}`);
  assert.deepEqual([police.need, fire.need], [seen.police, seen.fire]);
  assert.equal(engine.sim.totalFunds, seen.funds + seen.income - seen.roads - seen.police - seen.fire);
});

test('Steuersatz bleibt zwischen 0 und 20 und bestimmt die Einnahmen', async () => {
  const { engine } = await haight();
  setTax(engine, 5);
  const low = budget(engine).income;
  setTax(engine, 10);
  assert.ok(budget(engine).income >= 2 * low - 2);
  setTax(engine, 99);
  assert.equal(engine.state().tax, 20);
  setTax(engine, -3);
  assert.equal(engine.state().tax, 0);
});

test('Sparen kostet weniger und hat Folgen', async () => {
  const { engine, onBudget } = await haight();
  setFunding(engine, 'police', 25);
  const police = budget(engine).areas[1];
  assert.equal(police.percent, 25);
  assert.equal(police.cost, Math.trunc(police.need / 4));
  let before = null;
  onBudget(() => (before = { funds: engine.sim.totalFunds, tax: engine.sim.taxFund, roads: engine.sim.roadFund, police: engine.sim.policeFund, fire: engine.sim.fireFund }));
  engine.tick(YEAR);
  assert.equal(engine.sim.totalFunds, before.funds + before.tax - before.roads - Math.trunc(before.police / 4) - before.fire);
  assert.equal(engine.sim.policeEffect, 250); // voll wäre 1000
  assert.equal(engine.sim.fireEffect, 1000);
});

test('Bericht und Verlauf einer laufenden Stadt', async () => {
  const { engine } = await haight();
  engine.tick(2 * YEAR);
  const r = report(engine);
  assert.ok(r.population > 10_000);
  assert.ok(r.score > 0 && r.score <= 1000);
  assert.ok(r.approval >= 0 && r.approval <= 100);
  assert.ok(r.problems.length > 0 && r.problems.every((p) => p.label && p.percent > 0));
  for (const long of [false, true]) {
    const values = history(engine, 'residential', long);
    assert.equal(values.length, 120);
    assert.ok(values.at(-1) > 0, `neuester Wert fehlt (long=${long})`);
  }
});

test('Alle Szenarien starten und werden am Ende gewertet', async () => {
  for (const wanted of SCENARIOS) {
    const { engine, messages } = await start();
    engine.loadScenario(wanted.engine);
    assert.equal(engine.state().year, wanted.year, wanted.name);
    assert.ok(engine.map().filter((w) => w & TILE_MASK).length > 3000, `${wanted.name}: Karte leer`);
    const running = scenario(engine);
    assert.deepEqual([running.name, running.yearsLeft], [wanted.name, wanted.years]);
    engine.tick((wanted.years + 1) * YEAR);
    assert.ok(messages().some((m) => m === SCENARIO_WON || m === SCENARIO_LOST), `${wanted.name}: keine Wertung`);

    engine.loadCity('kyoto');
    assert.equal(scenario(engine), null, 'Szenario läuft in geladener Stadt weiter');
  }
});

test('Alle Beispielstädte lassen sich laden', async () => {
  const { engine } = await start();
  for (const id of Object.keys(CITIES)) assert.equal(engine.loadCity(id), true, id);
});

test('Jede Meldung der Engine hat einen deutschen Text', () => {
  const elsewhere = [33, 34]; // meldet die Werkzeugleiste
  for (let i = 1; i <= 44; i++) {
    if (!elsewhere.includes(i)) assert.ok(message(i)?.text, `Meldung ${i} fehlt`);
  }
  assert.equal(message(20).tone, 'alarm');
  assert.equal(message(36).tone, 'good');
  assert.equal(message(99), null);
});

test('Katastrophen lassen sich auslösen', async () => {
  const { engine, events, messages } = await haight();
  const count = (from, to) => engine.map().filter((w) => (w & TILE_MASK) >= from && (w & TILE_MASK) <= to).length;

  assert.equal(trigger(engine, 'fire'), true);
  assert.ok(count(56, 63) > 0, 'kein Feuer');
  assert.equal(trigger(engine, 'flood'), false); // Haight hat kein Wasser
  trigger(engine, 'quake');
  assert.ok(events.some(([name]) => name === 'startEarthquake'));
  trigger(engine, 'tornado');
  trigger(engine, 'monster');
  engine.tick(YEAR); // Tornado und Monster ziehen umher, ohne dass etwas abstürzt
  engine.loadCity('kyoto');
  assert.equal(trigger(engine, 'flood'), true);
  assert.ok(count(48, 51) > 0, 'keine Flut');
  for (const index of [20, 42, 23, 22, 21]) assert.ok(messages().includes(index), `Meldung ${index} fehlt`);
  assert.equal(DISASTERS.length, 6);
});

test('Kernschmelze braucht ein Atomkraftwerk', async () => {
  const { engine, messages } = await start();
  engine.generate(1);
  engine.sim.clearMap();
  assert.equal(canTrigger(engine, 'meltdown'), false);
  assert.equal(trigger(engine, 'flood'), false); // kein Wasser
  assert.equal(trigger(engine, 'fire'), false); // nichts Brennbares
  engine.sim.doTool(engine.module.EditingTool.TOOL_NUCLEARPOWER, 40, 40);
  engine.tick(64); // die Engine zählt Kraftwerke beim Durchlauf der Karte
  assert.equal(canTrigger(engine, 'meltdown'), true);
  trigger(engine, 'meltdown');
  assert.ok(messages().includes(43));
  assert.ok(engine.map()[40 * WORLD_H + 40] !== 0);
});

test('Zufällige Katastrophen bleiben auch in der nächsten Stadt aus', async () => {
  const { engine } = await start();
  engine.setDisasters(false);
  engine.loadCity('haight');
  assert.equal(engine.sim.enableDisasters, false);
  engine.generate(3);
  assert.equal(engine.sim.enableDisasters, false);
  engine.setDisasters(true);
  assert.equal(engine.sim.enableDisasters, true);
});
