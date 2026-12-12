// SPDX-License-Identifier: GPL-3.0-or-later
// Die Karte von oben als Bild, ein Punkt je Feld. Ohne Grafikbibliothek.
import { LAYER_H, TILE_MASK, WORLD_H, WORLD_W } from '../engine/engine.js';
import { describeTile } from './tiles.js';

const COLORS = {
  grass: [150, 196, 112],
  forest: [86, 140, 76],
  park: [120, 190, 110],
  water: [63, 147, 214],
  shore: [87, 174, 222],
  flood: [106, 159, 192],
  res: [40, 150, 62],
  com: [52, 112, 214],
  ind: [224, 168, 32],
  civic: [236, 232, 222],
  burnt: [138, 122, 104],
  road: [70, 74, 82],
  rail: [128, 100, 76],
  fire: [255, 80, 40],
};

function colorOf(word, x, y) {
  const t = word & TILE_MASK;
  if ((t >= 56 && t <= 63) || (t >= 860 && t <= 883)) return COLORS.fire;
  if (t >= 64 && t <= 207) return COLORS.road; // auch Brücken
  if (t >= 221 && t <= 238) return COLORS.rail;
  return COLORS[describeTile(word, x, y).ground] ?? COLORS.grass;
}

/**
 * @param {Uint16Array} map  Karte der Engine
 * @param {Uint8ClampedArray} pixels  RGBA, WORLD_W × WORLD_H, erste Zeile im Norden
 * @param {{low: number[], high: number[], full: number} | null} [layer]  Einblendung aus life/layers.js
 * @param {Uint8Array} [values]  ihre Werte je 2 × 2 Felder
 */
export function paintMinimap(map, pixels, layer = null, values = null) {
  for (let x = 0; x < WORLD_W; x++) {
    for (let y = 0; y < WORLD_H; y++) {
      let [r, g, b] = colorOf(map[x * WORLD_H + y], x, y);
      if (layer) {
        const strength = Math.min(1, values[(x >> 1) * LAYER_H + (y >> 1)] / layer.full);
        const share = 0.55 + 0.35 * Math.sqrt(strength);
        const mix = (base, c) => base * (1 - share) + (layer.low[c] + (layer.high[c] - layer.low[c]) * strength) * share;
        [r, g, b] = [mix(r, 0), mix(g, 1), mix(b, 2)];
      }
      const at = (y * WORLD_W + x) * 4;
      pixels[at] = r;
      pixels[at + 1] = g;
      pixels[at + 2] = b;
      pixels[at + 3] = 255;
    }
  }
}
