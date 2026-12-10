// SPDX-License-Identifier: GPL-3.0-or-later
// Alle Modelle werden im Code gebaut. Der Schlüssel kommt aus map/tiles.js,
// z. B. "road:10" oder "res:2:3" (Bodenwert 2, Dichte 3).
import { E, N, S, W } from '../map/tiles.js';
import { Shapes } from './shapes.js';

const C = {
  asphalt: 0x4d535c,
  pavement: 0x9aa1a9,
  marking: 0xf0d968,
  gravel: 0x8d8174,
  steel: 0x43454c,
  wood: 0x7a5a3a,
  wire: 0x2c2f35,
  stone: 0xb9b4a8,
  concrete: 0xc4c7cb,
  glass: 0x35516b,
  white: 0xf2f2ee,
  red: 0xcc4433,
  leaf: 0x3f8f46,
  leafDark: 0x2f7440,
  leafLight: 0x69ad4a,
  water: 0x4aa6e0,
};
const CAR_COLORS = [0xe0503c, 0x3d7fe0, 0xf2c230, 0xf2f2ee, 0x2f3238, 0x46a860];
const ZONE_COLORS = { res: 0x46b04e, com: 0x3b86e0, ind: 0xe3ae2c };
const DIRECTIONS = [[N, 0, -1], [E, 1, 0], [S, 0, 1], [W, -1, 0]];

/** Wiederholbarer Zufall je Modell. */
function random(seed) {
  let s = seed * 2654435761 % 2147483647 || 1;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

// --- Natur ---------------------------------------------------------------

// Bäume gibt es zu Tausenden, deshalb so wenige Dreiecke wie möglich.
function pine(s, x, z, size) {
  s.cone(C.wood, 0.04, 0.16 * size, x, 0, z, 3);
  s.cone(C.leafDark, 0.19 * size, 0.34 * size, x, 0.08 * size, z, 5);
  s.cone(C.leaf, 0.14 * size, 0.28 * size, x, 0.25 * size, z, 5);
}

function roundTree(s, x, z, size, leaf = C.leafLight) {
  s.cone(C.wood, 0.045, 0.3 * size, x, 0, z, 3);
  s.ball(leaf, 0.17 * size, x, 0.28 * size, z);
}

function trees(s, variant) {
  const r = random(variant + 11);
  const count = [1, 2, 3, 4, 5, 5][variant];
  const spots = [[-0.25, -0.22], [0.24, -0.18], [-0.18, 0.25], [0.22, 0.24], [0.02, 0.02]];
  for (let i = 0; i < count; i++) {
    const [x, z] = spots[(i + variant) % spots.length];
    const size = 0.8 + r() * 0.55;
    if (r() < 0.65) pine(s, x + r() * 0.1 - 0.05, z + r() * 0.1 - 0.05, size);
    else roundTree(s, x, z, size, C.leaf);
  }
}

function park(s, variant) {
  const r = random(variant + 5);
  s.flat(0xd8cba4, 0.9, 0.14, 0, 0.012, variant % 2 ? 0.15 : -0.1);
  roundTree(s, -0.26, -0.26, 0.9);
  roundTree(s, 0.27, 0.26, 0.75, C.leaf);
  if (variant > 1) roundTree(s, 0.25, -0.28, 0.65);
  for (let i = 0; i < 4; i++) {
    s.flat([0xe86a8a, 0xf2d24a, 0xf2f2ee][i % 3], 0.07, 0.07, r() * 0.5 - 0.4, 0.016 + i * 0.001, r() * 0.25 + 0.18);
  }
}

function fountain(s) {
  s.cylinder(C.stone, 0.3, 0.32, 0.08, 0, 0, 0, 8);
  s.cylinder(C.water, 0.24, 0.24, 0.01, 0, 0.08, 0, 8);
  s.cone(0xbfe6fb, 0.08, 0.24, 0, 0.09, 0, 5);
}

function rubble(s, variant) {
  const r = random(variant + 21);
  const colors = [0x6f6760, 0x8b7f73, 0x544d47, 0x9a8a78];
  for (let i = 0; i < 6; i++) {
    s.box(colors[i % 4], 0.1 + r() * 0.2, 0.04 + r() * 0.12, 0.1 + r() * 0.2, r() * 0.7 - 0.35, 0, r() * 0.7 - 0.35, r() * 3);
  }
}

function fire(s) {
  s.cone(0xff5a1f, 0.24, 0.6, -0.1, 0, 0.05);
  s.cone(0xff9a1f, 0.2, 0.75, 0.18, 0, -0.1);
  s.cone(0xffd23a, 0.14, 0.45, 0.05, 0, 0.2);
}

function radiation(s) {
  s.cylinder(0x8d4bd1, 0.3, 0.38, 0.06);
  s.cone(0xf5e642, 0.17, 0.3, 0, 0.06, 0, 3);
}

// --- Verkehr und Strom ---------------------------------------------------

/** Flaches Band von der Feldmitte zu jeder angeschlossenen Seite. */
function ribbon(s, mask, hex, width, y) {
  s.flat(hex, width, width, 0, y, 0);
  const arm = (1 - width) / 2;
  for (const [bit, dx, dz] of DIRECTIONS) {
    if (!(mask & bit)) continue;
    const middle = width / 2 + arm / 2;
    s.flat(hex, dx ? arm : width, dz ? arm : width, dx * middle, y, dz * middle);
  }
}

function road(s, mask) {
  ribbon(s, mask, C.pavement, 0.84, 0.014);
  ribbon(s, mask, C.asphalt, 0.62, 0.026);
  for (const [bit, dx, dz] of DIRECTIONS) {
    if (mask & bit) s.flat(C.marking, dx ? 0.2 : 0.035, dz ? 0.2 : 0.035, dx * 0.32, 0.036, dz * 0.32);
  }
}

function rails(s, mask, base) {
  for (const [bit, dx, dz] of DIRECTIONS) {
    if (!(mask & bit)) continue;
    for (const at of [0.1, 0.3]) {
      s.flat(C.wood, dx ? 0.07 : 0.36, dz ? 0.07 : 0.36, dx * at, base + 0.008, dz * at);
    }
    for (const side of [-0.1, 0.1]) {
      s.box(C.steel, dx ? 0.56 : 0.035, 0.025, dz ? 0.56 : 0.035, dx * 0.22 + (dz ? side : 0), base + 0.015, dz * 0.22 + (dx ? side : 0));
    }
  }
}

function rail(s, mask) {
  ribbon(s, mask, C.gravel, 0.46, 0.018);
  rails(s, mask, 0.024);
}

/** Brücke oder Damm über Wasser. axis "h" läuft von West nach Ost. */
function crossing(s, axis, isRail) {
  const h = axis === 'h';
  const width = isRail ? 0.5 : 0.7;
  s.box(isRail ? C.gravel : C.asphalt, h ? 1 : width, 0.1, h ? width : 1, 0, -0.06, 0);
  s.box(C.stone, h ? 0.18 : width * 0.7, 0.22, h ? width * 0.7 : 0.18, 0, -0.26, 0);
  if (isRail) {
    rails(s, h ? E | W : N | S, 0.04);
  } else {
    for (const side of [-1, 1]) {
      s.box(C.concrete, h ? 1 : 0.05, 0.1, h ? 0.05 : 1, h ? 0 : side * 0.35, 0.02, h ? side * 0.35 : 0);
    }
    s.box(C.marking, h ? 0.5 : 0.035, 0.004, h ? 0.035 : 0.5, 0, 0.04, 0);
  }
}

function cars(s, axis, level, variant) {
  const h = axis === 'h';
  const places = level === 1 ? [[-0.15 + variant * 0.15, variant % 2 ? 1 : -1]] : [[-0.3, 1], [0.12, 1], [-0.08, -1]];
  places.forEach(([along, lane], i) => {
    const paint = CAR_COLORS[(variant * 2 + i) % CAR_COLORS.length];
    const side = lane * 0.15;
    const x = h ? along : side;
    const z = h ? side : along;
    s.box(paint, h ? 0.23 : 0.13, 0.07, h ? 0.13 : 0.23, x, 0.05, z);
    s.box(C.glass, h ? 0.12 : 0.11, 0.05, h ? 0.11 : 0.12, x, 0.12, z);
  });
}

function wire(s, mask, overWater) {
  // Auf geraden Stücken steht der Mast am Rand, damit er keine Straße blockiert.
  const px = mask === (E | W) ? 0.43 : 0;
  const pz = mask === (N | S) ? 0.43 : 0;
  const foot = overWater ? -0.2 : 0;
  s.box(C.wood, 0.06, 0.72 - foot, 0.06, px, foot, pz);
  s.box(C.wood, mask & (E | W) ? 0.05 : 0.26, 0.035, mask & (E | W) ? 0.26 : 0.05, px, 0.66, pz);
  for (const [bit, dx, dz] of DIRECTIONS) {
    if (!(mask & bit)) continue;
    for (const side of [-0.09, 0.09]) {
      s.box(C.wire, dx ? 0.5 : 0.018, 0.018, dz ? 0.5 : 0.018, dx * 0.25 + (dz ? side : 0), 0.7, dz * 0.25 + (dx ? side : 0));
    }
  }
}

// --- Gebäude -------------------------------------------------------------

/** Hochhaus oder Wohnblock mit umlaufenden Fensterbändern. */
function block(s, wall, w, h, d, x, z, glass = C.glass) {
  s.box(wall, w, h, d, x, 0, z);
  for (let y = 0.14; y + 0.12 < h; y += 0.28) s.box(glass, w + 0.02, 0.12, d + 0.02, x, y, z);
  s.box(C.concrete, w * 0.92, 0.05, d * 0.92, x, h, z);
  s.box(C.steel, w * 0.22, 0.1, d * 0.22, x + w * 0.2, h + 0.05, z - d * 0.18);
}

function cottage(s, wall, roof, x, z, w = 0.5, h = 0.28, d = 0.42) {
  s.box(wall, w, h, d, x, 0, z);
  s.roof(roof, w + 0.1, h * 0.8, d + 0.1, x, h, z);
  s.box(C.wood, w * 0.18, h * 0.6, 0.02, x, 0, z + d / 2);
}

const WALLS = [0xc4ae93, 0xe3cfae, 0xf1e4ca, 0xfbf8f0];
const ROOFS = [0x7f5642, 0xa95a40, 0xcc4a30, 0x3f6fae];

function house(s, value) {
  cottage(s, WALLS[value], ROOFS[value], 0, 0);
  if (value > 1) roundTree(s, 0.33, -0.3, 0.6);
}

function res(s, value, density) {
  const wall = WALLS[value];
  const roof = ROOFS[value];
  const tall = value * 0.12;
  if (density === 0) {
    for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) cottage(s, wall, roof, x, z, 0.75, 0.4, 0.62);
    if (value > 1) for (const [x, z] of [[0, -0.7], [0, 0.7], [-0.9, 0]]) roundTree(s, x, z, 1.1);
  } else if (density === 1) {
    for (const z of [-0.65, 0.65]) for (const x of [-0.85, 0, 0.85]) cottage(s, wall, roof, x, z, 0.65, 0.6 + tall, 0.75);
    if (value > 1) for (const x of [-0.5, 0.5]) roundTree(s, x, 0, 1.1);
  } else if (density === 2) {
    block(s, wall, 2.3, 0.95 + tall, 0.75, 0, -0.75);
    block(s, wall, 0.85, 1.25 + tall, 1.15, -0.72, 0.55);
    block(s, wall, 0.85, 0.85 + tall, 1.15, 0.72, 0.55);
    s.box(roof, 0.4, 0.04, 1.1, 0, 0, 0.55);
  } else {
    block(s, wall, 1.0, 2.1 + value * 0.25, 1.0, -0.65, -0.6);
    block(s, wall, 1.0, 1.7 + value * 0.25, 1.0, 0.65, 0.55);
    block(s, wall, 1.0, 0.6, 0.9, 0.65, -0.7);
    s.box(roof, 0.8, 0.05, 0.8, -0.65, 0, 0.65);
    roundTree(s, -0.8, 0.65, 1.2);
    roundTree(s, -0.4, 0.75, 1.0);
  }
}

const OFFICE = [0x93a0ae, 0x84b2d2, 0x67bede, 0x8fe0e4];
const AWNING = [0xb8742f, 0xd8573c, 0x2f9c8f, 0x7a58c8];

function shop(s, wall, awning, x, z, w, d) {
  s.box(wall, w, 0.45, d, x, 0, z);
  s.box(C.glass, w * 0.82, 0.22, 0.02, x, 0.04, z + d / 2);
  s.box(awning, w * 0.92, 0.07, 0.2, x, 0.29, z + d / 2 + 0.08);
  s.box(C.concrete, w * 0.9, 0.06, d * 0.9, x, 0.45, z);
}

function com(s, value, density) {
  const office = OFFICE[value];
  const awning = AWNING[value];
  const tall = value * 0.15;
  s.box(0xb7bcc4, 2.75, 0.025, 2.75);
  if (density === 0) {
    shop(s, 0xe9e3d6, awning, 0, -0.35, 2.0, 1.1);
    for (const x of [-0.7, 0, 0.7]) s.box(CAR_COLORS[(x > 0 ? 2 : value) % 6], 0.22, 0.12, 0.38, x, 0.02, 0.85);
  } else if (density === 1) {
    shop(s, 0xe9e3d6, awning, -0.65, -0.6, 1.1, 1.1);
    shop(s, 0xd9d2c4, awning, 0.65, -0.6, 1.1, 1.1);
    block(s, office, 1.6, 0.8 + tall, 0.9, 0, 0.7, C.glass);
  } else if (density === 2) {
    block(s, office, 1.5, 1.5 + tall, 1.4, -0.45, -0.45);
    block(s, 0xdfe3e8, 0.85, 0.9 + tall, 1.4, 0.82, -0.45);
    shop(s, 0xe9e3d6, awning, 0.2, 0.75, 1.9, 0.7);
  } else if (density === 3) {
    block(s, office, 1.3, 2.5 + tall * 2, 1.3, -0.5, -0.5);
    block(s, 0xdfe3e8, 1.1, 1.4 + tall, 1.0, 0.65, 0.55);
    shop(s, 0xe9e3d6, awning, -0.65, 0.8, 1.1, 0.7);
  } else {
    block(s, office, 1.3, 3.7 + tall * 3, 1.3, -0.45, -0.45);
    block(s, 0xcfd8e2, 0.95, 2.4 + tall * 2, 0.95, 0.7, 0.65);
    block(s, office, 0.9, 1.2, 0.8, -0.7, 0.8);
    s.cylinder(C.steel, 0.015, 0.03, 0.7, -0.45, 3.75 + tall * 3, -0.45, 6);
  }
}

function chimney(s, x, z, h, radius = 0.12) {
  s.cylinder(0x9c8f85, radius * 0.8, radius, h, x, 0, z);
  s.cylinder(C.red, radius * 0.86, radius * 0.86, 0.14, x, h - 0.2, z);
  s.cylinder(C.steel, radius * 0.6, radius * 0.6, 0.03, x, h, z);
}

/** Werkhalle mit Sägezahndach. */
function hall(s, wall, roof, x, z, w, d) {
  s.box(wall, w, 0.45, d, x, 0, z);
  for (let i = 0; i < 3; i++) {
    const zi = z - d / 2 + (d / 3) * (i + 0.5);
    s.box(roof, w, 0.12, d / 5, x, 0.45, zi);
    s.box(C.glass, w * 0.9, 0.08, 0.02, x, 0.47, zi + d / 10);
  }
  s.box(C.steel, w * 0.2, 0.28, 0.02, x, 0, z + d / 2);
}

function ind(s, value, density) {
  const wall = value ? 0xd3d8dd : 0xa9957a;
  const roof = value ? 0x6f93b0 : 0x76604d;
  s.box(0xa8a08e, 2.75, 0.025, 2.75);
  hall(s, wall, roof, -0.55, -0.6, 1.4, 1.2);
  chimney(s, 0.75, -0.85, 1.1 + density * 0.2);
  if (density > 0) hall(s, wall, roof, 0.55, 0.65, 1.3, 1.1);
  if (density > 1) {
    s.cylinder(C.concrete, 0.32, 0.32, 0.55, -0.85, 0, 0.7, 12);
    s.dome(C.concrete, 0.32, -0.85, 0.55, 0.7);
    chimney(s, 0.35, -0.85, 1.4);
  }
  if (density > 2) {
    chimney(s, 1.05, -0.35, 1.9, 0.15);
    s.cylinder(0xd9a441, 0.25, 0.25, 0.45, -0.25, 0, 0.9, 12);
    s.box(C.steel, 1.6, 0.06, 0.08, 0.1, 0.62, 0.05);
  }
  if (density === 0) for (let i = 0; i < 4; i++) s.box([0xb0793c, 0x4f7fa8][i % 2], 0.28, 0.22, 0.28, 0.35 + (i % 2) * 0.4, 0.02, 0.45 + Math.floor(i / 2) * 0.4);
}

/** Leere, ausgewiesene Zone: farbiger Rahmen und Schild. */
function emptyZone(s, kind) {
  const hex = ZONE_COLORS[kind];
  for (const side of [-1.36, 1.36]) {
    s.box(hex, 2.82, 0.06, 0.1, 0, 0, side);
    s.box(hex, 0.1, 0.06, 2.62, side, 0, 0);
  }
  s.box(C.wood, 0.08, 0.4, 0.08);
  s.box(hex, 0.62, 0.38, 0.1, 0, 0.38, 0);
}

function hospital(s) {
  block(s, C.white, 2.3, 0.85, 1.3, 0, -0.4, 0x6aa9d4);
  block(s, C.white, 0.9, 0.55, 0.8, -0.7, 0.75, 0x6aa9d4);
  s.box(C.red, 0.75, 0.04, 0.22, 0.2, 0.9, -0.4);
  s.box(C.red, 0.22, 0.04, 0.75, 0.2, 0.9, -0.4);
  s.box(C.white, 0.55, 0.2, 0.3, 0.55, 0.02, 0.85);
  s.box(C.red, 0.2, 0.05, 0.31, 0.55, 0.12, 0.85);
}

function church(s) {
  s.box(0xe8ddc4, 0.95, 0.75, 1.7, 0.2, 0, 0.2);
  s.roof(0x8c4a3a, 1.15, 0.6, 1.95, 0.2, 0.75, 0.2);
  s.box(0xe8ddc4, 0.55, 1.65, 0.55, -0.35, 0, -0.75);
  s.roof(0x46705f, 0.7, 0.85, 0.7, -0.35, 1.65, -0.75);
  s.box(0xf2c94c, 0.05, 0.28, 0.05, -0.35, 2.45, -0.75);
  s.box(0xf2c94c, 0.18, 0.05, 0.05, -0.35, 2.6, -0.75);
  roundTree(s, -0.9, 0.5, 1.6, C.leaf);
  roundTree(s, 1.05, -0.8, 1.4);
}

function police(s) {
  s.box(0xb7bcc4, 2.75, 0.025, 2.75);
  block(s, 0xe4ebf5, 2.0, 0.75, 1.3, 0, -0.4);
  s.box(0x2b5fc4, 2.05, 0.14, 1.35, 0, 0.58, -0.4);
  s.dome(0x3f8cff, 0.2, 0, 0.82, -0.4);
  for (const x of [-0.65, 0.2]) {
    s.box(0x2b5fc4, 0.45, 0.12, 0.24, x, 0.04, 0.8);
    s.box(C.white, 0.22, 0.09, 0.22, x, 0.16, 0.8);
  }
}

function firestation(s) {
  s.box(0xb7bcc4, 2.75, 0.025, 2.75);
  s.box(C.red, 2.0, 0.75, 1.3, -0.2, 0, -0.45);
  s.box(C.concrete, 2.05, 0.07, 1.35, -0.2, 0.75, -0.45);
  for (const x of [-0.85, -0.2, 0.45]) s.box(C.white, 0.45, 0.48, 0.03, x, 0.02, 0.22);
  s.box(C.red, 0.45, 1.6, 0.45, 1.05, 0, -0.65);
  s.roof(C.steel, 0.55, 0.3, 0.55, 1.05, 1.6, -0.65);
  s.box(C.red, 0.7, 0.22, 0.3, -0.2, 0.05, 0.85);
  s.box(C.concrete, 0.55, 0.04, 0.1, -0.25, 0.29, 0.85);
}

function stadium(s, full) {
  s.box(0xb7bcc4, 3.75, 0.025, 3.75);
  s.box(0x4fa84a, 2.1, 0.05, 1.5);
  s.box(C.white, 0.04, 0.008, 1.4, 0, 0.05, 0);
  s.cylinder(C.white, 0.28, 0.28, 0.008, 0, 0.05, 0, 14);
  s.cylinder(0x4fa84a, 0.24, 0.24, 0.01, 0, 0.051, 0, 14);
  const seats = 24;
  const r = random(full + 3);
  for (let i = 0; i < seats; i++) {
    const a = (i / seats) * Math.PI * 2;
    const turn = Math.atan2(-Math.cos(a) * 1.3, -Math.sin(a) * 1.7);
    s.box(i % 2 ? 0xd7dae0 : 0xc3c7ce, 0.46, 0.62, 0.3, Math.cos(a) * 1.55, 0, Math.sin(a) * 1.2, turn);
    s.box(i % 6 < 3 ? C.red : 0x2b5fc4, 0.46, 0.08, 0.34, Math.cos(a) * 1.55, 0.62, Math.sin(a) * 1.2, turn);
    if (full) s.box(CAR_COLORS[Math.floor(r() * 6)], 0.16, 0.14, 0.16, Math.cos(a) * 1.3, 0.4, Math.sin(a) * 0.98);
  }
  for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) {
    s.box(C.steel, 0.07, 1.5, 0.07, x, 0, z);
    s.box(0xfff3b0, 0.26, 0.14, 0.12, x, 1.5, z);
  }
}

function coal(s) {
  s.box(0x8f8a82, 3.75, 0.025, 3.75);
  s.box(0x7d7168, 2.2, 0.95, 1.5, -0.55, 0, -0.75);
  s.box(0x5c534c, 2.25, 0.1, 1.55, -0.55, 0.95, -0.75);
  for (let y = 0.25; y < 0.9; y += 0.3) s.box(0xf2c45a, 2.22, 0.08, 1.52, -0.55, y, -0.75);
  chimney(s, 1.2, -1.15, 2.7, 0.24);
  chimney(s, 1.2, -0.25, 2.7, 0.24);
  s.cone(0x23252a, 0.7, 0.55, -1.0, 0, 0.95, 8);
  s.cone(0x2e3036, 0.5, 0.4, -0.15, 0, 1.25, 8);
  s.box(0x9a8a74, 1.0, 0.45, 0.9, 1.05, 0, 1.05);
  s.box(C.steel, 1.3, 0.08, 0.14, -0.2, 0.55, 0.4, 0.8);
}

function nuclear(s) {
  s.box(0xb7bcc4, 3.75, 0.025, 3.75);
  for (const x of [-0.95, 0.85]) {
    s.cylinder(0xe3e3de, 0.5, 0.82, 1.45, x, 0, -0.75, 16);
    s.cylinder(0xe3e3de, 0.62, 0.5, 0.55, x, 1.45, -0.75, 16);
    s.cylinder(0x8d949c, 0.52, 0.52, 0.02, x, 2.0, -0.75, 16);
  }
  s.cylinder(C.white, 0.65, 0.65, 0.55, -0.75, 0, 0.95, 16);
  s.dome(C.white, 0.65, -0.75, 0.55, 0.95);
  s.box(0xd8dce2, 1.4, 0.6, 0.9, 0.85, 0, 1.0);
  s.box(0xf2d22e, 1.42, 0.1, 0.92, 0.85, 0.38, 1.0);
}

function port(s) {
  s.box(0x9c9a94, 3.8, 0.06, 3.8);
  hall(s, 0xcfd8e2, 0x4f7fa8, -0.85, -1.0, 1.6, 1.2);
  const colors = [0xd8573c, 0x3d7fe0, 0xf2c230, 0x46a860, 0xd9d9d9];
  const r = random(9);
  for (let i = 0; i < 14; i++) {
    s.box(colors[i % 5], 0.55, 0.25, 0.28, 0.35 + (i % 2) * 0.65, 0.06 + (r() > 0.6 ? 0.26 : 0), -1.4 + Math.floor(i / 2) * 0.34);
  }
  for (const x of [-1.4, -0.4]) {
    s.box(0xe8892b, 0.12, 1.5, 0.12, x, 0, 0.9);
    s.box(0xe8892b, 0.12, 0.1, 1.3, x, 1.5, 1.25);
    s.box(C.steel, 0.03, 0.6, 0.03, x, 0.9, 1.75);
  }
  s.box(0x2f3238, 1.2, 0.2, 0.45, 1.0, 0.06, 1.45);
  s.box(C.white, 0.3, 0.28, 0.3, 1.35, 0.26, 1.45);
}

function airport(s) {
  s.box(0x8fb36c, 5.85, 0.02, 5.85);
  s.box(C.asphalt, 5.7, 0.04, 1.0, 0, 0, 1.75);
  for (let x = -2.4; x < 2.5; x += 0.8) s.box(C.white, 0.4, 0.008, 0.07, x, 0.04, 1.75);
  s.box(C.concrete, 5.0, 0.035, 1.5, 0, 0, 0.2);
  block(s, 0xdfe3e8, 3.0, 0.6, 1.1, -1.0, -1.55, 0x4f8fc0);
  s.cylinder(C.concrete, 0.2, 0.28, 1.7, 1.2, 0, -1.8);
  s.cylinder(C.glass, 0.42, 0.28, 0.35, 1.2, 1.7, -1.8);
  s.cylinder(C.white, 0.44, 0.44, 0.07, 1.2, 2.05, -1.8);
  s.dome(0x9fb2c4, 0.65, 2.1, 0.02, -1.2);
  for (const [x, z] of [[-1.4, 0.2], [0.7, 0.25]]) {
    s.box(C.white, 1.15, 0.2, 0.22, x, 0.14, z);
    s.box(C.white, 0.28, 0.05, 1.15, x - 0.05, 0.2, z);
    s.box(C.red, 0.18, 0.32, 0.05, x - 0.5, 0.3, z);
  }
}

const MODELS = {
  trees: (s, v) => trees(s, +v),
  park: (s, v) => park(s, +v),
  fountain,
  rubble: (s, v) => rubble(s, +v),
  fire,
  radiation,
  road: (s, mask) => road(s, +mask),
  rail: (s, mask) => rail(s, +mask),
  wire: (s, mask) => wire(s, +mask, false),
  pylon: (s, mask) => wire(s, +mask, true),
  bridge: (s, axis) => crossing(s, axis, false),
  causeway: (s, axis) => crossing(s, axis, true),
  cars: (s, axis, level, v) => cars(s, axis, +level, +v),
  house: (s, value) => house(s, +value),
  res: (s, value, density) => res(s, +value, +density),
  com: (s, value, density) => com(s, +value, +density),
  ind: (s, value, density) => ind(s, +value, +density),
  empty: emptyZone,
  hospital,
  church,
  police,
  firestation,
  stadium: (s, full) => stadium(s, +full),
  coal,
  nuclear,
  port,
  airport,
};

export function buildModel(key) {
  const [name, ...args] = key.split(':');
  const make = MODELS[name];
  if (!make) throw new Error(`Unbekanntes Modell: ${key}`);
  const shapes = new Shapes();
  make(shapes, ...args);
  return shapes.build();
}
