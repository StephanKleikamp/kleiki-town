// SPDX-License-Identifier: GPL-3.0-or-later
// Alle deutschen Texte zur Simulation. Die Nummern kommen aus der Engine.

/** Meldungen (MessageNumber in text.h). tone: info, good oder alarm. */
const ALARM = 'alarm';
const GOOD = 'good';
const MESSAGES = {
  1: ['Die Stadt braucht mehr Wohngebiete.'],
  2: ['Die Stadt braucht mehr Gewerbegebiete.'],
  3: ['Die Stadt braucht mehr Industriegebiete.'],
  4: ['Es werden mehr Straßen gebraucht.'],
  5: ['Das Schienennetz reicht nicht aus.'],
  6: ['Die Stadt braucht Strom. Baue ein Kraftwerk.'],
  7: ['Die Bürger wünschen sich ein Stadion.'],
  8: ['Die Industrie braucht einen Hafen.'],
  9: ['Das Gewerbe braucht einen Flughafen.'],
  10: ['Die Luft ist stark verschmutzt.'],
  11: ['Die Kriminalität ist sehr hoch.'],
  12: ['Ständig Staus in der Stadt.'],
  13: ['Die Bürger fordern eine Feuerwehr.'],
  14: ['Die Bürger fordern eine Polizeiwache.'],
  15: ['Stromausfälle! Sind alle Gebiete ans Netz angeschlossen?'],
  16: ['Die Bürger sind verärgert: Die Steuern sind zu hoch.'],
  17: ['Die Straßen verfallen. Es fehlt Geld für den Unterhalt.'],
  18: ['Die Feuerwehr braucht mehr Geld.'],
  19: ['Die Polizei braucht mehr Geld.'],
  20: ['Feuer!', ALARM],
  21: ['Ein Monster wurde gesichtet!', ALARM],
  22: ['Ein Tornado wurde gesichtet!', ALARM],
  23: ['Schweres Erdbeben!', ALARM],
  24: ['Ein Flugzeug ist abgestürzt!', ALARM],
  25: ['Schiffsunglück!', ALARM],
  26: ['Zugunglück!', ALARM],
  27: ['Ein Hubschrauber ist abgestürzt!', ALARM],
  28: ['Die Arbeitslosigkeit ist hoch.'],
  29: ['Die Stadtkasse ist leer!', ALARM],
  30: ['Bombenangriff!', ALARM],
  31: ['Die Stadt braucht mehr Parks.'],
  32: ['Explosion!', ALARM],
  35: ['2.000 Einwohner: Dein Dorf ist jetzt eine Kleinstadt.', GOOD],
  36: ['10.000 Einwohner: Deine Kleinstadt ist jetzt eine Stadt.', GOOD],
  37: ['50.000 Einwohner: Du regierst jetzt eine Großstadt.', GOOD],
  38: ['100.000 Einwohner: Deine Stadt ist eine Metropole.', GOOD],
  39: ['500.000 Einwohner: Deine Stadt ist eine Megastadt!', GOOD],
  40: ['Der Strom reicht nicht. Baue ein weiteres Kraftwerk.'],
  41: ['Dichter Verkehr gemeldet.'],
  42: ['Überschwemmung!', ALARM],
  43: ['Kernschmelze im Atomkraftwerk!', ALARM],
  44: ['Aufruhr in den Straßen!', ALARM],
};
// 33 und 34 (Bauen) meldet schon die Werkzeugleiste, 47 und 48 der Szenario-Dialog.

/** @returns {{text: string, tone: 'info'|'good'|'alarm'} | null} */
export function message(index) {
  const entry = MESSAGES[index];
  return entry ? { text: entry[0], tone: entry[1] ?? 'info' } : null;
}

export const SCENARIO_WON = 47;
export const SCENARIO_LOST = 48;

export const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];

/** CityClass der Engine, Reihenfolge wie dort. */
export const CITY_CLASSES = ['Dorf', 'Kleinstadt', 'Stadt', 'Großstadt', 'Metropole', 'Megastadt'];

/** CityVotingProblems der Engine, Reihenfolge wie dort. */
export const PROBLEMS = ['Kriminalität', 'Verschmutzung', 'Wohnkosten', 'Steuern', 'Verkehr', 'Arbeitslosigkeit', 'Brände'];

/** Schwierigkeit: Startgeld wie in setGameLevelFunds(). */
export const LEVELS = [
  { engine: 'LEVEL_EASY', label: 'Leicht', funds: 20000 },
  { engine: 'LEVEL_MEDIUM', label: 'Mittel', funds: 10000 },
  { engine: 'LEVEL_HARD', label: 'Schwer', funds: 5000 },
];

/** Reihenfolge wie Scenario in der Engine (dort beginnt die Zählung bei 1). Ziele wie in doScenarioScore(). */
export const SCENARIOS = [
  { engine: 'SC_DULLSVILLE', name: 'Dullsville', year: 1900, years: 30, story: 'Ein verschlafenes Nest, in dem nie etwas passiert.', goal: 'Mach daraus eine Metropole (100.000 Einwohner).' },
  { engine: 'SC_SAN_FRANCISCO', name: 'San Francisco', year: 1906, years: 5, story: 'Gleich bebt die Erde, und überall brechen Brände aus.', goal: 'Baue wieder auf und werde eine Metropole (100.000 Einwohner).' },
  { engine: 'SC_HAMBURG', name: 'Hamburg', year: 1944, years: 5, story: 'Bomben fallen, die Stadt brennt.', goal: 'Lösche die Brände, baue wieder auf und werde eine Metropole (100.000 Einwohner).' },
  { engine: 'SC_BERN', name: 'Bern', year: 1965, years: 10, story: 'Die Straßen sind hoffnungslos verstopft.', goal: 'Bringe den Verkehr unter Kontrolle.' },
  { engine: 'SC_TOKYO', name: 'Tokio', year: 1957, years: 5, story: 'Ein Monster steigt aus dem Wasser.', goal: 'Erreiche eine Bewertung von mehr als 500 Punkten.' },
  { engine: 'SC_DETROIT', name: 'Detroit', year: 1972, years: 10, story: 'Die Industrie wandert ab, das Verbrechen nimmt überhand.', goal: 'Senke die Kriminalität deutlich.' },
  { engine: 'SC_BOSTON', name: 'Boston', year: 2010, years: 5, story: 'Im Atomkraftwerk droht die Kernschmelze.', goal: 'Erreiche eine Bewertung von mehr als 500 Punkten.' },
  { engine: 'SC_RIO', name: 'Rio de Janeiro', year: 2047, years: 10, story: 'Der Meeresspiegel steigt, immer wieder gibt es Überschwemmungen.', goal: 'Erreiche eine Bewertung von mehr als 500 Punkten.' },
];

/** Mitgelieferte Städte zum Weiterbauen. */
export const CITIES = {
  haight: 'Haight',
  kyoto: 'Kyoto',
  yokohama: 'Yokohama',
  kobe: 'Kobe',
  happisle: 'Happy Isle',
  radial: 'Radial',
  deadwood: 'Deadwood',
  badnews: 'Bad News',
};

export const DISASTERS = [
  { id: 'fire', label: 'Feuer', icon: '🔥', engine: 'makeFire', spot: true, impossible: 'Hier gibt es nichts, was brennen kann.' },
  { id: 'flood', label: 'Überschwemmung', icon: '🌊', engine: 'makeFlood', spot: true, impossible: 'Hier gibt es kein Ufer, das überschwemmt werden kann.' },
  { id: 'tornado', label: 'Tornado', icon: '🌪️', engine: 'makeTornado' },
  { id: 'quake', label: 'Erdbeben', icon: '💥', engine: 'makeEarthquake' },
  { id: 'monster', label: 'Monster', icon: '👾', engine: 'makeMonster' },
  { id: 'meltdown', label: 'Kernschmelze', icon: '☢️', engine: 'makeMeltdown', needs: 'nuclearPowerPop' },
];
