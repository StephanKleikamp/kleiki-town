// SPDX-License-Identifier: GPL-3.0-or-later
// Tag und Nacht. Läuft nach echter Zeit, nicht nach Spieljahren, sonst würde es
// im Sekundentakt flackern.

export const DAYLIGHT = [
  { id: 'auto', icon: '🌗', label: 'Tag und Nacht wechseln' },
  { id: 'day', icon: '☀️', label: 'Immer Tag' },
  { id: 'night', icon: '🌙', label: 'Immer Nacht' },
];

const DAY = 150; // Sekunden
const TWILIGHT = 15;
const NIGHT = 60;
export const CYCLE = DAY + NIGHT + 2 * TWILIGHT;

/** Wie dunkel ist es? 0 = Tag, 1 = Nacht. */
export function nightness(seconds, mode = 'auto') {
  if (mode !== 'auto') return mode === 'night' ? 1 : 0;
  const t = seconds % CYCLE;
  if (t < DAY) return 0;
  if (t < DAY + TWILIGHT) return (t - DAY) / TWILIGHT;
  if (t < DAY + TWILIGHT + NIGHT) return 1;
  return 1 - (t - DAY - TWILIGHT - NIGHT) / TWILIGHT;
}
