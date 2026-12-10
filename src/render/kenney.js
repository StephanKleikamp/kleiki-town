// SPDX-License-Identifier: GPL-3.0-or-later
// Probeweise: Gebäude aus den Paketen von Kenney (CC0) statt der eigenen.
// Nur aktiv, wenn die Datei geladen wurde (Adresse mit ?haeuser=kenney).
// public/models/kenney.bin entsteht mit tools/kenney.mjs.
import * as THREE from 'three';
import { hash } from '../map/tiles.js';

let kit = null;

export function readKit(buffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  kit = { ...header, buffer, start: 4 + length };
}

export async function loadKit(url = '/models/kenney.bin') {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Häuser nicht geladen (${response.status})`);
  readKit(await response.arrayBuffer());
}

/** Drei Spielarten je Gebäudeart, damit Nachbarn nicht gleich aussehen. */
export function variantKey(model, x, y) {
  return kit && /^(house|res|com|ind):/.test(model) ? `${model}~${hash(x, y) % 3}` : model;
}

// So sehen Dach und Wand in der Farbtafel aus. Umgefärbt wird mit gleicher Schattierung.
const ROOF_BASE = new THREE.Color(0x57c286);
const WALL_BASE = new THREE.Color(0x676c84);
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
 * @param {object} at  x, z, turn; Größe entweder fit [Breite, Tiefe] oder height
 */
function place(s, name, { x = 0, z = 0, turn = 0, fit, height, roof, wall }) {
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
  const target = new THREE.Color();
  for (let i = 0; i < count; i++) {
    c.setRGB(colors[i * 3] / 255, colors[i * 3 + 1] / 255, colors[i * 3 + 2] / 255, THREE.SRGBColorSpace);
    const base = flags[i] === 2 && roof ? ROOF_BASE : flags[i] === 3 && wall ? WALL_BASE : null;
    if (base) {
      const shade = light(c) / light(base);
      c.copy(target.set(base === ROOF_BASE ? roof : wall)).multiplyScalar(shade);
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

const ROOFS = [0x9a6a50, 0xc0643f, 0xd94f33, 0x4a7fc4];
const HOME_WALLS = [0xa38c74, 0xc6ab86, 0xdcc49c, 0xeadbba];

/** Vier Plätze in den Ecken einer Zone, die oberen schauen nach Norden. */
const CORNERS = [[-0.68, -0.68, Math.PI], [0.68, -0.68, Math.PI], [-0.68, 0.68, 0], [0.68, 0.68, 0]];

function res(s, value, density, v, { tree }) {
  const roof = ROOFS[value];
  const wall = HOME_WALLS[value];
  if (density === 0) {
    CORNERS.forEach(([x, z, turn], i) => place(s, pick(HOUSES, v * 4 + value + i), { x, z, turn, fit: [1.05, 1.05], roof }));
    if (value > 1) for (const [x, z] of [[0, -0.75], [0, 0.75], [-1.1, 0]]) tree(s, x, z, 1.1);
  } else if (density === 1) {
    let i = 0;
    for (const z of [-0.66, 0.66]) {
      for (const x of [-0.9, 0, 0.9]) {
        place(s, pick(HOUSES, v * 5 + value + i++), { x, z, turn: z < 0 ? Math.PI : 0, fit: [0.86, 1.15], roof });
      }
    }
    if (value > 1) for (const x of [-0.45, 0.45]) tree(s, x, 0, 1.0);
  } else if (density === 2) {
    CORNERS.forEach(([x, z, turn], i) => place(s, pick(BLOCKS, v * 3 + value + i), { x, z, turn, fit: [1.18, 1.18], wall }));
  } else {
    place(s, pick(['turm-a', 'turm-e', 'turm-a'], v), { x: -0.65, z: -0.62, fit: [1.2, 1.2], wall });
    place(s, pick(['turm-e', 'turm-a', 'laden-m'], v), { x: 0.66, z: 0.62, fit: [1.05, 1.05], wall });
    place(s, pick(BLOCKS, v + value), { x: 0.68, z: -0.68, turn: Math.PI, fit: [1.12, 1.12], wall });
    place(s, pick(BLOCKS, v + value + 3), { x: -0.68, z: 0.68, fit: [1.12, 1.12], wall });
  }
}

function com(s, value, density, v, { cars }) {
  s.box(0xb7bcc4, 2.75, 0.025, 2.75);
  if (density === 0) {
    place(s, pick(['laden-e', 'laden-k', 'laden-e'], v), { z: -0.62, fit: [2.4, 1.3] });
    place(s, pick(['laden-c', 'laden-a', 'laden-d'], v), { x: -0.7, z: 0.7, fit: [1.0, 1.0] });
    for (const x of [0.25, 0.75]) s.box(cars[(value + v + (x > 0.5 ? 2 : 0)) % cars.length], 0.22, 0.12, 0.38, x, 0.02, 0.75);
  } else if (density === 1) {
    place(s, pick(BLOCKS, v), { x: -0.68, z: -0.68, turn: Math.PI, fit: [1.15, 1.15] });
    place(s, pick(BLOCKS, v + 2), { x: 0.68, z: -0.68, turn: Math.PI, fit: [1.15, 1.15] });
    place(s, pick(['laden-e', 'laden-k', 'laden-e'], v), { z: 0.7, fit: [2.4, 1.2] });
  } else if (density === 2) {
    CORNERS.forEach(([x, z, turn], i) => place(s, pick(OFFICES, v + value + i), { x, z, turn, fit: [1.2, 1.2] }));
  } else if (density === 3) {
    place(s, pick(['laden-l', 'turm-a', 'laden-m'], v), { x: -0.58, z: -0.58, fit: [1.45, 1.45] });
    place(s, pick(['laden-m', 'laden-l', 'turm-e'], v), { x: 0.68, z: 0.62, fit: [1.15, 1.15] });
    place(s, pick(OFFICES, v + value), { x: 0.72, z: -0.7, turn: Math.PI, fit: [1.05, 1.05] });
    place(s, pick(BLOCKS, v + value), { x: -0.7, z: 0.72, fit: [1.05, 1.05] });
  } else {
    place(s, pick(['turm-d', 'turm-b', 'turm-c'], v), { x: -0.58, z: -0.58, fit: [1.2, 1.2] });
    place(s, pick(['turm-b', 'turm-c', 'turm-d'], v), { x: 0.66, z: 0.62, fit: [1.05, 1.05] });
    place(s, pick(['turm-e', 'turm-a', 'turm-e'], v), { x: 0.72, z: -0.7, fit: [0.95, 0.95] });
    place(s, pick(OFFICES, v + value), { x: -0.7, z: 0.72, fit: [1.05, 1.05] });
  }
}

function ind(s, value, density, v) {
  s.box(0xa8a08e, 2.75, 0.025, 2.75);
  // Die Schornsteine stehen dort, wo effects.js den Rauch aufsteigen lässt.
  place(s, 'schlot-duenn', { x: 0.75, z: -0.85, height: 1.15 + density * 0.2 });
  if (density > 2) place(s, 'schlot-dick', { x: 1.05, z: -0.35, height: 1.95 });
  const back = { x: -0.55, z: -0.6, turn: Math.PI, fit: [1.55, 1.35] };
  const front = { x: 0.55, z: 0.65, fit: [1.4, 1.2] };
  if (density === 0) {
    place(s, pick(SMALL_WORKS, v * 2 + value), back);
    place(s, pick(SMALL_WORKS, v * 2 + value + 1), front);
  } else {
    place(s, pick(BIG_WORKS, v + density + value), back);
    place(s, pick(BIG_WORKS, v + density + value + 2), front);
    place(s, pick(SMALL_WORKS, v + density), { x: -0.8, z: 0.72, fit: [0.9, 1.05] });
  }
  if (density > 1) place(s, 'tank', { x: 0.1, z: 0.02, fit: [0.65, 0.4] });
}

/** @returns {boolean} false, wenn das eigene Modell gebaut werden soll */
export function kitModel(s, name, args, variant, helpers) {
  if (!kit) return false;
  if (name === 'house') {
    place(s, pick(HOUSES, args[0] * 3 + variant), { fit: [0.82, 0.82], roof: ROOFS[args[0]] });
  } else if (name === 'res') res(s, args[0], args[1], variant, helpers);
  else if (name === 'com') com(s, args[0], args[1], variant, helpers);
  else if (name === 'ind') ind(s, args[0], args[1], variant);
  else return false;
  return true;
}
