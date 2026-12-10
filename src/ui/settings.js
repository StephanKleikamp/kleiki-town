// SPDX-License-Identifier: GPL-3.0-or-later
// Das Fenster "Einstellungen": neue oder klassische Gebäude.
// Gespeichert wird nur, wer vom Standard abweicht (Datenschutz, Abschnitt 39).
const KEY = 'kleiki-town.houses';
const $ = (id) => document.getElementById(id);

/** @returns {'new' | 'classic'} */
export function readHouses(storage) {
  try {
    return storage?.getItem(KEY) === 'classic' ? 'classic' : 'new';
  } catch {
    return 'new';
  }
}

function writeHouses(storage, houses) {
  try {
    if (houses === 'classic') storage?.setItem(KEY, houses);
    else storage?.removeItem(KEY);
  } catch {
    // Dann gilt die Wahl nur, bis die Seite geschlossen wird.
  }
}

/**
 * @param {object} options
 * @param {Storage|null} options.storage
 * @param {(houses: 'new' | 'classic') => Promise<boolean>} options.onHouses  false, wenn es nicht geklappt hat
 */
export function createSettings({ storage, onHouses }) {
  const buttons = [...document.querySelectorAll('[data-houses]')];
  let chosen = readHouses(storage);

  function show() {
    for (const button of buttons) {
      const on = button.dataset.houses === chosen;
      button.classList.toggle('on', on);
      button.ariaPressed = String(on);
    }
  }

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      chosen = button.dataset.houses;
      writeHouses(storage, chosen);
      show();
      $('houses-problem').hidden = true;
      $('houses-problem').hidden = await onHouses(chosen);
    });
  }
  $('menu-settings').addEventListener('click', () => $('settings').showModal());
  show();
}
