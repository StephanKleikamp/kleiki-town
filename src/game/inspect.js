// SPDX-License-Identifier: GPL-3.0-or-later
// „Was steht da?“: Art, Werte und Versorgung eines Feldes. Die Werte kommen aus
// dem Abfrage-Werkzeug der Engine. Ohne Oberfläche, damit es sich in Node testen lässt.
import { LAYER_H, TILE_MASK, WORLD_H, WORLD_W } from '../engine/engine.js';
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

// Was ein Kraftwerk ans Netz gibt (power.cpp der Engine).
const POWER = { coal: 700, nuclear: 2000 };
// Der Wertebereich der Nachfrage je Gebietsart (simulate.cpp der Engine).
const VALVE_RANGE = { res: 2000, com: 1500, ind: 1500 };
const KIND = { res: 'Wohnen', com: 'Gewerbe', ind: 'Industrie' };
const number = new Intl.NumberFormat('de-DE');
const clamp = (value) => Math.max(0, Math.min(1, value));

/** Wie viele Einheiten das Stromnetz gerade führt: jedes Feld mit Strom zählt eins. */
export function powerLoad(map) {
  let load = 0;
  for (let i = 0; i < map.length; i++) if (map[i] & PWRBIT) load++;
  return load;
}

function demand(valve, range) {
  const share = valve / range;
  return share < -0.25 ? 'Keine' : share < 0.1 ? 'Gering' : share < 0.5 ? 'Mittel' : 'Hoch';
}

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
 * @returns {{title: string, kind: 'zone'|'way'|'ground', rows: {label: string, value: string, bad?: boolean}[],
 *            bars: {label: string, value: number, text: string, bad: boolean}[], hint: string,
 *            tiles: [number, number][]} | null}
 *   kind: Gebäude, Straße/Leitung/Schiene oder bloßes Gelände; bars: Auslastung (value 0 bis 1);
 *   tiles: was hervorgehoben werden soll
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
  const bars = [];
  const add = (label, value, bad = false) => rows.push({ label, value, bad });
  const bar = (label, value, text, bad = false) => bars.push({ label, value: clamp(value), text, bad });
  const stats = engine.stats();
  const landValue = () => add('Bodenwert', LAND_VALUE[values.landValue]);
  const crime = () => add('Kriminalität', CRIME[values.crime], values.crime >= 2);
  const pollution = () => add('Verschmutzung', POLLUTION[values.pollution], values.pollution >= 2);
  let hint = '';
  let title;

  if (zone) {
    title = ZONES[zone.model] ?? ZONES[zone.model.split(':')[0]] ?? 'Gebäude';
    const power = !!(word & PWRBIT);
    const base = zone.model.split(':')[0];
    add('Strom', power ? 'Ja' : 'Nein', !power);
    if (base in POWER) {
      const capacity = stats.coal * POWER.coal + stats.nuclear * POWER.nuclear;
      add('Leistung', `${number.format(POWER[base])} Einheiten`);
      if (capacity > 0) {
        const load = powerLoad(map);
        bar('Stromnetz', load / capacity, `${number.format(load)} von ${number.format(capacity)}`, load / capacity >= 0.9);
        if (load > capacity) hint = 'Das Netz ist überlastet. Bau ein weiteres Kraftwerk, sonst fällt der Strom aus.';
        else if (load / capacity >= 0.9) hint = 'Das Netz ist fast ausgelastet. Plane ein weiteres Kraftwerk.';
      } else {
        add('Stromnetz', 'Wird gezählt', false);
      }
    } else if (base === 'police' || base === 'firestation') {
      const fund = base === 'police' ? stats.policePercent : stats.firePercent;
      const count = base === 'police' ? stats.policeStations : stats.fireStations;
      bar('Finanzierung', fund, `${Math.round(fund * 100)} %`, fund < 0.5);
      add(base === 'police' ? 'Wachen in der Stadt' : 'Feuerwachen in der Stadt', String(count));
      if (fund < 1) hint = 'Die Wache bekommt nicht ihr volles Geld. Im Haushalt lässt sich das ändern.';
    } else if (base === 'hospital') {
      const need = stats.resPop >> 8;
      if (need > 0) bar('Versorgung', stats.hospitals / need, `${stats.hospitals} von ${need} nötig`, stats.hospitals < need);
      else add('Krankenhäuser in der Stadt', String(stats.hospitals));
    } else if (base === 'church' || base === 'stadium' || base === 'port' || base === 'airport') {
      const count = { church: stats.churches, stadium: stats.stadiums, port: stats.ports, airport: stats.airports }[base];
      add('Davon in der Stadt', String(count));
    }
    if (NEEDS_ROAD.has(zone.model.startsWith('empty') ? zone.model : base)) {
      const empty = zone.model.startsWith('empty');
      const kind = empty ? zone.model.split(':')[1] : base;
      const road = hasRoad(map, ax, ay);
      // In einem leeren Gebiet wohnt noch niemand, da sagt die Dichte nichts.
      if (!empty) {
        add('Dichte', DENSITY[values.density]);
        bar('Belegung', (values.density + 1) / 4, DENSITY[values.density]);
      }
      add(`Nachfrage ${KIND[kind]}`, demand(stats.valves[kind], VALVE_RANGE[kind]), stats.valves[kind] / VALVE_RANGE[kind] < -0.25);
      add('Straße', road ? 'Ja' : 'Nein', !road);
      add('Wachstum', GROWTH[values.growth], values.growth === 0);
      if (!road) hint = 'Ohne Straße oder Schiene daneben wächst hier nichts.';
    }
    landValue();
    crime();
    pollution();
    if (!power) hint = ['Verbinde es mit einer Stromleitung oder einem Gebiet, das Strom hat.', hint].filter(Boolean).join(' ');
  } else {
    title = ground(t);
    if (t >= 64 && t <= 207) {
      add('Verkehr', t < 80 ? 'Wenig' : t < 144 ? 'Dicht' : 'Stau', t >= 144);
      // Die Datenschicht fasst 2 × 2 Felder zusammen und reicht bis etwa 200.
      const traffic = engine.layer(0)[(x >> 1) * LAYER_H + (y >> 1)];
      bar('Auslastung', traffic / 200, traffic < 60 ? 'Frei' : traffic < 130 ? 'Zähflüssig' : 'Überfüllt', traffic >= 130);
    }
    if (t >= 208 && t <= 222) add('Strom', word & PWRBIT ? 'Führt Strom' : 'Ohne Strom', !(word & PWRBIT));
    landValue();
    if (title !== 'Wasser') crime();
    pollution();
  }

  const tiles = zone ? footprint(zone.size, zone.center) : [[x, y]];
  const kind = zone ? 'zone' : (t >= 64 && t <= 238) ? 'way' : 'ground';
  return { title, kind, rows, bars, hint, tiles };
}
