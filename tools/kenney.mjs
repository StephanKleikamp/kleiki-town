// SPDX-License-Identifier: GPL-3.0-or-later
// Packt ausgewählte Gebäude aus den Kenney-Paketen (CC0) in eine kleine Datei.
//   node tools/kenney.mjs <suburban> <commercial> <industrial>
// Jedes Argument ist der entpackte Ordner des Pakets (https://kenney.nl/assets/city-kit-…).
import { mkdirSync, writeFileSync } from 'node:fs';
import { normalY, readPng, readTriangles } from './glb.mjs';

const [suburban, commercial, industrial] = process.argv.slice(2);
if (!industrial) throw new Error('Aufruf: node tools/kenney.mjs <suburban> <commercial> <industrial>');

const letters = (prefix, list) => Object.fromEntries([...list].map((l) => [`${prefix}-${l}`, `building-${l}`]));
const PACKS = [
  { dir: suburban, roofCell: '1,1', wallCell: '1,2', trimCell: '3,2', plasterCell: '7,2', models: Object.fromEntries([...'abcefhiklmos'].map((l) => [`haus-${l}`, `building-type-${l}`])) },
  {
    dir: commercial,
    wallCell: '1,2',
    trimCell: '3,2',
    models: {
      ...letters('laden', 'abcdefghiklm'),
      ...Object.fromEntries([...'abcde'].map((l) => [`turm-${l}`, `building-skyscraper-${l}`])),
    },
  },
  {
    dir: industrial,
    wallCell: '9,2',
    trimCell: '11,2',
    models: {
      ...letters('werk', 'abefghijkop'),
      'schlot-duenn': 'chimney-basic',
      'schlot-dick': 'chimney-medium',
      tank: 'detail-tank',
    },
  },
];

export const SCALE = 4000; // Modellkoordinate -> Int16
const header = { scale: SCALE, models: {} };
const chunks = [];
let at = 0;

for (const pack of PACKS) {
  for (const [name, file] of Object.entries(pack.models)) {
    const { triangles, texture } = readTriangles(`${pack.dir}/Models/GLB format/${file}.glb`);
    const png = readPng(texture);
    // Die Kamera schaut nie von unten.
    const visible = triangles.filter((t) => normalY(t.points) > -0.95);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const t of visible) {
      for (const p of t.points) {
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], p[k]);
          max[k] = Math.max(max[k], p[k]);
        }
      }
    }
    const origin = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    const count = visible.length * 3;
    const positions = new Int16Array(count * 3);
    const colors = new Uint8Array(count * 3);
    const flags = new Uint8Array(count); // 0 normal, 1 Fenster, 2 Dach, 3 Wand, 4 dunkle Teile, 5 Putz
    let i = 0;
    for (const t of visible) {
      const u = (t.uvs[0][0] + t.uvs[1][0] + t.uvs[2][0]) / 3;
      const v = (t.uvs[0][1] + t.uvs[1][1] + t.uvs[2][1]) / 3;
      const cell = `${Math.floor(u * 16)},${Math.floor(v * 4)}`;
      const [r, g, b] = png.at(u, v);
      let flag = 0;
      if (b > 150 && b - r > 50 && g >= r - 10) flag = 1;
      else if (cell === pack.roofCell) flag = 2;
      else if (cell === pack.wallCell) flag = 3;
      else if (cell === pack.trimCell) flag = 4;
      else if (cell === pack.plasterCell) flag = 5;
      for (let k = 0; k < 3; k++, i++) {
        for (let a = 0; a < 3; a++) positions[i * 3 + a] = Math.round((t.points[k][a] - origin[a]) * SCALE);
        colors.set(png.at(...t.uvs[k]), i * 3);
        flags[i] = flag;
      }
    }
    const bytes = Buffer.concat([Buffer.from(positions.buffer), Buffer.from(colors.buffer), Buffer.from(flags.buffer)]);
    const padded = bytes.length % 2 ? Buffer.concat([bytes, Buffer.alloc(1)]) : bytes;
    const size = max.map((value, k) => Math.round((value - min[k]) * 1000) / 1000);
    header.models[name] = { at, count, size };
    chunks.push(padded);
    at += padded.length;
  }
}

let text = JSON.stringify(header);
while ((4 + text.length) % 4) text += ' ';
const length = Buffer.alloc(4);
length.writeUInt32LE(text.length);
const out = Buffer.concat([length, Buffer.from(text), ...chunks]);
mkdirSync('public/models', { recursive: true });
writeFileSync('public/models/kenney.bin', out);
console.log(`${Object.keys(header.models).length} Modelle, ${(out.length / 1e6).toFixed(2)} MB`);
