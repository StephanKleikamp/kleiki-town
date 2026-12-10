// SPDX-License-Identifier: GPL-3.0-or-later
// Die Bauwerkzeuge und die Rechnerei, welche Felder sie treffen. Ohne Grafik.
import { WORLD_H, WORLD_W } from '../engine/engine.js';

/**
 * cost: Grundpreis wie in der Engine (tool.cpp), size: Kantenlänge,
 * line: lässt sich zu einer Linie ziehen, model: Vorschau bei Gebäuden.
 */
export const TOOLS = [
  { id: 'bulldoze', engine: 'TOOL_BULLDOZER', label: 'Abriss', icon: '🚜', cost: 1, size: 1, line: true },
  { id: 'road', engine: 'TOOL_ROAD', label: 'Straße', icon: '🛣️', cost: 10, size: 1, line: true, note: 'Brücke 50 $' },
  { id: 'rail', engine: 'TOOL_RAILROAD', label: 'Schiene', icon: '🛤️', cost: 20, size: 1, line: true, note: 'Tunnel 100 $' },
  { id: 'wire', engine: 'TOOL_WIRE', label: 'Strom', icon: '⚡', cost: 5, size: 1, line: true, note: 'verbindet Kraftwerk und Gebiete' },
  { id: 'res', engine: 'TOOL_RESIDENTIAL', label: 'Wohnen', icon: '🏠', cost: 100, size: 3, model: 'empty:res', note: 'braucht Strom und Straße' },
  { id: 'com', engine: 'TOOL_COMMERCIAL', label: 'Gewerbe', icon: '🏬', cost: 100, size: 3, model: 'empty:com', note: 'braucht Strom und Straße' },
  { id: 'ind', engine: 'TOOL_INDUSTRIAL', label: 'Industrie', icon: '🏭', cost: 100, size: 3, model: 'empty:ind', note: 'braucht Strom und Straße' },
  { id: 'park', engine: 'TOOL_PARK', label: 'Park', icon: '🌳', cost: 10, size: 1, line: true },
  { id: 'police', engine: 'TOOL_POLICESTATION', label: 'Polizei', icon: '🚓', cost: 500, size: 3, model: 'police' },
  { id: 'fire', engine: 'TOOL_FIRESTATION', label: 'Feuerwehr', icon: '🚒', cost: 500, size: 3, model: 'firestation' },
  { id: 'coal', engine: 'TOOL_COALPOWER', label: 'Kohlestrom', icon: '🔥', cost: 3000, size: 4, model: 'coal' },
  { id: 'nuclear', engine: 'TOOL_NUCLEARPOWER', label: 'Atomstrom', icon: '☢️', cost: 5000, size: 4, model: 'nuclear' },
  { id: 'stadium', engine: 'TOOL_STADIUM', label: 'Stadion', icon: '🏟️', cost: 5000, size: 4, model: 'stadium:0' },
  { id: 'port', engine: 'TOOL_SEAPORT', label: 'Hafen', icon: '⚓', cost: 3000, size: 4, model: 'port' },
  { id: 'airport', engine: 'TOOL_AIRPORT', label: 'Flughafen', icon: '✈️', cost: 10000, size: 6, model: 'airport' },
];

export const toolById = (id) => TOOLS.find((tool) => tool.id === id) ?? null;

const clamp = (value, max) => Math.min(max, Math.max(0, value));

/**
 * Welches Feld bekommt die Engine, wenn der Zeiger bei (px, py) steht?
 * Die Grundfläche liegt mittig unter dem Zeiger. Die Engine erwartet bei
 * Gebäuden das zweite Feld von links und oben.
 * @param {number} px  Zeigerposition in Feldern, mit Nachkommastellen
 */
export function anchorFor(size, px, py) {
  const first = (p) => (size === 1 ? Math.floor(p) : Math.round(p - size / 2));
  const shift = size === 1 ? 0 : 1;
  return [clamp(first(px), WORLD_W - size) + shift, clamp(first(py), WORLD_H - size) + shift];
}

/** Alle Felder der Grundfläche zu einem Ankerfeld. */
export function footprint(size, [x, y]) {
  const shift = size === 1 ? 0 : 1;
  const tiles = [];
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) tiles.push([x - shift + dx, y - shift + dy]);
  }
  return tiles;
}

/**
 * Felder einer gezogenen Linie: gerade oder mit einem Knick, die lange Seite
 * zuerst. Straßen laufen so nie als Treppe.
 */
export function linePath([x0, y0], [x1, y1]) {
  const path = [[x0, y0]];
  let x = x0;
  let y = y0;
  const walkX = () => {
    while (x !== x1) path.push([(x += Math.sign(x1 - x)), y]);
  };
  const walkY = () => {
    while (y !== y1) path.push([x, (y += Math.sign(y1 - y))]);
  };
  if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) {
    walkX();
    walkY();
  } else {
    walkY();
    walkX();
  }
  return path;
}
