// SPDX-License-Identifier: GPL-3.0-or-later
// Die Karte zum Werkzeug „Info“ über der Werkzeugleiste.
import { inspect } from '../game/inspect.js';

const REFRESH = 1; // Sekunden
const $ = (id) => document.getElementById(id);

/**
 * @param {object} options
 * @param {object} options.engine
 * @param {object} options.preview  hebt das abgefragte Gebäude hervor
 */
export function createInfo({ engine, preview }) {
  let at = null; // abgefragtes Feld
  let shown = '';
  let wait = 0;

  function render() {
    const info = at && inspect(engine, ...at);
    const key = JSON.stringify(info);
    if (info) preview.mark(info.tiles);
    if (key === shown) return;
    shown = key;
    $('info-title').textContent = info?.title ?? 'Tippe ein Gebäude oder ein Feld an';
    $('info-hint').textContent = info?.hint ?? '';
    $('info-rows').replaceChildren(
      ...(info?.rows ?? []).map(({ label, value, bad }) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        if (bad) dd.className = 'bad';
        row.append(dt, dd);
        return row;
      }),
    );
  }

  function close() {
    at = null;
    shown = '';
    preview.hide();
  }

  return {
    open() {
      close();
      $('info').hidden = false;
      render();
    },
    close() {
      if ($('info').hidden) return;
      close();
      $('info').hidden = true;
    },
    show(x, y) {
      at = [x, y];
      render();
    },
    /** Nach einem Stadtwechsel gehört das Feld nicht mehr dazu. */
    reset() {
      if ($('info').hidden) return;
      close();
      render();
    },
    /** Die Werte ändern sich mit der Stadt. */
    update(dt) {
      wait -= dt;
      if (!at || wait > 0) return;
      wait = REFRESH;
      render();
    },
  };
}
