// SPDX-License-Identifier: GPL-3.0-or-later
// „Erste Schritte“: die Aufgaben für eine neue Stadt. Ob eine erledigt ist, liest
// man an der Karte ab. Ohne Oberfläche, damit es sich in Node testen lässt.
import { TILE_MASK, WORLD_H, WORLD_W } from '../engine/engine.js';
import { describeTile, ZONEBIT } from '../map/tiles.js';
import { hasRoad } from './inspect.js';

const PWRBIT = 0x8000;
const KINDS = { 'empty:res': 'res', hospital: 'res', church: 'res', 'empty:com': 'com', 'empty:ind': 'ind', coal: 'plant', nuclear: 'plant' };

/** Welche Gebäude und Gebiete gibt es, und sind sie versorgt? */
export function zones(map) {
  const found = [];
  for (let i = 0; i < map.length; i++) {
    const word = map[i];
    if (!(word & ZONEBIT)) continue;
    const x = Math.floor(i / WORLD_H);
    const y = i % WORLD_H;
    const model = describeTile(word, x, y).parts[0]?.model;
    if (!model) continue;
    const base = model.split(':')[0];
    const kind = KINDS[base === 'empty' ? model : base] ?? base;
    found.push({ kind, x, y, power: !!(word & PWRBIT) });
  }
  return found;
}

export const STEPS = [
  {
    tools: ['coal'],
    title: 'Baue ein Kraftwerk',
    text: 'Wähle unten „Kohlestrom“ und setze es etwas abseits. Ohne Strom wächst nichts.',
    done: (all) => all.some((z) => z.kind === 'plant'),
  },
  {
    tools: ['res'],
    title: 'Baue ein Wohngebiet',
    text: 'Wähle „Wohnen“ und setze ein Gebiet in die Nähe, aber nicht direkt neben das Kraftwerk.',
    done: (all) => all.some((z) => z.kind === 'res'),
  },
  {
    tools: ['wire'],
    title: 'Verbinde es mit Strom',
    text: 'Zieh mit „Strom“ eine Leitung vom Kraftwerk zum Wohngebiet. Der Blitz verschwindet, wenn die Zeit läuft (▶).',
    done: (all) => all.some((z) => z.kind === 'res' && z.power),
  },
  {
    tools: ['road'],
    title: 'Lege eine Straße daneben',
    text: 'Zieh mit „Straße“ direkt am Wohngebiet entlang.',
    done: (all, map) => all.some((z) => z.kind === 'res' && z.power && hasRoad(map, z.x, z.y)),
  },
  {
    tools: ['com', 'ind'],
    title: 'Gib den Leuten Arbeit',
    text: 'Baue ein Gewerbegebiet und ein Industriegebiet. Industrie macht Dreck, halte sie fern von den Wohnungen.',
    done: (all) => all.some((z) => z.kind === 'com') && all.some((z) => z.kind === 'ind'),
  },
  {
    tools: ['wire', 'road'],
    title: 'Versorge auch sie',
    text: 'Beide brauchen Strom und eine Straße. Verbinde die Straßen miteinander.',
    done: (all, map) => ['com', 'ind'].every((kind) => all.some((z) => z.kind === kind && z.power && hasRoad(map, z.x, z.y))),
  },
];

/** @returns {number} Nummer der ersten offenen Aufgabe, STEPS.length wenn alles erledigt ist */
export function progress(map) {
  const all = zones(map);
  const open = STEPS.findIndex((step) => !step.done(all, map));
  return open === -1 ? STEPS.length : open;
}

/**
 * Die freieste Fläche nahe der Kartenmitte: dort beginnt die Anleitung.
 * @returns {[number, number]} Feld in der Mitte der Fläche
 */
export function findSite(map, width = 20, height = 16) {
  let best = null;
  for (let x = 2; x + width < WORLD_W - 2; x += 3) {
    for (let y = 2; y + height < WORLD_H - 2; y += 3) {
      let free = 0;
      for (let dx = 0; dx < width; dx++) {
        for (let dy = 0; dy < height; dy++) {
          const t = map[(x + dx) * WORLD_H + y + dy] & TILE_MASK;
          if (t < 2) free += 1;
          else if (t >= 21 && t <= 43) free += 0.8; // Wald räumt der Bau selbst weg
        }
      }
      const center = [x + width / 2, y + height / 2];
      const score = free - Math.hypot(center[0] - WORLD_W / 2, center[1] - WORLD_H / 2) * 0.5;
      if (!best || score > best.score) best = { score, center };
    }
  }
  return best.center;
}
