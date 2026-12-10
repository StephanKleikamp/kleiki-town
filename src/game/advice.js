// SPDX-License-Identifier: GPL-3.0-or-later
// Liest aus der Engine die Zahlen für den KI-Berater.
import { survey } from '../ai/mayor.js';
import { clean } from './adviceFields.js';
import { budget, report } from './game.js';
import { PROBLEMS } from './texts.js';

const PWRBIT = 0x8000;

export function facts(engine) {
  const s = engine.sim;
  const map = engine.map();
  const { count, centers } = survey(map);
  const money = budget(engine);
  const card = report(engine);
  const percent = (value, full) => (value / full) * 100;
  const [roads, police, fire] = money.areas.map((area) => area.percent);
  const unpowered = centers.filter((c) => ['res', 'com', 'ind'].includes(c.kind) && !(map[c.x * 100 + c.y] & PWRBIT)).length;
  return clean({
    year: engine.state().year,
    funds: money.funds,
    tax: money.tax,
    income: money.income,
    costs: money.costs,
    population: card.population,
    populationChange: card.populationDelta,
    score: card.score,
    approval: card.approval,
    demandHomes: percent(s.resValve, 2000),
    demandShops: percent(s.comValve, 1500),
    demandFactories: percent(s.indValve, 1500),
    homes: count.res,
    shops: count.com,
    factories: count.ind,
    unpowered,
    powerPlants: count.coal + count.nuclear,
    policeStations: count.police,
    fireStations: count.fire,
    roadFunding: roads,
    policeFunding: police,
    fireFunding: fire,
    crime: s.crimeAverage,
    pollution: s.pollutionAverage,
    traffic: s.trafficAverage,
    needsStadium: s.resCap && !count.stadium ? 1 : 0,
    needsAirport: s.comCap && !count.airport ? 1 : 0,
    needsPort: s.indCap && !count.port ? 1 : 0,
    problems: card.problems.slice(0, 4).map((p) => [PROBLEMS.indexOf(p.label), p.percent]),
  });
}
