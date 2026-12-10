// SPDX-License-Identifier: GPL-3.0-or-later
// Die Gebäude aus den Paketen von Kenney (CC0). Sie sind der Standard; in den
// Einstellungen lässt sich auf die selbst gebauten aus models.js ("klassisch")
// zurückschalten. Die bleiben auch, wenn die Datei nicht geladen werden kann.
// public/models/kenney.bin entsteht mit tools/kenney.mjs.
import * as THREE from 'three';
import { hash } from '../map/tiles.js';

let kit = null;
let wanted = true;

/** Neue (true) oder klassische Gebäude. Danach muss CityView.reset() laufen. */
export function useKit(on) {
  wanted = on;
}

const active = () => wanted && kit !== null;

export function readKit(buffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  kit = { ...header, buffer, start: 4 + length };
}

export async function loadKit(url = '/models/kenney.bin') {
  if (kit) return;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Häuser nicht geladen (${response.status})`);
  readKit(await response.arrayBuffer());
}

/** Drei Spielarten je Gebäudeart, damit Nachbarn nicht gleich aussehen. */
export function variantKey(model, x, y) {
  return active() && /^(house|res|com|ind):/.test(model) ? `${model}~${hash(x, y) % 3}` : model;
}

// So sehen Dach, Wand und dunkle Teile in der Farbtafel aus (Kennzeichen aus
// tools/kenney.mjs). Umgefärbt wird mit gleicher Schattierung.
const BASES = {
  roof: { flag: 2, color: new THREE.Color(0x57c286) },
  wall: { flag: 3, color: new THREE.Color(0x676c84) },
  trim: { flag: 4, color: new THREE.Color(0x434553) },
  plaster: { flag: 5, color: new THREE.Color(0xe6e6ef) }, // helle Hauswände
};
const light = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/**
 * Beide Dreiecke einer Scheibe sollen nachts gemeinsam leuchten. Sie teilen
 * sich die Diagonale, also ihre längste Kante: Deren Mitte ist der Schlüssel.
 */
function windowLamp(positions, first) {
  const corner = (k) => [0, 1, 2].map((a) => positions[(first + k) * 3 + a]);
  const edges = [[0, 1], [1, 2], [2, 0]].map(([from, to]) => {
    const a = corner(from);
    const b = corner(to);
    return { length: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), middle: a.map((v, k) => Math.round((v + b[k]) / 80)) };
  });
  const [x, y, z] = edges.sort((a, b) => b.length - a.length)[0].middle;
  return 0.05 + (hash(x * 31 + z, y) % 90) / 100;
}

/**
 * Stellt ein Modell in den Baukasten.
 * @param {object} at  x, z, turn; Größe entweder fit [Breite, Tiefe] oder height;
 *   paint { roof, wall, trim, plaster } färbt einzelne Teile um
 */
function place(s, name, { x = 0, z = 0, turn = 0, fit, height, paint = {} }) {
  const model = kit.models[name];
  const { count } = model;
  const from = kit.start + model.at;
  const positions = new Int16Array(kit.buffer, from, count * 3);
  const colors = new Uint8Array(kit.buffer, from + count * 6, count * 3);
  const flags = new Uint8Array(kit.buffer, from + count * 9, count);
  const [w, h, d] = model.size;
  const sideways = Math.abs(Math.sin(turn)) > 0.5;
  const scale = height ? height / h : Math.min(fit[0] / (sideways ? d : w), fit[1] / (sideways ? w : d));

  const position = Float32Array.from(positions, (v) => (v / kit.scale) * scale);
  const color = new Float32Array(count * 3);
  const lamp = new Float32Array(count);
  const c = new THREE.Color();
  const repaint = [];
  for (const [part, hex] of Object.entries(paint)) {
    const { flag, color: base } = BASES[part];
    repaint[flag] = { base: light(base), target: new THREE.Color(hex) };
  }
  for (let i = 0; i < count; i++) {
    c.setRGB(colors[i * 3] / 255, colors[i * 3 + 1] / 255, colors[i * 3 + 2] / 255, THREE.SRGBColorSpace);
    const other = repaint[flags[i]];
    if (other) {
      const shade = Math.min(1.35, light(c) / other.base);
      c.copy(other.target).multiplyScalar(shade);
    }
    c.toArray(color, i * 3);
    if (flags[i] === 1) lamp[i] = windowLamp(positions, i - (i % 3));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('lamp', new THREE.BufferAttribute(lamp, 1));
  if (turn) geometry.rotateY(turn);
  geometry.translate(x, 0, z);
  s.parts.push(geometry);
}

const names = (prefix, letters) => [...letters].map((l) => `${prefix}-${l}`);
const HOUSES = names('haus', 'abcefhiklmos');
const BLOCKS = names('laden', 'abdhcfg');
const OFFICES = names('laden', 'fgik');
const SMALL_WORKS = names('werk', 'hkijpo');
const BIG_WORKS = names('werk', 'abefg');
const pick = (list, i) => list[i % list.length];

// Die Dachfarbe zeigt wie bisher den Bodenwert, die Wände sorgen für Abwechslung.
const ROOFS = [0x9a6a50, 0xc0643f, 0xd94f33, 0x3f7fd0];
const HOUSE_WALLS = [0xffefc4, 0xfbfaf4, 0xffd873, 0xf7ab8a, 0xb4d8f7, 0xbfe8bf];
const HOUSE_FRAMES = { wall: 0xa58a78, trim: 0x8a6250 };
// Wohnblöcke warm, Gewerbe in Türkis und Blau, damit man beides auseinanderhält.
const HOMES = [
  { wall: 0xe8906a, trim: 0x8f4f3c },
  { wall: 0xf3d089, trim: 0x9a6b3f },
  { wall: 0xfff0d2, trim: 0xb0644a },
  { wall: 0xf7b9a0, trim: 0x7d5560 },
];
const GLASSY = [
  { wall: 0x45c0cf, trim: 0x1f6f86 },
  { wall: 0x5aa2ee, trim: 0x2b5597 },
  { wall: 0x8fe3e0, trim: 0x2f8f96 },
  { wall: 0xeef4f8, trim: 0x3d82ad },
];
const SHOPS = [
  { wall: 0xff8a66, trim: 0xa8442f },
  { wall: 0xffd152, trim: 0xa36f1f },
  { wall: 0x4fd0b4, trim: 0x23786a },
  { wall: 0xb493ee, trim: 0x634a9e },
];
const WORKS = [
  { wall: 0xd6a878, trim: 0x93583c }, // wenig wert: Backstein und Rost
  { wall: 0xe6edf2, trim: 0x5e99c8 }, // mehr wert: hell mit blauen Dächern
];

/** Vier Plätze in den Ecken einer Zone, die oberen schauen nach Norden. */
const CORNERS = [[-0.68, -0.68, Math.PI], [0.68, -0.68, Math.PI], [-0.68, 0.68, 0], [0.68, 0.68, 0]];

function home(s, i, value, at) {
  const paint = { ...HOUSE_FRAMES, roof: ROOFS[value], plaster: pick(HOUSE_WALLS, i) };
  place(s, pick(HOUSES, i), { ...at, paint });
}

function res(s, value, density, v, { tree }) {
  const flats = (i) => pick(HOMES, value + v + i);
  if (density === 0) {
    CORNERS.forEach(([x, z, turn], i) => home(s, v * 4 + value + i, value, { x, z, turn, fit: [1.05, 1.05] }));
    if (value > 1) for (const [x, z] of [[0, -0.75], [0, 0.75], [-1.1, 0]]) tree(s, x, z, 1.1);
  } else if (density === 1) {
    let i = 0;
    for (const z of [-0.66, 0.66]) {
      for (const x of [-0.9, 0, 0.9]) {
        home(s, v * 5 + value + i++, value, { x, z, turn: z < 0 ? Math.PI : 0, fit: [0.86, 1.15] });
      }
    }
    if (value > 1) for (const x of [-0.45, 0.45]) tree(s, x, 0, 1.0);
  } else if (density === 2) {
    CORNERS.forEach(([x, z, turn], i) => place(s, pick(BLOCKS, v * 3 + value + i), { x, z, turn, fit: [1.18, 1.18], paint: flats(i) }));
  } else {
    place(s, pick(['turm-a', 'turm-e', 'turm-a'], v), { x: -0.65, z: -0.62, fit: [1.2, 1.2], paint: flats(0) });
    place(s, pick(['turm-e', 'turm-a', 'laden-m'], v), { x: 0.66, z: 0.62, fit: [1.05, 1.05], paint: flats(1) });
    place(s, pick(BLOCKS, v + value), { x: 0.68, z: -0.68, turn: Math.PI, fit: [1.12, 1.12], paint: flats(2) });
    place(s, pick(BLOCKS, v + value + 3), { x: -0.68, z: 0.68, fit: [1.12, 1.12], paint: flats(3) });
  }
}

function com(s, value, density, v, { cars }) {
  s.box(0xb7bcc4, 2.75, 0.025, 2.75);
  const glass = (i) => pick(GLASSY, value + v + i);
  const shop = (i) => pick(SHOPS, value + v + i);
  if (density === 0) {
    place(s, pick(['laden-e', 'laden-k', 'laden-e'], v), { z: -0.62, fit: [2.4, 1.3], paint: shop(0) });
    place(s, pick(['laden-c', 'laden-a', 'laden-d'], v), { x: -0.7, z: 0.7, fit: [1.0, 1.0], paint: shop(1) });
    for (const x of [0.25, 0.75]) s.box(cars[(value + v + (x > 0.5 ? 2 : 0)) % cars.length], 0.22, 0.12, 0.38, x, 0.02, 0.75);
  } else if (density === 1) {
    place(s, pick(BLOCKS, v), { x: -0.68, z: -0.68, turn: Math.PI, fit: [1.15, 1.15], paint: shop(0) });
    place(s, pick(BLOCKS, v + 2), { x: 0.68, z: -0.68, turn: Math.PI, fit: [1.15, 1.15], paint: glass(1) });
    place(s, pick(['laden-e', 'laden-k', 'laden-e'], v), { z: 0.7, fit: [2.4, 1.2], paint: shop(2) });
  } else if (density === 2) {
    CORNERS.forEach(([x, z, turn], i) => place(s, pick(OFFICES, v + value + i), { x, z, turn, fit: [1.2, 1.2], paint: i === 3 ? shop(i) : glass(i) }));
  } else if (density === 3) {
    place(s, pick(['laden-l', 'turm-a', 'laden-m'], v), { x: -0.58, z: -0.58, fit: [1.45, 1.45], paint: glass(0) });
    place(s, pick(['laden-m', 'laden-l', 'turm-e'], v), { x: 0.68, z: 0.62, fit: [1.15, 1.15], paint: glass(1) });
    place(s, pick(OFFICES, v + value), { x: 0.72, z: -0.7, turn: Math.PI, fit: [1.05, 1.05], paint: glass(3) });
    place(s, pick(BLOCKS, v + value), { x: -0.7, z: 0.72, fit: [1.05, 1.05], paint: shop(2) });
  } else {
    place(s, pick(['turm-d', 'turm-b', 'turm-c'], v), { x: -0.58, z: -0.58, fit: [1.2, 1.2], paint: glass(0) });
    place(s, pick(['turm-b', 'turm-c', 'turm-d'], v), { x: 0.66, z: 0.62, fit: [1.05, 1.05], paint: glass(1) });
    place(s, pick(['turm-e', 'turm-a', 'turm-e'], v), { x: 0.72, z: -0.7, fit: [0.95, 0.95], paint: glass(3) });
    place(s, pick(OFFICES, v + value), { x: -0.7, z: 0.72, fit: [1.05, 1.05], paint: glass(2) });
  }
}

function ind(s, value, density, v) {
  s.box(0xa8a08e, 2.75, 0.025, 2.75);
  const paint = WORKS[value];
  // Die Schornsteine stehen dort, wo effects.js den Rauch aufsteigen lässt.
  place(s, 'schlot-duenn', { x: 0.75, z: -0.85, height: 1.15 + density * 0.2 });
  if (density > 2) place(s, 'schlot-dick', { x: 1.05, z: -0.35, height: 1.95 });
  const back = { x: -0.55, z: -0.6, turn: Math.PI, fit: [1.55, 1.35], paint };
  const front = { x: 0.55, z: 0.65, fit: [1.4, 1.2], paint };
  if (density === 0) {
    place(s, pick(SMALL_WORKS, v * 2 + value), back);
    place(s, pick(SMALL_WORKS, v * 2 + value + 1), front);
  } else {
    place(s, pick(BIG_WORKS, v + density + value), back);
    place(s, pick(BIG_WORKS, v + density + value + 2), front);
    place(s, pick(SMALL_WORKS, v + density), { x: -0.8, z: 0.72, fit: [0.9, 1.05], paint });
  }
  if (density > 1) place(s, 'tank', { x: 0.1, z: 0.02, fit: [0.65, 0.4] });
}

/** @returns {boolean} false, wenn das eigene Modell gebaut werden soll */
export function kitModel(s, name, args, variant, helpers) {
  if (!active()) return false;
  if (name === 'house') {
    home(s, args[0] * 3 + variant, args[0], { fit: [0.82, 0.82] });
  } else if (name === 'res') res(s, args[0], args[1], variant, helpers);
  else if (name === 'com') com(s, args[0], args[1], variant, helpers);
  else if (name === 'ind') ind(s, args[0], args[1], variant);
  else return false;
  return true;
}
