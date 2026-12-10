// SPDX-License-Identifier: GPL-3.0-or-later
// Was der KI-Berater über eine Stadt erfährt: nur Zahlen. Kein Name, keine
// Karte, kein freier Text. Browser und Server benutzen dieselbe Liste.
import { PROBLEMS } from './texts.js';

/** Name: [kleinster, größter erlaubter Wert] */
export const FIELDS = {
  year: [0, 1_000_000],
  funds: [-2e9, 2e9],
  tax: [0, 20],
  income: [0, 1e9],
  costs: [0, 1e9],
  population: [0, 1e8],
  populationChange: [-1e8, 1e8],
  score: [0, 1000],
  approval: [0, 100],
  demandHomes: [-100, 100],
  demandShops: [-100, 100],
  demandFactories: [-100, 100],
  homes: [0, 2000],
  shops: [0, 2000],
  factories: [0, 2000],
  unpowered: [0, 2000],
  powerPlants: [0, 500],
  policeStations: [0, 500],
  fireStations: [0, 500],
  roadFunding: [0, 100],
  policeFunding: [0, 100],
  fireFunding: [0, 100],
  crime: [0, 1000],
  pollution: [0, 1000],
  traffic: [0, 1000],
  needsStadium: [0, 1],
  needsAirport: [0, 1],
  needsPort: [0, 1],
};
const MAX_PROBLEMS = 4;

const within = (value, [min, max]) => Math.round(Math.min(max, Math.max(min, value)));

/**
 * Nimmt nur, was in der Liste steht.
 * @returns {object | null}  null, wenn etwas fehlt oder keine Zahl ist
 */
export function clean(input) {
  if (!input || typeof input !== 'object') return null;
  const facts = {};
  for (const [key, range] of Object.entries(FIELDS)) {
    if (!Number.isFinite(input[key])) return null;
    facts[key] = within(input[key], range);
  }
  if (!Array.isArray(input.problems) || input.problems.length > MAX_PROBLEMS) return null;
  facts.problems = [];
  for (const entry of input.problems) {
    if (!Array.isArray(entry) || !Number.isInteger(entry[0]) || !PROBLEMS[entry[0]] || !Number.isFinite(entry[1])) return null;
    facts.problems.push([entry[0], within(entry[1], [0, 100])]);
  }
  return facts;
}
