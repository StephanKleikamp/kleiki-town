// SPDX-License-Identifier: GPL-3.0-or-later
// Die Bau-KI für den Aquarium-Modus: plant Häuserblöcke im Straßenraster, versorgt
// sie mit Strom und baut, wonach gerade gefragt wird. Ohne Grafik, alles im Browser.
import { TILE_MASK, WORLD_H, WORLD_W } from '../engine/engine.js';
import { apply } from '../build/builder.js';
import { footprint, toolById } from '../build/tools.js';

const ZONEBIT = 0x0400;
const CONDBIT = 0x4000;

// Ein Block: vier Gebiete nebeneinander, zwei übereinander, rundherum Straße.
export const BLOCK_W = 13; // Straße + 4 × 3 Felder
export const BLOCK_H = 7; // Straße + 2 × 3 Felder
// So viele Felder versorgt ein Kraftwerk (power.cpp).
const COAL_POWER = 700;
const NUCLEAR_POWER = 2000;

const at = (x, y) => x * WORLD_H + y;
const inside = (x, y) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Unbebaut: Erde, Wald oder Trümmer. */
const isLand = (t) => t === 0 || (t >= 21 && t <= 47);
/** Eine freie Leitung darf ein Gebiet überbauen, die Engine räumt sie selbst weg. */
const isClear = (t) => isLand(t) || (t >= 210 && t <= 220);

/** Was steht in der Mitte eines Gebäudes? */
export function kindOf(tile) {
  if (tile < 423) return 'res';
  if (tile < 612) return 'com';
  if (tile < 693) return 'ind';
  if (tile < 709) return 'port';
  if (tile < 745) return 'airport';
  if (tile < 761) return 'coal';
  if (tile < 770) return 'fire';
  if (tile < 779) return 'police';
  if (tile < 811) return 'stadium';
  return 'nuclear';
}
/** Mittelfeld eines noch leeren Gebiets. */
const EMPTY = new Set([244, 427, 616]);
/** Einfamilienhäuser stehen rings um die Mitte, die dabei „leer“ bleibt. */
const hasHouses = (map, x, y) =>
  footprint(3, [x, y]).some(([hx, hy]) => inside(hx, hy) && (map[at(hx, hy)] & TILE_MASK) >= 249 && (map[at(hx, hy)] & TILE_MASK) <= 260);

/** Zählt, was auf der Karte steht. */
export function survey(map) {
  const count = { res: 0, com: 0, ind: 0, port: 0, airport: 0, coal: 0, fire: 0, police: 0, stadium: 0, nuclear: 0 };
  const empty = { res: 0, com: 0, ind: 0 };
  const centers = [];
  let conductive = 0;
  for (let x = 0; x < WORLD_W; x++) {
    for (let y = 0; y < WORLD_H; y++) {
      const word = map[at(x, y)];
      if (word & CONDBIT) conductive++;
      if (!(word & ZONEBIT)) continue;
      const tile = word & TILE_MASK;
      const kind = kindOf(tile);
      count[kind]++;
      if (EMPTY.has(tile) && !(kind === 'res' && hasHouses(map, x, y))) empty[kind]++;
      centers.push({ x, y, kind });
    }
  }
  return { count, empty, centers, conductive };
}

/** Alle Felder, die über Leitungen und Gebäude an einem Kraftwerk hängen. */
export function powered(map, centers) {
  const on = new Uint8Array(WORLD_W * WORLD_H);
  const queue = centers.filter((c) => c.kind === 'coal' || c.kind === 'nuclear').map((c) => at(c.x, c.y));
  for (const start of queue) on[start] = 1;
  while (queue.length) {
    const here = queue.pop();
    const x = Math.floor(here / WORLD_H);
    const y = here % WORLD_H;
    for (const [dx, dy] of NEIGHBOURS) {
      const next = at(x + dx, y + dy);
      if (!inside(x + dx, y + dy) || on[next] || !(map[next] & CONDBIT)) continue;
      on[next] = 1;
      queue.push(next);
    }
  }
  return on;
}

/** Gerade Straße? 'ew' oder 'ns'. Nur darüber lässt sich eine Leitung legen. */
function straightRoad(tile) {
  if (tile < 64 || tile > 207) return null;
  const shape = (tile - 64) & 15;
  return shape === 2 ? 'ew' : shape === 3 ? 'ns' : null;
}

/**
 * Kürzester Weg für eine Leitung von `from` (Felder eines Gebäudes) zum Netz.
 * @returns {[number, number][] | null}  die Felder, auf die noch eine Leitung muss
 */
export function wirePath(map, from, on) {
  const cost = new Int32Array(WORLD_W * WORLD_H).fill(-1);
  const previous = new Int32Array(WORLD_W * WORLD_H).fill(-1);
  // Zwei Warteschlangen: Über vorhandene Leitungen kostet der Weg nichts.
  let now = [];
  for (const [x, y] of from) {
    if (!inside(x, y)) continue;
    cost[at(x, y)] = 0;
    now.push(at(x, y));
  }
  for (let distance = 0; now.length && distance < 60; distance++) {
    const later = [];
    while (now.length) {
      const here = now.pop();
      if (cost[here] !== distance) continue;
      if (on[here]) {
        const path = [];
        for (let i = here; i >= 0; i = previous[i]) {
          if (!(map[i] & CONDBIT)) path.push([Math.floor(i / WORLD_H), i % WORLD_H]);
        }
        return path.reverse();
      }
      const x = Math.floor(here / WORLD_H);
      const y = here % WORLD_H;
      const crossing = map[here] & CONDBIT ? null : straightRoad(map[here] & TILE_MASK);
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inside(nx, ny)) continue;
        // Über eine Straße geht es nur geradeaus und quer.
        if (crossing && (crossing === 'ew' ? dy === 0 : dx === 0)) continue;
        const next = at(nx, ny);
        const word = map[next];
        const conducts = (word & CONDBIT) !== 0;
        const road = straightRoad(word & TILE_MASK);
        if (!conducts && !isLand(word & TILE_MASK) && !(road && (road === 'ew' ? dy !== 0 : dx !== 0))) continue;
        const total = distance + (conducts ? 0 : 1);
        if (cost[next] >= 0 && cost[next] <= total) continue;
        cost[next] = total;
        previous[next] = here;
        (conducts ? now : later).push(next);
      }
    }
    now = later;
  }
  return null;
}

const slotsOf = (bx, by) => [0, 1].flatMap((row) => [0, 1, 2, 3].map((col) => [bx + 2 + col * 3, by + 2 + row * 3]));
const landSquare = (map, left, top, size, test = isClear) => {
  for (let x = left; x < left + size; x++) {
    for (let y = top; y < top + size; y++) {
      if (!inside(x, y) || !test(map[at(x, y)] & TILE_MASK)) return false;
    }
  }
  return true;
};

/**
 * Das größte zusammenhängende Stück Land. Jenseits eines Flusses kann die KI
 * nicht bauen, dorthin käme kein Strom.
 */
export function mainland(map) {
  const seen = new Uint8Array(WORLD_W * WORLD_H);
  let best = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !isClear(map[start] & TILE_MASK)) continue;
    const area = [start];
    seen[start] = 1;
    for (let n = 0; n < area.length; n++) {
      const x = Math.floor(area[n] / WORLD_H);
      const y = area[n] % WORLD_H;
      for (const [dx, dy] of NEIGHBOURS) {
        const next = at(x + dx, y + dy);
        if (!inside(x + dx, y + dy) || seen[next] || !isClear(map[next] & TILE_MASK)) continue;
        seen[next] = 1;
        area.push(next);
      }
    }
    if (area.length > best.length) best = area;
  }
  const mask = new Uint8Array(WORLD_W * WORLD_H);
  for (const i of best) mask[i] = 1;
  return mask;
}

/**
 * Raster so über die Karte legen, dass möglichst viele Blöcke auf Land liegen,
 * die miteinander verbunden sind. Die Blöcke kommen nach Abstand vom Kern sortiert.
 */
export function layout(map, main = mainland(map)) {
  const usable = ([x, y]) => inside(x, y) && main[at(x, y)] === 1 && landSquare(map, x - 1, y - 1, 3);
  let best = null;
  for (let ox = 0; ox < BLOCK_W; ox += 2) {
    for (let oy = 0; oy < BLOCK_H; oy += 2) {
      const blocks = new Map();
      for (let i = 0; ox + (i + 1) * BLOCK_W < WORLD_W; i++) {
        for (let j = 0; oy + (j + 1) * BLOCK_H < WORLD_H; j++) {
          const x = ox + i * BLOCK_W;
          const y = oy + j * BLOCK_H;
          const land = slotsOf(x, y).filter(usable).length;
          if (land >= 4) blocks.set(`${i},${j}`, { i, j, x, y, land, mx: x + BLOCK_W / 2, my: y + BLOCK_H / 2 });
        }
      }
      // Zusammenhängende Flächen suchen, die beste gewinnt.
      const seen = new Set();
      for (const [key, block] of blocks) {
        if (seen.has(key)) continue;
        const group = [block];
        seen.add(key);
        for (let n = 0; n < group.length; n++) {
          for (const [di, dj] of NEIGHBOURS) {
            const other = `${group[n].i + di},${group[n].j + dj}`;
            if (!blocks.has(other) || seen.has(other)) continue;
            seen.add(other);
            group.push(blocks.get(other));
          }
        }
        const value = group.reduce((sum, b) => sum + b.land, 0);
        if (!best || value > best.value) best = { value, group };
      }
    }
  }
  if (!best) return { core: [WORLD_W / 2, WORLD_H / 2], blocks: [] };
  // Der Kern: viel Land ringsum und nicht weit von der Kartenmitte.
  const around = (b) => best.group.filter((o) => Math.abs(o.i - b.i) <= 2 && Math.abs(o.j - b.j) <= 2).reduce((s, o) => s + o.land, 0);
  const rank = (b) => around(b) - Math.hypot(b.mx - WORLD_W / 2, b.my - WORLD_H / 2);
  const start = best.group.reduce((a, b) => (rank(b) > rank(a) ? b : a));
  const core = [start.mx, start.my];
  const far = (b) => Math.hypot(b.mx - core[0], b.my - core[1]);
  return { core, blocks: best.group.sort((a, b) => far(a) - far(b)) };
}

/**
 * @param {object} engine  siehe engine.js
 * @param {object} [options]
 * @param {number} [options.seed]  bestimmt, auf welcher Seite die Industrie liegt
 */
export function createMayor(engine, { seed = 1 } = {}) {
  const sim = engine.sim;
  const main = mainland(engine.map());
  const { core, blocks } = layout(engine.map(), main);
  const industry = ((seed * 2.399963) % (Math.PI * 2)) - Math.PI; // Richtung der Industrie
  const road = toolById('road');
  const wire = toolById('wire');
  const bulldoze = toolById('bulldoze');
  const failed = new Set(); // Stellen, an denen die Engine nicht bauen wollte
  const opened = new Set();
  let steps = 0;
  let full = false;
  let focus = core.map(Math.round); // wo zuletzt gebaut wurde

  const slots = blocks.flatMap((block) =>
    slotsOf(block.x, block.y).filter(([x, y]) => main[at(x, y)]).map(([x, y]) => {
      const distance = Math.hypot(x - core[0], (y - core[1]) * 1.3);
      let angle = Math.abs(Math.atan2(y - core[1], x - core[0]) - industry);
      if (angle > Math.PI) angle = Math.PI * 2 - angle;
      const wanted = distance < 9 ? 'com' : angle < 1.1 ? 'ind' : 'res';
      return { x, y, block, distance, wanted };
    }),
  );

  /** Die Stadt lebt vom Zuschauen: Geht das Geld aus, hilft das Land. */
  function ensure(amount) {
    if (sim.totalFunds >= amount) return null;
    const grant = Math.ceil((amount - sim.totalFunds + 3000) / 1000) * 1000;
    sim.totalFunds += grant;
    return grant;
  }

  /**
   * Leitungen ziehen. Über Straßen mit Autos nimmt die Engine keine an, deshalb
   * wird so ein Feld kurz abgerissen und neu gebaut.
   */
  function string(tiles) {
    const map = engine.map();
    const busy = tiles.filter(([x, y]) => {
      const tile = map[at(x, y)] & TILE_MASK;
      return tile >= 80 && straightRoad(tile);
    });
    if (busy.length) {
      apply(engine, bulldoze, busy);
      apply(engine, road, busy);
    }
    apply(engine, wire, tiles);
  }

  /** Straßen rund um den Block legen. Vorhandene bleiben, Zerstörtes wird ersetzt. */
  function openBlock({ x, y }) {
    const tiles = [];
    for (let dx = 0; dx <= BLOCK_W; dx++) tiles.push([x + dx, y], [x + dx, y + BLOCK_H]);
    for (let dy = 1; dy < BLOCK_H; dy++) tiles.push([x, y + dy], [x + BLOCK_W, y + dy]);
    const map = engine.map();
    const missing = tiles.filter(([tx, ty]) => inside(tx, ty) && isClear(map[at(tx, ty)] & TILE_MASK));
    if (!missing.length) return;
    ensure(missing.length * 12 + 200);
    apply(engine, road, missing);
    opened.add(`${x},${y}`);
    // Sofort die Leitungen quer über die Straßen, solange dort noch niemand fährt.
    const crossings = [];
    for (const dx of [2, 8]) crossings.push([x + dx, y], [x + dx, y + BLOCK_H]);
    for (const dy of [2, 5]) crossings.push([x, y + dy], [x + BLOCK_W, y + dy]);
    const now = engine.map();
    string(crossings.filter(([cx, cy]) => inside(cx, cy) && straightRoad(now[at(cx, cy)] & TILE_MASK)));
  }

  /** Hängt das Gebäude nicht am Netz, eine Leitung dorthin ziehen. */
  function connect(size, center) {
    const map = engine.map();
    const tiles = footprint(size, center);
    const on = powered(map, survey(map).centers);
    if (tiles.some(([x, y]) => inside(x, y) && on[at(x, y)])) return false;
    const path = wirePath(map, tiles, on);
    if (!path?.length) return false;
    ensure(path.length * 40 + 100);
    string(path);
    return true;
  }

  function place(id, center, block) {
    const tool = toolById(id);
    ensure(tool.cost + 500);
    openBlock(block);
    const result = apply(engine, tool, [center]);
    if (!result.count) {
      failed.add(`${id}:${center}`);
      return null;
    }
    connect(tool.size, center);
    focus = center;
    return { type: 'build', tool: id, at: center };
  }

  const freeSlot = (map, slot, id) => !failed.has(`${id}:${[slot.x, slot.y]}`) && landSquare(map, slot.x - 1, slot.y - 1, 3);

  /** Der beste freie Platz für ein Gebiet: nah am Kern und im passenden Viertel. */
  function zoneSlot(map, id, centers = []) {
    // Neben Fabriken will niemand wohnen.
    const factories = id === 'res' ? centers.filter((c) => c.kind === 'ind') : [];
    const smoke = (slot) => (factories.some((c) => Math.abs(c.x - slot.x) < 10 && Math.abs(c.y - slot.y) < 8) ? 18 : 0);
    const penalty = (slot) => {
      if (slot.wanted === id) return 0;
      if (id === 'com') return slot.wanted === 'res' ? 7 : 20;
      if (id === 'res') return slot.wanted === 'com' ? 9 : 24;
      return 24;
    };
    let best = null;
    let score = Infinity;
    for (const slot of slots) {
      const value = slot.distance + penalty(slot) + smoke(slot);
      if (value < score && freeSlot(map, slot, id)) {
        best = slot;
        score = value;
      }
    }
    return best;
  }

  /** Polizei und Feuerwehr: dorthin, wo die nächste Wache am weitesten weg ist. */
  function serviceSlot(map, id, centers) {
    const built = centers.filter((c) => c.kind === 'res' || c.kind === 'com' || c.kind === 'ind');
    if (!built.length) return null;
    const stations = centers.filter((c) => c.kind === id);
    const reach = Math.max(...built.map((c) => Math.hypot(c.x - core[0], c.y - core[1]))) + 4;
    let best = null;
    let score = -1;
    for (const slot of slots) {
      if (Math.hypot(slot.x - core[0], slot.y - core[1]) > reach || !freeSlot(map, slot, id)) continue;
      const nearest = Math.min(40, ...stations.map((c) => Math.hypot(c.x - slot.x, c.y - slot.y)));
      // Dort, wo auch jemand wohnt.
      const neighbours = built.filter((c) => Math.abs(c.x - slot.x) < 12 && Math.abs(c.y - slot.y) < 9).length;
      const value = nearest + Math.min(neighbours, 10);
      if (value > score) {
        best = slot;
        score = value;
      }
    }
    return best;
  }

  /** Große Bauten bekommen einen Platz in einem Block, möglichst am Rand der Stadt. */
  function bigSpot(map, id, centers) {
    const size = toolById(id).size;
    const used = centers.length;
    const skip = id === 'coal' ? 2 : Math.min(blocks.length - 1, Math.floor(used / 8));
    const order = [...blocks.slice(skip), ...blocks.slice(0, skip).reverse()];
    for (const block of order) {
      for (const offset of size === 6 ? [0, 6] : [0, 4, 8]) {
        const left = block.x + 1 + offset;
        const top = block.y + 1;
        const center = [left + 1, top + 1];
        if (!failed.has(`${id}:${center}`) && landSquare(map, left, top, size) && main[at(...center)]) return { center, block };
      }
    }
    return null;
  }

  function big(map, id, centers) {
    const spot = bigSpot(map, id, centers);
    return spot && place(id, spot.center, spot.block);
  }

  function zone(map, id, centers) {
    const slot = zoneSlot(map, id, centers);
    if (!slot) return null;
    return place(id, [slot.x, slot.y], slot.block);
  }

  /** Das Nächstliegende tun. */
  function decide() {
    let map = engine.map();
    const { count, empty, centers, conductive } = survey(map);
    const zones = count.res + count.com + count.ind;
    const plants = count.coal + count.nuclear;

    if (!plants || conductive > (count.coal * COAL_POWER + count.nuclear * NUCLEAR_POWER) * 0.8) {
      const done = big(map, 'coal', centers);
      if (done) return done;
    }

    // Ab und zu nachsehen, ob alles Strom hat (nach Bränden oder Beben nicht).
    if (steps % 6 === 0) {
      const on = powered(map, centers);
      const dark = centers.filter((c) => !on[at(c.x, c.y)]);
      const one = dark[Math.floor(steps / 6) % Math.max(1, dark.length)];
      if (one && connect(3, [one.x, one.y])) return { type: 'repair', at: [one.x, one.y] };
      map = engine.map();
    }
    // Zerstörte Straßen ersetzen.
    if (steps % 25 === 0 && opened.size) {
      const keys = [...opened];
      const [x, y] = keys[Math.floor(steps / 25) % keys.length].split(',').map(Number);
      openBlock({ x, y });
      map = engine.map();
    }

    // Ohne diese Bauten wächst die Stadt ab einer gewissen Größe nicht weiter.
    const missing = [
      [sim.resCap, 'stadium'],
      [sim.comCap, 'airport'],
      [sim.indCap, 'port'],
    ].find(([needed, id]) => needed && !count[id]);
    if (missing) {
      const done = big(map, missing[1], centers);
      if (done) return done;
    }

    for (const [id, per] of [['police', sim.crimeAverage > 40 ? 12 : 18], ['fire', 30]]) {
      if (count[id] >= Math.floor(zones / per)) continue;
      const slot = serviceSlot(map, id, centers);
      const done = slot && place(id, [slot.x, slot.y], slot.block);
      if (done) return done;
    }

    // Am Anfang eine feste Mischung, danach das, wonach die Leute fragen.
    if (zones < 18) {
      const share = { res: 0.5, ind: 0.3, com: 0.2 };
      const id = Object.keys(share).sort((a, b) => count[a] / share[a] - count[b] / share[b])[0];
      return zone(map, id, centers);
    }
    // Hin und wieder ein Park: Er macht die Nachbarschaft wertvoller.
    if (steps % 7 === 0 && count.res > 12) {
      const done = park(map, centers);
      if (done) return done;
    }
    const demand = { res: sim.resValve / 2000, ind: sim.indValve / 1500, com: sim.comValve / 1500 };
    const patience = Math.max(4, Math.round(zones * 0.1)); // so viele leere Gebiete je Art dürfen warten
    const wanted = Object.keys(demand)
      .filter((id) => demand[id] > 0.02 && empty[id] < patience)
      .sort((a, b) => demand[b] - demand[a]);
    for (const id of wanted) {
      const done = zone(map, id, centers);
      if (done) return done;
    }
    full = !slots.some((slot) => freeSlot(map, slot, 'res'));
    // Nichts zu tun: die Stadt verschönern.
    return steps % 4 === 0 ? park(map, centers) : null;
  }

  /** Ein Feld Grün neben Wohnhäusern, am liebsten auf freiem Platz im Raster. */
  function park(map, centers) {
    const homes = centers.filter((c) => c.kind === 'res');
    if (!homes.length) return null;
    for (let tries = 0; tries < 8; tries++) {
      const home = homes[(steps * 7 + tries * 13) % homes.length];
      const spot = slots.find((s) => Math.abs(s.x - home.x) <= 6 && Math.abs(s.y - home.y) <= 4 && opened.has(`${s.block.x},${s.block.y}`) && freeSlot(map, s, 'park'));
      // Nur jeden fünften Platz begrünen, der Rest bleibt für Häuser.
      if (!spot || (spot.x * 7 + spot.y * 3) % 5) continue;
      ensure(500);
      if (apply(engine, toolById('park'), footprint(3, [spot.x, spot.y])).count) {
        focus = [spot.x, spot.y];
        return { type: 'build', tool: 'park', at: focus };
      }
    }
    return null;
  }

  return {
    core: core.map(Math.round),
    /** Ein Bauschritt. @returns {{type: string, tool?: string, at: number[]} | null} */
    step() {
      steps++;
      if (!blocks.length) {
        full = true;
        return null;
      }
      ensure(1500);
      // Niedrige Steuern halten die Nachfrage oben.
      if (steps % 100 === 1) sim.setCityTax(sim.totalFunds < 4000 ? 8 : sim.totalFunds > 15_000 ? 5 : 7);
      return decide();
    },
    get focus() {
      return focus;
    },
    /** Kein Platz mehr (oder gar keiner): Zeit für eine neue Stadt. */
    get full() {
      return full;
    },
  };
}
