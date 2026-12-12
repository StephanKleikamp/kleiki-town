// Das Bild der Übersichtskarte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORLD_H, WORLD_W } from '../src/engine/engine.js';
import { paintMinimap } from '../src/map/minimap.js';

const pixel = (pixels, x, y) => [...pixels.slice((y * WORLD_W + x) * 4, (y * WORLD_W + x) * 4 + 3)];

test('Je Feld ein Punkt: Norden oben, Straße dunkel, Wasser blau', () => {
  const map = new Uint16Array(WORLD_W * WORLD_H);
  map[10 * WORLD_H + 3] = 66; // Straße
  map[11 * WORLD_H + 3] = 2; // Fluss
  const pixels = new Uint8ClampedArray(WORLD_W * WORLD_H * 4);
  paintMinimap(map, pixels);
  assert.deepEqual(pixel(pixels, 10, 3), [70, 74, 82]);
  assert.deepEqual(pixel(pixels, 11, 3), [63, 147, 214]);
  assert.notDeepEqual(pixel(pixels, 3, 10), pixel(pixels, 10, 3));

  const values = new Uint8Array(60 * 50).fill(200);
  paintMinimap(map, pixels, { low: [0, 0, 0], high: [255, 0, 0], full: 200 }, values);
  assert.ok(pixel(pixels, 50, 50)[0] > 180, 'die Einblendung färbt die Karte');
});
