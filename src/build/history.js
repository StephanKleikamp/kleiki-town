// SPDX-License-Identifier: GPL-3.0-or-later
// Rückgängig: Zu jeder Bauaktion werden die geänderten Felder und der Preis
// gemerkt, eine kurze Zeit lang. Ohne Oberfläche, damit es sich in Node testen lässt.

export const UNDO_SECONDS = 60;
const MAX = 10;

/**
 * @param {object} engine
 * @param {() => number} [clock]  Sekunden
 */
export function createHistory(engine, clock = () => performance.now() / 1000) {
  const entries = [];

  /** Die jüngste Aktion, die sich noch zurücknehmen lässt. */
  function last() {
    const entry = entries.at(-1);
    if (entry && clock() - entry.time > UNDO_SECONDS) entries.length = 0;
    return entries.at(-1) ?? null;
  }

  return {
    last,

    /**
     * `build` ausführen und merken, was sich dabei geändert hat.
     * @template {{count: number}} T
     * @param {string} label  Name des Werkzeugs
     * @param {() => T} build
     * @returns {T}
     */
    record(label, build) {
      const before = engine.map().slice();
      const funds = engine.sim.totalFunds;
      const result = build();
      if (result.count) {
        const map = engine.map();
        const tiles = [];
        for (let i = 0; i < map.length; i++) if (map[i] !== before[i]) tiles.push([i, before[i]]);
        entries.push({ label, tiles, cost: funds - engine.sim.totalFunds, time: clock() });
        if (entries.length > MAX) entries.shift();
      }
      return result;
    },

    /** Die jüngste Aktion zurücknehmen. @returns {{label: string, cost: number} | null} */
    undo() {
      const entry = last();
      if (!entry) return null;
      entries.pop();
      const map = engine.map();
      for (const [i, word] of entry.tiles) map[i] = word;
      engine.sim.totalFunds += entry.cost;
      return { label: entry.label, cost: entry.cost };
    },

    clear() {
      entries.length = 0;
    },
  };
}
