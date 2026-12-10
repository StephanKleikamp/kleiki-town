// SPDX-License-Identifier: GPL-3.0-or-later
// Die beweglichen Figuren der Engine. Sie meldet Positionen in Pixeln der alten
// 2D-Grafik (16 je Feld), gemessen an einer Ecke der Figur.

// dx/dy: von der gemeldeten Stelle zur Mitte der Figur (beim Tornado: zum Fuß).
export const SPRITES = {
  1: { name: 'train', dx: 48, dy: 0 },
  2: { name: 'helicopter', dx: 48, dy: 0 },
  3: { name: 'airplane', dx: 48, dy: 24 },
  4: { name: 'ship', dx: 48, dy: 0 },
  5: { name: 'monster', dx: 48, dy: 24 },
  6: { name: 'tornado', dx: 40, dy: 36 },
  7: { name: 'explosion', dx: 48, dy: 24 },
  8: { name: 'bus', dx: 46, dy: -2 },
};

/** Position einer Figur in Feldern der Karte (12.5 = Mitte von Feld 12). */
export function spriteTile({ type, x, y }) {
  const sprite = SPRITES[type];
  return [(x + sprite.dx) / 16, (y + sprite.dy) / 16];
}
