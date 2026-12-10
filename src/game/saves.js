// SPDX-License-Identifier: GPL-3.0-or-later
// Spielstände. Die Stadt selbst steckt im .cty-Format der Engine; was dort fehlt
// (Name, Zuschüsse, Szenario-Ziel, Katastrophen-Schalter), steht daneben.
// Ohne Oberfläche, damit es sich in Node testen lässt.
import { isCityFile } from '../engine/engine.js';
import { LEVELS, SCENARIOS } from './texts.js';

export const AUTO_SLOT = 'auto';
export const SLOTS = ['1', '2', '3'];
const PREFIX = 'kleiki-town.save.';
const NAME_LENGTH = 30;
const FUNDING = ['roadPercent', 'policePercent', 'firePercent'];

function toBase64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(text);
}

const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Die laufende Stadt als Spielstand. */
export function capture(engine, name, now = Date.now()) {
  const s = engine.sim;
  const state = engine.state();
  return {
    version: 1,
    name: name.slice(0, NAME_LENGTH),
    savedAt: now,
    year: state.year,
    month: state.month,
    funds: state.funds,
    population: Math.max(0, state.population),
    level: s.gameLevel.value,
    funding: FUNDING.map((key) => s[key]),
    disasters: engine.disasters,
    scenario: s.scenario.value
      ? {
          id: s.scenario.value,
          scoreType: s.scoreType.value,
          scoreWait: s.scoreWait,
          event: s.disasterEvent.value,
          eventWait: s.disasterWait,
        }
      : null,
    data: toBase64(engine.saveBytes()),
  };
}

/** Spielstand in die Engine laden. false: unbrauchbar, die alte Stadt bleibt. */
export function restore(engine, save) {
  if (!engine.loadBytes(fromBase64(save.data))) return false;
  const { sim, module } = engine;
  const scenarioOf = (n) => module.Scenario[SCENARIOS[n - 1]?.engine ?? 'SC_NONE'];
  sim.setCityName(save.name);
  sim.gameLevel = module.GameLevel[LEVELS[save.level].engine];
  FUNDING.forEach((key, i) => (sim[key] = save.funding[i]));
  engine.setDisasters(save.disasters);
  if (save.scenario) {
    sim.scenario = scenarioOf(save.scenario.id);
    sim.scoreType = scenarioOf(save.scenario.scoreType);
    sim.scoreWait = save.scenario.scoreWait;
    sim.disasterEvent = scenarioOf(save.scenario.event);
    sim.disasterWait = save.scenario.eventWait;
  }
  return true;
}

const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

/** Ist das ein heiler Spielstand? Gespeichertes kann veraltet oder beschädigt sein. */
export function isSave(save) {
  if (!save || save.version !== 1 || typeof save.name !== 'string' || save.name.length > NAME_LENGTH) return false;
  if (!whole(save.level, 0, LEVELS.length - 1) || typeof save.disasters !== 'boolean') return false;
  if (![save.savedAt, save.year, save.funds, save.population].every(Number.isFinite) || !whole(save.month, 0, 11)) return false;
  if (!Array.isArray(save.funding) || save.funding.length !== 3 || !save.funding.every((v) => v >= 0 && v <= 1)) return false;
  const s = save.scenario;
  const ids = (v) => whole(v, 0, SCENARIOS.length);
  if (s !== null && !(s && ids(s.id) && ids(s.scoreType) && ids(s.event) && whole(s.scoreWait, 0, 5000) && whole(s.eventWait, 0, 5000))) return false;
  try {
    return typeof save.data === 'string' && isCityFile(fromBase64(save.data));
  } catch {
    return false; // kein gültiges Base64
  }
}

/**
 * Ablage der Spielstände.
 * @param {Storage | null} storage  localStorage; null, wenn der Browser es verbietet
 */
export function createStore(storage) {
  return {
    read(slot) {
      try {
        const save = JSON.parse(storage.getItem(PREFIX + slot));
        return isSave(save) ? save : null;
      } catch {
        return null;
      }
    },
    /** @returns {boolean} false, wenn der Browser nichts speichern lässt */
    write(slot, save) {
      try {
        storage.setItem(PREFIX + slot, JSON.stringify(save));
        return true;
      } catch {
        return false;
      }
    },
    remove(slot) {
      try {
        storage.removeItem(PREFIX + slot);
      } catch {
        // dann war dort auch nichts zu löschen
      }
    },
  };
}

/** Dateiname ohne Zeichen, die Betriebssysteme nicht mögen. */
export function fileName(name, ending) {
  const safe = name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-');
  return `${safe || 'Stadt'}.${ending}`;
}

/** Stadtname aus dem Namen einer geöffneten Datei. */
export function nameFromFile(file) {
  const name = file.replace(/\.[^.]*$/, '').replace(/[_]+/g, ' ').trim().slice(0, NAME_LENGTH);
  return name || 'Eigene Stadt';
}
