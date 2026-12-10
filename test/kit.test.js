// SPDX-License-Identifier: GPL-3.0-or-later
// Die neuen Gebäude (public/models/kenney.bin) und der Wechsel zu den klassischen.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readKit, useKit, variantKey } from '../src/render/kenney.js';
import { buildModel } from '../src/render/models.js';

const keys = [];
for (let v = 0; v < 4; v++) {
  keys.push(`house:${v}`);
  for (let d = 0; d < 4; d++) keys.push(`res:${v}:${d}`);
  for (let d = 0; d < 5; d++) keys.push(`com:${v}:${d}`);
}
for (let v = 0; v < 2; v++) for (let d = 0; d < 4; d++) keys.push(`ind:${v}:${d}`);

const triangles = (key) => buildModel(key).attributes.position.count / 3;
const classic = new Map(keys.map((key) => [key, triangles(key)]));
const file = readFileSync(new URL('../public/models/kenney.bin', import.meta.url));
readKit(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

test('Jedes Gebäude lässt sich neu bauen und bleibt auf seinem Grundstück', () => {
  useKit(true);
  for (const key of keys) {
    for (let variant = 0; variant < 3; variant++) {
      const geometry = buildModel(`${key}~${variant}`);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      const limit = key.startsWith('house') ? 0.5 : 1.5;
      assert.ok(Math.max(-min.x, max.x, -min.z, max.z) <= limit, `${key}~${variant} ragt hinaus`);
      assert.ok(max.y < 6, `${key}~${variant} ist ${max.y} hoch`);
      assert.ok(geometry.attributes.position.count / 3 > classic.get(key), `${key}~${variant} ist nicht das neue Modell`);
    }
  }
});

test('Mit der Wahl „Klassisch“ kommen wieder die alten Gebäude', () => {
  useKit(false);
  assert.equal(variantKey('res:1:2', 3, 4), 'res:1:2');
  for (const key of keys) assert.equal(triangles(key), classic.get(key), key);
  useKit(true);
  assert.match(variantKey('res:1:2', 3, 4), /^res:1:2~[012]$/);
  assert.equal(variantKey('road:5', 3, 4), 'road:5');
});
