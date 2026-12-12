// SPDX-License-Identifier: GPL-3.0-or-later
// Erfolge und Ziele. Sie zählen in selbst gegründeten Städten; das Gewinnen eines
// Szenarios zählt immer. Ohne Oberfläche, damit es sich in Node testen lässt.
import { TILE_MASK } from '../engine/engine.js';
import { zones } from './guide.js';

const STORAGE_KEY = 'kleiki-town.achievements';

/** Was die Stadt gerade vorzuweisen hat. */
export function measure(engine) {
  const map = engine.map();
  let parks = 0;
  for (const word of map) {
    const t = word & TILE_MASK;
    if ((t >= 40 && t <= 43) || (t >= 840 && t <= 843)) parks++;
  }
  const kinds = new Set(zones(map).map((z) => z.kind));
  const { population, funds, score } = engine.state();
  // Ohne Wohngebiet wohnt niemand da, auch wenn die Engine noch eine alte Zahl nennt.
  return { kinds, parks, funds, score, population: kinds.has('res') ? population : 0 };
}

const has = (...kinds) => (city) => kinds.every((kind) => city.kinds.has(kind));
const people = (id, title, amount) => ({
  id,
  title,
  text: `${new Intl.NumberFormat('de-DE').format(amount)} Einwohner`,
  value: (city) => city.population,
  target: amount,
});
const count = (id, title, text, value, target) => ({ id, title, text, value, target });
const once = (id, title, text, reached) => ({ id, title, text, value: (city) => (reached(city) ? 1 : 0), target: 1 });

/** In dieser Reihenfolge werden sie als nächstes Ziel vorgeschlagen. */
export const ACHIEVEMENTS = [
  once('plant', 'Es werde Licht', 'Baue ein Kraftwerk', has('plant')),
  people('first', 'Die Ersten sind da', 100),
  once('work', 'Arbeit für alle', 'Baue Wohn-, Gewerbe- und Industriegebiete', has('res', 'com', 'ind')),
  people('village', 'Dorffest', 500),
  once('safety', 'Sicher ist sicher', 'Baue eine Polizeiwache und eine Feuerwache', has('police', 'firestation')),
  people('town', 'Kleinstadt', 2_000),
  count('parks', 'Grüne Stadt', 'Lege 25 Parks an', (city) => city.parks, 25),
  once('stadium', 'Anpfiff', 'Baue ein Stadion', has('stadium')),
  once('port', 'Leinen los', 'Baue einen Hafen', has('port')),
  people('city', 'Stadtrechte', 10_000),
  once('airport', 'Abflug', 'Baue einen Flughafen', has('airport')),
  count('rich', 'Volle Kasse', 'Spare 50.000 $ an', (city) => city.funds, 50_000),
  once('liked', 'Beliebtes Rathaus', 'Bewertung 750 bei mindestens 5.000 Einwohnern', (city) => city.score >= 750 && city.population >= 5_000),
  people('big', 'Großstadt', 50_000),
  people('metropolis', 'Metropole', 100_000),
  { id: 'scenario', title: 'Krisenfest', text: 'Gewinne ein Szenario', value: () => 0, target: 1 },
];

/** Die erreichten Erfolge samt Zeitpunkt. */
export function createRecord(storage) {
  let reached = {};
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}');
    for (const { id } of ACHIEVEMENTS) if (Number.isFinite(saved?.[id])) reached[id] = saved[id];
  } catch {
    // Kaputter Eintrag: Dann beginnt die Liste neu.
  }

  function write() {
    try {
      if (Object.keys(reached).length) storage?.setItem(STORAGE_KEY, JSON.stringify(reached));
      else storage?.removeItem(STORAGE_KEY);
    } catch {
      // Ohne Speicher gelten sie, bis die Seite geschlossen wird.
    }
  }

  const unlock = (id, now = Date.now()) => {
    if (reached[id]) return null;
    reached[id] = now;
    write();
    return ACHIEVEMENTS.find((a) => a.id === id);
  };

  return {
    unlock,
    /** @returns {number | undefined} Zeitpunkt, falls erreicht */
    when: (id) => reached[id],
    count: () => Object.keys(reached).length,
    /** @returns {object[]} die neu erreichten */
    check: (city) => ACHIEVEMENTS.filter((a) => a.value(city) >= a.target).map((a) => unlock(a.id)).filter(Boolean),
    next: () => ACHIEVEMENTS.find((a) => !reached[a.id]) ?? null,
    clear() {
      reached = {};
      write();
    },
  };
}
