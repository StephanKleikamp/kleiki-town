// SPDX-License-Identifier: GPL-3.0-or-later
// Übersetzt eine Kachel der Engine in "was steht dort": Bodenart plus Modelle.
// Reine Funktion ohne Grafik. Nummern aus micropolis.h (enum Tiles).

import { TILE_MASK } from '../engine/engine.js';

export const ZONEBIT = 0x0400;
/** Nur diese Bits ändern das Aussehen eines Feldes. */
export const LOOK_MASK = TILE_MASK | ZONEBIT;

// Richtungen als Bits. Norden ist y - 1, Osten ist x + 1.
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
const EW = E | W;
const NS = N | S;

// Anschlüsse der elf Formen, in der Reihenfolge der Engine (z. B. ROADS .. INTERSECTION).
const SHAPES = [EW, NS, N | E, E | S, S | W, N | W, N | E | W, N | E | S, E | S | W, N | S | W, N | E | S | W];

/** Gebäude mit mehr als einem Feld: Kantenlänge. Die Zonenmitte liegt bei (1, 1). */
export const BUILDING_SIZE = {
  empty: 3, res: 3, com: 3, ind: 3, hospital: 3, church: 3, police: 3, firestation: 3,
  stadium: 4, port: 4, coal: 4, nuclear: 4,
  airport: 6,
};

/** Stabile Pseudo-Zufallszahl je Feld, damit Bäume nicht alle gleich stehen. */
export function hash(x, y) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const tile = (ground, ...parts) => ({ ground, parts });
const part = (model, turn = 0) => ({ model, turn });

function building(name, model = name) {
  const offset = BUILDING_SIZE[name] / 2 - 1.5;
  return { model, turn: 0, offset };
}

/**
 * Kann hier ein Auto fahren?
 * @returns {{mask: number, traffic: number} | null}  Anschlüsse als Bits, Verkehr 0 bis 2
 */
export function roadTile(word) {
  const t = word & TILE_MASK;
  if (t === 237) return { mask: NS, traffic: 0 }; // Bahnübergänge
  if (t === 238 || t === 239) return { mask: EW, traffic: 0 };
  if (t < 64 || t > 207) return null;
  const shape = (t - 64) & 15;
  if (shape === 15) return null; // geöffnete Zugbrücke
  const mask = shape === 0 || shape === 13 ? EW : shape === 1 || shape === 14 ? NS : SHAPES[shape - 2];
  return { mask, traffic: t < 80 ? 0 : t < 144 ? 1 : 2 };
}

function road(t) {
  const shape = (t - 64) & 15;
  if (shape === 0) return tile('water', part('bridge:h'));
  if (shape === 1) return tile('water', part('bridge:v'));
  if (shape === 15) return tile('water'); // geöffnete Zugbrücke
  if (shape === 13) return tile('grass', part(`road:${EW}`), part(`wire:${NS}`));
  if (shape === 14) return tile('grass', part(`road:${NS}`), part(`wire:${EW}`));
  return tile('grass', part(`road:${SHAPES[shape - 2]}`));
}

function residential(t, center) {
  if (t >= 249 && t <= 260) return tile('res', part(`house:${Math.floor((t - 249) / 3)}`, t % 4));
  if (!center) return tile('res');
  if (t === 244) return tile('res', building('empty', 'empty:res'));
  if (t === 409) return tile('civic', building('hospital'));
  if (t === 418) return tile('res', building('church'));
  const k = Math.min(15, Math.max(0, Math.floor((t - 265) / 9)));
  return tile('res', building('res', `res:${Math.floor(k / 4)}:${k % 4}`));
}

function commercial(t, center) {
  if (!center) return tile('com');
  if (t === 427) return tile('com', building('empty', 'empty:com'));
  const k = Math.min(19, Math.max(0, Math.floor((t - 436) / 9)));
  return tile('com', building('com', `com:${Math.floor(k / 5)}:${k % 5}`));
}

function industrial(t, center) {
  if (!center) return tile('ind');
  if (t === 616) return tile('ind', building('empty', 'empty:ind'));
  const k = Math.min(7, Math.max(0, Math.floor((t - 625) / 9)));
  return tile('ind', building('ind', `ind:${Math.floor(k / 4)}:${k % 4}`));
}

const civic = (center, name, model = name) => (center ? tile('civic', building(name, model)) : tile('civic'));

/**
 * @param {number} word  Wert aus der Karte der Engine (Kachelnummer plus Flags)
 * @returns {{ground: string, parts: {model: string, turn: number, offset?: number}[]}}
 */
export function describeTile(word, x = 0, y = 0) {
  const t = word & TILE_MASK;
  const center = (word & ZONEBIT) !== 0;
  const h = hash(x, y);

  if (t < 2) return tile('grass');
  if (t <= 4) return tile('water');
  if (t <= 20) return tile('shore');
  if (t <= 36) return tile('forest', part(`trees:${h % 3}`, h >>> 8 & 3));
  if (t <= 39) return tile('forest', part(`trees:${3 + (h % 3)}`, h >>> 8 & 3));
  if (t <= 43) return tile('park', part(`park:${t - 40}`, h & 3));
  if (t <= 47) return tile('burnt', part(`rubble:${t - 44}`, h & 3));
  if (t <= 51) return tile('flood');
  if (t <= 55) return tile('burnt', part('radiation'));
  if (t <= 63) return tile('burnt', part('fire', h & 3));
  if (t <= 207) return road(t);

  if (t === 208) return tile('water', part(`pylon:${NS}`));
  if (t === 209) return tile('water', part(`pylon:${EW}`));
  if (t <= 220) return tile('grass', part(`wire:${SHAPES[t - 210]}`));
  if (t === 221) return tile('grass', part(`rail:${EW}`), part(`wire:${NS}`));
  if (t === 222) return tile('grass', part(`rail:${NS}`), part(`wire:${EW}`));
  if (t === 223) return tile('grass');
  if (t === 224) return tile('water', part('causeway:h'));
  if (t === 225) return tile('water', part('causeway:v'));
  if (t <= 236) return tile('grass', part(`rail:${SHAPES[t - 226]}`));
  if (t === 237) return tile('grass', part(`road:${NS}`), part(`rail:${EW}`));
  if (t === 238) return tile('grass', part(`road:${EW}`), part(`rail:${NS}`));
  if (t === 239) return tile('grass', part(`road:${EW}`));

  if (t <= 422) return residential(t, center);
  if (t <= 611) return commercial(t, center);
  if (t <= 692) return industrial(t, center);
  if (t <= 708) return civic(center, 'port');
  if (t <= 744) return civic(center, 'airport');
  if (t <= 760) return civic(center, 'coal');
  if (t <= 769) return civic(center, 'firestation');
  if (t <= 778) return civic(center, 'police');
  if (t <= 794) return civic(center, 'stadium', 'stadium:0');
  if (t <= 810) return civic(center, 'stadium', 'stadium:1');
  if (t <= 826) return civic(center, 'nuclear');
  if (t === 827) return tile('grass');
  if (t <= 831) return tile('water'); // Brückenteile in Bewegung
  if (t <= 839) return tile('civic'); // Radar am Flughafen
  if (t <= 843) return tile('park', part('fountain'));
  if (t <= 859) return tile('ind'); // Rauch über Industrie
  if (t <= 883) return tile('burnt', part('fire', h & 3)); // Explosionen
  if (t <= 947) return tile('civic'); // Kraftwerksrauch, Fußballspiel
  if (t <= 951) return tile('water');
  if (t <= 955) return tile('civic');
  if (t <= 1018) return center ? tile('res', building('church')) : tile('res');
  return tile('grass');
}
