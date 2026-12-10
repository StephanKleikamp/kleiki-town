// SPDX-License-Identifier: GPL-3.0-or-later
// Einblendungen über der Karte. Die Engine führt dafür Werte von 0 bis 255 für
// Blöcke von 2 × 2 Feldern, spaltenweise.
import { LAYER_H, LAYER_W } from '../engine/engine.js';

// Je ein Farbton: dunkel heißt wenig, leuchtend viel.
const WARM = { low: [40, 26, 20], high: [255, 140, 30] };
const COOL = { low: [14, 22, 48], high: [110, 195, 255] };

export const LAYERS = [
  { id: 'traffic', index: 0, label: 'Verkehr', ramp: 'warm', full: 200, ...WARM },
  { id: 'pollution', index: 1, label: 'Verschmutzung', ramp: 'warm', full: 160, ...WARM },
  { id: 'crime', index: 2, label: 'Kriminalität', ramp: 'warm', full: 200, ...WARM },
  { id: 'value', index: 3, label: 'Bodenwert', ramp: 'cool', full: 180, ...COOL },
];

/**
 * Werte in ein Bild von LAYER_W × LAYER_H Punkten (RGBA) malen. Die erste
 * Bildzeile liegt im Süden, so erwartet es die Textur.
 */
export function paintLayer(layer, values, pixels) {
  for (let x = 0; x < LAYER_W; x++) {
    for (let y = 0; y < LAYER_H; y++) {
      const strength = Math.min(1, values[x * LAYER_H + y] / layer.full);
      const at = ((LAYER_H - 1 - y) * LAYER_W + x) * 4;
      for (let c = 0; c < 3; c++) pixels[at + c] = layer.low[c] + (layer.high[c] - layer.low[c]) * strength;
      pixels[at + 3] = 120 + 110 * Math.sqrt(strength);
    }
  }
}
