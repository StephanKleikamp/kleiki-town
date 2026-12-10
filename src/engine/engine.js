// SPDX-License-Identifier: GPL-3.0-or-later
// Kleiki-Town: dünne Schicht um die WebAssembly-Engine. Läuft in Browser und Node.

export const WORLD_W = 120;
export const WORLD_H = 100;
/** Die Datenschichten (Verkehr, Verschmutzung, …) sind halb so fein wie die Karte. */
export const LAYER_W = 60;
export const LAYER_H = 50;

/** Die unteren 10 Bit eines Feldes sind die Kachelnummer, der Rest sind Flags. */
export const TILE_MASK = 0x03ff;

const PLENTY = 1_000_000_000;

/**
 * Alle Rückmeldungen der Engine mit den Namen ihrer Werte. Embind verlangt,
 * dass jede Methode existiert (Reihenfolge wie in js_callback.h).
 */
export const CALLBACKS = {
  autoGoto: ['x', 'y', 'message'],
  didGenerateMap: ['seed'],
  didLoadCity: ['filename'],
  didLoadScenario: ['name', 'filename'],
  didLoseGame: [],
  didSaveCity: ['filename'],
  didTool: ['tool', 'x', 'y'],
  didWinGame: [],
  didntLoadCity: ['filename'],
  didntSaveCity: ['filename'],
  makeSound: ['channel', 'sound', 'x', 'y'],
  newGame: [],
  saveCityAs: ['filename'],
  sendMessage: ['messageIndex', 'x', 'y', 'picture', 'important'],
  showBudgetAndWait: [],
  showZoneStatus: ['category', 'density', 'landValue', 'crime', 'pollution', 'growth', 'x', 'y'],
  simulateRobots: [],
  simulateChurch: ['x', 'y', 'church'],
  startEarthquake: ['strength'],
  startGame: [],
  startScenario: ['scenario'],
  updateBudget: [],
  updateCityName: ['cityName'],
  updateDate: ['year', 'month'],
  updateDemand: ['residential', 'commercial', 'industrial'],
  updateEvaluation: [],
  updateFunds: ['funds'],
  updateGameLevel: ['level'],
  updateHistory: [],
  updateMap: [],
  updateOptions: [],
  updatePasses: ['passes'],
  updatePaused: ['paused'],
  updateSpeed: ['speed'],
  updateTaxRate: ['tax'],
};

/**
 * @param {object} options
 * @param {Function} options.createModule  Factory aus micropolisengine.js
 * @param {(file: string) => string} options.locateFile  Pfad/URL zu .wasm und .data
 * @param {(name: string, data: object) => void} [options.onEvent]
 */
export async function createEngine({ createModule, locateFile, onEvent = () => {} }) {
  const module = await createModule({
    locateFile,
    // Die Engine schreibt Debug-Zeilen auf stdout.
    print: () => {},
    printErr: (text) => console.warn(text),
  });
  const sim = new module.Micropolis();
  let muted = false; // während eines Probelaufs
  let disasters = true; // zufällige Katastrophen

  const listener = {};
  for (const [name, keys] of Object.entries(CALLBACKS)) {
    // Die ersten beiden Argumente sind Zeiger und Zusatzwert, beide ungenutzt.
    listener[name] = (_pointer, _extra, ...values) => {
      if (muted) return;
      try {
        onEvent(name, Object.fromEntries(keys.map((key, i) => [key, values[i]])));
      } catch (error) {
        // Ein Fehler in der Oberfläche darf die Simulation nicht abbrechen.
        console.error(`Fehler im Handler für ${name}:`, error);
      }
    };
  }
  // Muss vor init() passieren: Die Engine ruft den Callback ungeprüft auf.
  sim.setCallback(new module.JSCallback(listener), null);
  sim.init();

  function prepare() {
    // Ohne "Auto-Budget" rechnet die Engine mit den eingestellten Prozentsätzen.
    // Mit ihm zahlte sie weniger, wirkte aber wie voll bezahlt.
    sim.setAutoBudget(false);
    sim.setAutoBulldoze(true);
    sim.setEnableSound(true); // sonst meldet sie keine Geräusche
    sim.setEnableDisasters(disasters);
    sim.setPasses(1);
    sim.setSpeed(3);
  }

  function fullFunding() {
    sim.roadPercent = 1;
    sim.policePercent = 1;
    sim.firePercent = 1;
  }

  return {
    module,
    sim,

    /** Mitgelieferte Stadt laden, z. B. "haight". */
    loadCity(name) {
      const ok = sim.loadCity(`/cities/${name}.cty`);
      if (ok) prepare();
      return ok;
    },

    /**
     * Neue, leere Stadt auf einer Karte, die aus `seed` entsteht.
     * @param {string} [level]  LEVEL_EASY, LEVEL_MEDIUM oder LEVEL_HARD (bestimmt das Startgeld)
     */
    generate(seed, level = 'LEVEL_EASY', name = 'Neustadt') {
      sim.generateSomeCity(seed);
      sim.setCityName(name);
      sim.setGameLevelFunds(module.GameLevel[level]);
      sim.setCityTax(7);
      fullFunding();
      prepare();
    },

    /** Szenario starten, z. B. "SC_HAMBURG". */
    loadScenario(id) {
      sim.loadScenario(module.Scenario[id]);
      prepare();
    },

    /** Zufällige Katastrophen an oder aus. Gilt auch für später geladene Städte. */
    setDisasters(on) {
      disasters = on;
      sim.setEnableDisasters(on);
    },

    /** Simulation um `count` Schritte weiterdrehen. 768 Schritte sind ein Jahr. */
    tick(count = 1) {
      for (let i = 0; i < count; i++) sim.simTick();
    },

    state() {
      return {
        cityName: sim.cityName,
        year: sim.cityYear,
        month: sim.cityMonth,
        time: sim.cityTime,
        funds: sim.totalFunds,
        population: sim.cityPop,
        score: sim.cityScore,
        tax: sim.cityTax,
      };
    },

    /**
     * Probelauf: `run` darf bauen, danach sind Karte und Kasse wieder wie vorher.
     * Die Kasse ist dabei praktisch unbegrenzt, Rückmeldungen bleiben stumm.
     * @param {(spent: () => number) => T} run  `spent()` liefert die bisherigen Kosten
     * @template T
     */
    dryRun(run) {
      const before = this.map().slice();
      const funds = sim.totalFunds;
      muted = true;
      sim.totalFunds = PLENTY;
      try {
        return run(() => PLENTY - sim.totalFunds);
      } finally {
        this.map().set(before);
        sim.totalFunds = funds;
        muted = false;
      }
    },

    /** Fahrzeuge, Monster usw.: {id, type, frame, x, y}, siehe life/sprites.js. */
    sprites() {
      return sim.getActiveSprites();
    },

    /** Datenschicht 0 bis 3 (siehe life/layers.js). Wie map() nicht aufheben. */
    layer(index) {
      return new Uint8Array(module.HEAPU16.buffer, sim.getLayerAddress(index), LAYER_W * LAYER_H);
    },

    /**
     * Sicht auf die Karte im Speicher der Engine, spaltenweise: x * WORLD_H + y.
     * Nicht aufheben: Wächst der Speicher, wird eine alte Sicht ungültig.
     */
    map() {
      return new Uint16Array(module.HEAPU16.buffer, sim.getMapAddress(), sim.getMapSize() / 2);
    },
  };
}
