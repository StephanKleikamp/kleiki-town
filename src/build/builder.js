// SPDX-License-Identifier: GPL-3.0-or-later
// Bauen mit der Engine: erst auf Probe (Vorschau mit echtem Preis), dann richtig.
import { TILE_MASK, WORLD_H, WORLD_W } from '../engine/engine.js';
import { BUILDING_SIZE, describeTile, ZONEBIT } from '../map/tiles.js';
import { footprint } from './tools.js';

const BULLBIT = 0x1000;

/**
 * Gehört das Feld zu einem Gebäude? Die Engine reißt ein Gebäude nur ab, wenn man
 * seine Mitte trifft. Mit dieser Suche genügt ein Klick irgendwo darauf.
 * @returns {{center: [number, number], size: number} | null}
 */
export function buildingAt(map, x, y) {
  const word = map[x * WORLD_H + y];
  // Straßen, Bäume, einzelne Häuser und Parks reißt die Engine feldweise ab.
  if ((word & TILE_MASK) < 240 || word & BULLBIT) return null;
  const zone = findZone(map, x, y);
  return zone && { center: zone.center, size: zone.size };
}

/**
 * Das Gebäude oder Gebiet, auf dessen Grundfläche das Feld liegt, samt den
 * einzelnen Häusern darin.
 * @returns {{center: [number, number], size: number, model: string} | null}
 */
export function findZone(map, x, y) {
  for (let cx = Math.max(0, x - 4); cx <= Math.min(WORLD_W - 1, x + 1); cx++) {
    for (let cy = Math.max(0, y - 4); cy <= Math.min(WORLD_H - 1, y + 1); cy++) {
      const center = map[cx * WORLD_H + cy];
      if (!(center & ZONEBIT)) continue;
      const model = describeTile(center, cx, cy).parts[0]?.model;
      const size = model && BUILDING_SIZE[model.split(':')[0]];
      if (size && x >= cx - 1 && x < cx - 1 + size && y >= cy - 1 && y < cy - 1 + size) {
        return { center: [cx, cy], size, model };
      }
    }
  }
  return null;
}

/**
 * Welches Feld muss der Abriss treffen? Beim Flughafen erkennt die Engine die
 * Mitte nicht (checkSize in tool.cpp kennt keine Größe 6), das Feld rechts
 * daneben aber schon.
 */
const demolishAt = ({ center: [x, y], size }) => (size === 6 ? [x + 1, y] : [x, y]);

/** Steht auf dem Feld schon das, was das Werkzeug bauen würde? */
function alreadyThere(map, tool, x, y) {
  const { ground, parts } = describeTile(map[x * WORLD_H + y], x, y);
  if (tool.id === 'park') return ground === 'park';
  const prefixes = { road: ['road', 'bridge'], rail: ['rail', 'causeway'], wire: ['wire', 'pylon'] }[tool.id];
  return !!prefixes && parts.some((part) => prefixes.includes(part.model.split(':')[0]));
}

/** Wendet das Werkzeug der Reihe nach auf die Felder an. */
function run(engine, tool, tiles) {
  const { sim, module } = engine;
  const value = module.EditingTool[tool.engine];
  const { TOOLRESULT_OK, TOOLRESULT_NEED_BULLDOZE, TOOLRESULT_NO_MONEY } = module.ToolResult;
  return tiles.map(([x, y]) => {
    const map = engine.map();
    const same = alreadyThere(map, tool, x, y);
    const building = tool.id === 'bulldoze' ? buildingAt(map, x, y) : null;
    const result = sim.doTool(value, ...(building ? demolishAt(building) : [x, y]));
    let state = 'blocked';
    if (result === TOOLRESULT_OK) state = 'build';
    else if (result === TOOLRESULT_NO_MONEY) state = 'money';
    else if (same) state = 'same';
    else if (result === TOOLRESULT_NEED_BULLDOZE) state = 'bulldoze';
    return { x, y, state, building };
  });
}

/** Warum wurde gar nichts gebaut? */
function failure(steps) {
  for (const reason of ['money', 'bulldoze', 'blocked']) {
    if (steps.some((step) => step.state === reason)) return reason;
  }
  return 'same';
}

/**
 * Vorschau: was würde passieren? Karte und Kasse bleiben unverändert.
 * @param {[number, number][]} tiles  Felder der Linie, bei Gebäuden nur das Ankerfeld
 * @returns {{cost: number, count: number, reason: string|null,
 *            marks: {x: number, y: number, state: string}[]}}
 */
export function plan(engine, tool, tiles) {
  const funds = engine.sim.totalFunds;
  return engine.dryRun((spent) => {
    const steps = run(engine, tool, tiles);
    const cost = spent();
    const count = steps.filter((step) => step.state === 'build').length;
    let reason = count ? null : failure(steps);
    if (cost > funds) reason = 'money';

    const marks = [];
    for (const { x, y, state, building } of steps) {
      // Beim Abriss eines Gebäudes und beim Bauen die ganze Grundfläche zeigen.
      let area = [[x, y]];
      if (building) area = footprint(building.size, building.center);
      else if (tool.size > 1) area = footprint(tool.size, [x, y]);
      for (const [mx, my] of area) {
        if (mx >= 0 && my >= 0 && mx < WORLD_W && my < WORLD_H) marks.push({ x: mx, y: my, state });
      }
    }
    return { cost, count, reason, marks };
  });
}

/**
 * Wirklich bauen. Reicht das Geld nicht für die ganze Linie, wird so weit
 * gebaut, wie es reicht.
 */
export function apply(engine, tool, tiles) {
  const funds = engine.sim.totalFunds;
  const steps = run(engine, tool, tiles);
  const count = steps.filter((step) => step.state === 'build').length;
  const short = steps.some((step) => step.state === 'money');
  return { cost: funds - engine.sim.totalFunds, count, reason: short ? 'money' : count ? null : failure(steps) };
}
