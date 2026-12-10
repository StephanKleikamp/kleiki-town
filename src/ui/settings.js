// SPDX-License-Identifier: GPL-3.0-or-later
// Das Fenster "Einstellungen": Gebäude, Grafik-Effekte und Musik.
// Gespeichert wird nur, was vom Standard abweicht (Datenschutz, Abschnitt 39).
const HOUSES_KEY = 'kleiki-town.houses';
const OPTIONS_KEY = 'kleiki-town.options';
/** Alles hier ist ausgeschaltet, bis man es selbst einschaltet. */
const OPTIONS = ['shadows', 'miniature', 'glow', 'music'];
const $ = (id) => document.getElementById(id);

/** @returns {'new' | 'classic'} */
export function readHouses(storage) {
  try {
    return storage?.getItem(HOUSES_KEY) === 'classic' ? 'classic' : 'new';
  } catch {
    return 'new';
  }
}

/** @returns {{shadows: boolean, miniature: boolean, glow: boolean, music: boolean}} */
export function readOptions(storage) {
  let chosen = [];
  try {
    const stored = JSON.parse(storage?.getItem(OPTIONS_KEY) ?? '[]');
    if (Array.isArray(stored)) chosen = stored;
  } catch {
    // Unlesbar: alles aus.
  }
  return Object.fromEntries(OPTIONS.map((id) => [id, chosen.includes(id)]));
}

/** Speichert den Wert oder löscht den Eintrag, wenn er dem Standard entspricht. */
function write(storage, key, value) {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // Dann gilt die Wahl nur, bis die Seite geschlossen wird.
  }
}

/**
 * @param {object} options
 * @param {Storage|null} options.storage
 * @param {(houses: 'new' | 'classic') => Promise<boolean>} options.onHouses  false, wenn es nicht geklappt hat
 * @param {(options: object) => Promise<boolean>} options.onOptions  ebenso
 */
export function createSettings({ storage, onHouses, onOptions }) {
  const buttons = [...document.querySelectorAll('[data-houses]')];
  let houses = readHouses(storage);
  const options = readOptions(storage);

  function show() {
    for (const button of buttons) {
      const on = button.dataset.houses === houses;
      button.classList.toggle('on', on);
      button.ariaPressed = String(on);
    }
  }

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      houses = button.dataset.houses;
      write(storage, HOUSES_KEY, houses === 'classic' ? houses : null);
      show();
      $('houses-problem').hidden = true;
      $('houses-problem').hidden = await onHouses(houses);
    });
  }

  for (const box of document.querySelectorAll('[data-option]')) {
    box.checked = options[box.dataset.option];
    box.addEventListener('change', async () => {
      options[box.dataset.option] = box.checked;
      const chosen = OPTIONS.filter((id) => options[id]);
      write(storage, OPTIONS_KEY, chosen.length ? JSON.stringify(chosen) : null);
      $('effects-problem').hidden = true;
      $('effects-problem').hidden = await onOptions({ ...options });
    });
  }

  $('menu-settings').addEventListener('click', () => $('settings').showModal());
  show();
}
