// SPDX-License-Identifier: GPL-3.0-or-later
// Spielsystem über der Engine: Haushalt, Bericht, Diagramme, Szenarien,
// Katastrophen. Ohne Oberfläche, damit es sich in Node testen lässt.
import { CITY_CLASSES, DISASTERS, LEVELS, PROBLEMS, SCENARIOS } from './texts.js';

export const MAX_TAX = 20;
// Faktoren je Schwierigkeit, wie in collectTax() (simulate.cpp).
const ROAD_COST = [0.7, 0.9, 1.2];
const TAX_YIELD = [1.4, 1.2, 0.8];

export const AREAS = [
  { id: 'roads', label: 'Straßen und Schienen', percent: 'roadPercent' },
  { id: 'police', label: 'Polizei', percent: 'policePercent' },
  { id: 'fire', label: 'Feuerwehr', percent: 'firePercent' },
];

/**
 * Was das nächste Jahr voraussichtlich bringt. Die Engine rechnet erst zum
 * Jahreswechsel, deshalb hier dieselbe Formel für die Vorschau.
 */
export function budget(engine) {
  const s = engine.sim;
  const level = s.gameLevel.value;
  // Direkt nach dem Laden steht totalPop noch auf einem Platzhalter.
  const people = s.totalPop > 1 ? s.totalPop : Math.trunc(s.resPop / 8 + s.comPop + s.indPop);
  const income = Math.trunc(Math.trunc((people * s.landValueAverage) / 120) * s.cityTax * TAX_YIELD[level]);
  const need = {
    roads: Math.trunc((s.roadTotal + s.railTotal * 2) * ROAD_COST[level]),
    police: s.policeStationPop * 100,
    fire: s.fireStationPop * 100,
  };
  const areas = AREAS.map(({ id, label, percent }) => ({
    id,
    label,
    need: need[id],
    percent: Math.round(s[percent] * 100),
    cost: Math.trunc(need[id] * s[percent]),
  }));
  const costs = areas.reduce((sum, area) => sum + area.cost, 0);
  return { tax: s.cityTax, funds: s.totalFunds, income, areas, costs, balance: income - costs };
}

export function setTax(engine, tax) {
  engine.sim.setCityTax(Math.min(MAX_TAX, Math.max(0, Math.round(tax))));
}

/** Wie viel Prozent des Bedarfs ein Bereich bekommt (0 bis 100). */
export function setFunding(engine, id, percent) {
  const area = AREAS.find((a) => a.id === id);
  engine.sim[area.percent] = Math.min(100, Math.max(0, percent)) / 100;
}

/** Zeugnis der Stadt. Die Engine bewertet einmal im Jahr. */
export function report(engine) {
  const s = engine.sim;
  const problems = [];
  for (let i = 0; i < s.countProblems(); i++) {
    const number = s.getProblemNumber(i);
    const votes = s.getProblemVotes(i);
    if (number >= 0 && votes > 0) problems.push({ label: PROBLEMS[number], percent: votes });
  }
  return {
    score: s.cityScore,
    scoreDelta: s.cityScoreDelta,
    approval: s.cityYes,
    population: Math.max(0, s.cityPop),
    populationDelta: s.cityPopDelta,
    value: s.cityAssessedValue,
    cityClass: CITY_CLASSES[s.cityClass.value],
    level: LEVELS[s.gameLevel.value].label,
    problems,
  };
}

/** Verlaufsdaten der Engine, Reihenfolge wie HistoryType. */
export const SERIES = { residential: 0, commercial: 1, industrial: 2, money: 3, crime: 4, pollution: 5 };

/**
 * 120 Werte, der älteste zuerst.
 * @param {boolean} long  false: die letzten 10 Jahre, true: die letzten 120
 */
export function history(engine, series, long = false) {
  return Array.from({ length: 120 }, (_, i) => engine.sim.getHistory(SERIES[series], long ? 1 : 0, 119 - i));
}

/** Laufendes Szenario oder null im freien Spiel. */
export function scenario(engine) {
  const index = engine.sim.scenario.value;
  if (!index) return null;
  // scoreWait zählt in Spielschritten bis zur Wertung, 48 davon sind ein Jahr.
  return { ...SCENARIOS[index - 1], yearsLeft: Math.ceil(engine.sim.scoreWait / 48) };
}

export function canTrigger(engine, id) {
  const disaster = DISASTERS.find((d) => d.id === id);
  return !disaster.needs || engine.sim[disaster.needs] > 0;
}

/**
 * Katastrophe auslösen.
 * @returns {boolean} false, wenn sie hier nicht passieren kann
 */
export function trigger(engine, id) {
  if (!canTrigger(engine, id)) return false;
  const disaster = DISASTERS.find((d) => d.id === id);
  if (!disaster.spot) {
    engine.sim[disaster.engine]();
    return true;
  }
  // Feuer und Flut probieren zufällige Stellen und gehen oft leer aus.
  for (let attempt = 0; attempt < 50; attempt++) {
    const before = engine.map().slice();
    engine.sim[disaster.engine]();
    if (engine.map().some((word, i) => word !== before[i])) return true;
  }
  return false;
}
