// SPDX-License-Identifier: GPL-3.0-or-later
// Kleiki-Town: dünne Schicht um die WebAssembly-Engine. Läuft in Browser und Node.

export const WORLD_W = 120;
export const WORLD_H = 100;
/** Die Datenschichten (Verkehr, Verschmutzung, …) sind halb so fein wie die Karte. */
export const LAYER_W = 60;
export const LAYER_H = 50;

/** Die unteren 10 Bit eines Feldes sind die Kachelnummer, der Rest sind Flags. */
export const TILE_MASK = 0x03ff;

/** So groß ist eine klassische .cty-Datei: Verlauf (3120 Bytes) und Karte (24000). */
export const SAVE_SIZE = 27120;
/** MicropolisCore hängt eine zweite, ungenutzte Ebene an. */
const LONG_SAVE_SIZE = 51120;
const SAVE_PATH = '/kleiki.cty';
const MAP_OFFSET = 3120;
const TILE_COUNT = 1019; // höhere Kachelnummern gibt es nicht

/** Sieht das nach einer Stadt-Datei aus? Schützt die Engine vor beliebigen Dateien. */
export function isCityFile(bytes) {
  if (bytes.length !== SAVE_SIZE && bytes.length !== LONG_SAVE_SIZE) return false;
  for (let i = MAP_OFFSET; i < SAVE_SIZE; i += 2) {
    // Zwei Bytes je Feld, das höherwertige zuerst.
    if ((((bytes[i] << 8) | bytes[i + 1]) & TILE_MASK) >= TILE_COUNT) return false;
  }
  return true;
}

const ZONEBIT = 0x0400; // markiert die Mitte eines Gebäudes

/** Wie weit ein Gebäude von seiner Mitte nach Osten und Süden reicht. */
function reach(tile) {
  if (tile >= 709 && tile <= 744) return 4; // Flughafen, 6 × 6
  if (tile < 693 || (tile >= 761 && tile <= 778)) return 1; // 3 × 3
  return 2; // 4 × 4: Hafen, Kraftwerke, Stadion
}

/**
 * Die Engine setzt voraus, dass jedes Gebäude ganz auf der Karte steht, und
 * schreibt sonst in fremden Speicher. Im Spiel geht das nicht anders, in einer
 * verfälschten Datei schon: Dort verlieren solche Gebäude ihre Mitte.
 */
export function repairCityFile(bytes) {
  const fixed = bytes.slice();
  for (let x = 0; x < WORLD_W; x++) {
    for (let y = 0; y < WORLD_H; y++) {
      const at = MAP_OFFSET + (x * WORLD_H + y) * 2;
      const word = (fixed[at] << 8) | fixed[at + 1];
      if (!(word & ZONEBIT)) continue;
      const far = reach(word & TILE_MASK);
      if (x < 1 || y < 1 || x + far >= WORLD_W || y + far >= WORLD_H) fixed[at] &= ~(ZONEBIT >> 8);
    }
  }
  return fixed;
}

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
  let asked = null; // Antwort auf die letzte Abfrage

  const listener = {};
  for (const [name, keys] of Object.entries(CALLBACKS)) {
    // Die ersten beiden Argumente sind Zeiger und Zusatzwert, beide ungenutzt.
    listener[name] = (_pointer, _extra, ...values) => {
      if (muted) return;
      try {
        const data = Object.fromEntries(keys.map((key, i) => [key, values[i]]));
        if (name === 'showZoneStatus') asked = data;
        onEvent(name, data);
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

    /** Die Stadt als Inhalt einer .cty-Datei. */
    saveBytes() {
      if (!sim.saveFile(SAVE_PATH)) throw new Error('Die Engine konnte nicht speichern');
      const bytes = module.FS.readFile(SAVE_PATH).slice(0, SAVE_SIZE);
      module.FS.unlink(SAVE_PATH);
      return bytes;
    },

    /**
     * Stadt aus dem Inhalt einer .cty-Datei laden.
     * @returns {boolean} false, wenn es keine Stadt-Datei ist; dann bleibt alles, wie es war
     */
    loadBytes(bytes) {
      if (!isCityFile(bytes)) return false;
      module.FS.writeFile(SAVE_PATH, repairCityFile(bytes));
      const ok = sim.loadCity(SAVE_PATH);
      module.FS.unlink(SAVE_PATH);
      if (ok) prepare();
      return ok;
    },

    get disasters() {
      return disasters;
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

    /**
     * Abfrage-Werkzeug der Engine: die Werte eines Feldes, jeweils als Stufe 0 bis 3.
     * Kostet nichts und ändert nichts.
     * @returns {{density: number, landValue: number, crime: number, pollution: number, growth: number} | null}
     */
    query(x, y) {
      asked = null;
      sim.doTool(module.EditingTool.TOOL_QUERY, x, y);
      if (!asked) return null;
      // Die Engine zählt alle Stufen durch: 1–4 Dichte, 5–8 Bodenwert und so weiter.
      const step = (value, first) => Math.min(3, Math.max(0, value - first));
      return {
        density: step(asked.density, 1),
        landValue: step(asked.landValue, 5),
        crime: step(asked.crime, 9),
        pollution: step(asked.pollution, 13),
        growth: step(asked.growth, 17),
      };
    },

    /**
     * Zähler der Stadt für die Auslastung. Die Engine aktualisiert sie bei jeder
     * Zählung, auf einer frisch gebauten Karte stehen sie bis dahin auf 0.
     */
    stats() {
      return {
        coal: sim.coalPowerPop,
        nuclear: sim.nuclearPowerPop,
        hospitals: sim.hospitalPop,
        churches: sim.churchPop,
        stadiums: sim.stadiumPop,
        ports: sim.seaportPop,
        airports: sim.airportPop,
        policeStations: sim.policeStationPop,
        fireStations: sim.fireStationPop,
        resPop: sim.resPop,
        policePercent: sim.policePercent,
        firePercent: sim.firePercent,
        valves: { res: sim.resValve, com: sim.comValve, ind: sim.indValve },
      };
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
