// SPDX-License-Identifier: GPL-3.0-or-later
// Die drei Knöpfe am rechten Rand: Einblendungen, Tageszeit, Geräusche.
import { DAYLIGHT } from '../life/daylight.js';
import { LAYERS } from '../life/layers.js';

const $ = (id) => document.getElementById(id);

/**
 * @param {object} options
 * @param {(id: string) => object|null} options.onLayer  gibt die gewählte Einblendung zurück
 * @param {(mode: {id: string, label: string}) => void} options.onDaylight
 * @param {(on: boolean) => void} options.onSound
 */
export function createViewTools({ onLayer, onDaylight, onSound }) {
  const menu = $('layers');
  const opener = $('layers-button');

  function openMenu(open) {
    menu.hidden = !open;
    opener.ariaExpanded = String(open);
  }

  const choices = [{ id: '', label: 'Keine Einblendung' }, ...LAYERS].map(({ id, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.layer = id;
    button.textContent = label;
    button.addEventListener('click', () => {
      choose(id);
      openMenu(false);
    });
    menu.append(button);
    return button;
  });

  function choose(id) {
    const layer = onLayer(id);
    for (const button of choices) {
      const on = button.dataset.layer === (layer?.id ?? '');
      button.classList.toggle('on', on);
      button.ariaPressed = String(on);
    }
    opener.classList.toggle('on', !!layer);
    $('legend').hidden = !layer;
    if (!layer) return;
    $('legend-name').textContent = layer.label;
    $('legend-ramp').className = layer.ramp;
  }
  choose('');

  opener.addEventListener('click', () => openMenu(menu.hidden));
  addEventListener('pointerdown', (event) => {
    if (!menu.hidden && !menu.contains(event.target) && !opener.contains(event.target)) openMenu(false);
  });
  addEventListener('keydown', (event) => event.key === 'Escape' && openMenu(false));

  let mode = 0;
  function showDaylight() {
    const button = $('daylight');
    button.textContent = DAYLIGHT[mode].icon;
    button.title = DAYLIGHT[mode].label;
    button.ariaLabel = `Tageszeit: ${DAYLIGHT[mode].label}`;
  }
  showDaylight();
  $('daylight').addEventListener('click', () => {
    mode = (mode + 1) % DAYLIGHT.length;
    showDaylight();
    onDaylight(DAYLIGHT[mode]);
  });

  let sound = true;
  $('sound').addEventListener('click', () => {
    sound = !sound;
    $('sound').textContent = sound ? '🔊' : '🔇';
    $('sound').ariaPressed = String(sound);
    $('sound').title = sound ? 'Geräusche ausschalten' : 'Geräusche einschalten';
    onSound(sound);
  });
}
