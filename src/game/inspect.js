// SPDX-License-Identifier: GPL-3.0-or-later
// „Was steht da?“: Art, Werte und Versorgung eines Feldes. Die Werte kommen aus
// dem Abfrage-Werkzeug der Engine. Ohne Oberfläche, damit es sich in Node testen lässt.
import { TILE_MASK, WORLD_H, WORLD_W } from '../engine/engine.js';
import { findZone } from '../build/builder.js';
import { footprint } from '../build/tools.js';

const PWRBIT = 0x8000;

const DENSITY = ['Niedrig', 'Mittel', 'Hoch', 'Sehr hoch'];
const LAND_VALUE = ['Sehr niedrig', 'Niedrig', 'Mittel', 'Hoch'];
const CRIME = ['Sicher', 'Gering', 'Spürbar', 'Gefährlich'];
const POLLUTION = ['Keine', 'Mäßig', 'Stark', 'Sehr stark'];
const GROWTH = ['Schrumpft', 'Stabil', 'Wächst langsam', 'Wächst schnell'];

const ZONES = {
  'empty:res': 'Wohngebiet (noch leer)', 'empty:com': 'Gewerbegebiet (noch leer)', 'empty:ind': 'Industriegebiet (noch leer)',
  res: 'Wohngebiet', com: 'Gewerbegebiet', ind: 'Industriegebiet', hospital: 'Krankenhaus', church: 'Kirche',
  police: 'Polizeiwache', firestation: 'Feuerwache', stadium: 'Stadion', port: 'Hafen',
  coal: 'Kohlekraftwerk', nuclear: 'Atomkraftwerk', airport: 'Flughafen',
};
const NEEDS_ROAD = new Set(['res', 'com', 'ind', 'empty:res', 'empty:com', 'empty:ind']);
// Die zwölf Felder rund um ein Gebiet, an denen die Engine eine Straße sucht.
const PERIMETER = [[-1, -2], [0, -2], [1, -2], [2, -1], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-2, -1]];

/** Kann man hier losfahren? Straße oder Schiene, keine reine Stromleitung. */
const isWay = (t) => (t >= 64 && t <= 207) || (t >= 221 && t <= 238);

export function hasRoad(map, cx, cy) {
  return PERIMETER.some(([dx, dy]) => {
    const x = cx + dx;
    const y = cy + dy;
    return x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && isWay(map[x * WORLD_H + y] & TILE_MASK);
  });
}

function ground(t) {
  if (t < 2) return 'Freies Land';
  if (t <= 20) return 'Wasser';
  if (t <= 39) return 'Wald';
  if (t <= 43 || (t >= 840 && t <= 843)) return 'Park';
  if (t <= 47) return 'Schutt';
  if (t <= 51) return 'Überschwemmung';
  if (t <= 55) return 'Verstrahlter Boden';
  if (t <= 63 || (t >= 860 && t <= 883)) return 'Feuer';
  if (t <= 207) return 'Straße';
  if (t <= 222) return 'Stromleitung';
  if (t <= 238) return 'Schiene';
  if (t >= 249 && t <= 260) return 'Einzelhaus';
  return 'Gelände';
}

/**
 * @returns {{title: string, rows: {label: string, value: string, bad?: boolean}[], hint: string,
 *            tiles: [number, number][]} | null}  tiles: was hervorgehoben werden soll
 */
export function inspect(engine, x, y) {
  if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return null;
  const map = engine.map();
  const zone = findZone(map, x, y);
  const [ax, ay] = zone?.center ?? [x, y];
  const word = map[ax * WORLD_H + ay];
  const t = word & TILE_MASK;
  const values = engine.query(ax, ay);
  if (!values) return null;

  const rows = [];
  const add = (label, value, bad = false) => rows.push({ label, value, bad });
  const landValue = () => add('Bodenwert', LAND_VALUE[values.landValue]);
  const crime = () => add('Kriminalität', CRIME[values.crime], values.crime >= 2);
  const pollution = () => add('Verschmutzung', POLLUTION[values.pollution], values.pollution >= 2);
  let hint = '';
  let title;

  if (zone) {
    title = ZONES[zone.model] ?? ZONES[zone.model.split(':')[0]] ?? 'Gebäude';
    const power = !!(word & PWRBIT);
    add('Strom', power ? 'Ja' : 'Nein', !power);
    if (NEEDS_ROAD.has(zone.model.startsWith('empty') ? zone.model : zone.model.split(':')[0])) {
      const road = hasRoad(map, ax, ay);
      add('Straße', road ? 'Ja' : 'Nein', !road);
      // In einem leeren Gebiet wohnt noch niemand, da sagt die Dichte nichts.
      if (!zone.model.startsWith('empty')) add('Dichte', DENSITY[values.density]);
      add('Wachstum', GROWTH[values.growth], values.growth === 0);
      if (!road) hint = 'Ohne Straße oder Schiene daneben wächst hier nichts.';
    }
    landValue();
    crime();
    pollution();
    if (!power) hint = 'Verbinde es mit einer Stromleitung oder einem Gebiet, das Strom hat.';
  } else {
    title = ground(t);
    if (t >= 64 && t <= 207) add('Verkehr', t < 80 ? 'Wenig' : t < 144 ? 'Dicht' : 'Stau', t >= 144);
    if (t >= 208 && t <= 222) add('Strom', word & PWRBIT ? 'Führt Strom' : 'Ohne Strom', !(word & PWRBIT));
    landValue();
    if (title !== 'Wasser') crime();
    pollution();
  }

  const tiles = zone ? footprint(zone.size, zone.center) : [[x, y]];
  return { title, rows, hint, tiles };
}
