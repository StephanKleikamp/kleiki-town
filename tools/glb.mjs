// SPDX-License-Identifier: GPL-3.0-or-later
// Liest die Kenney-Modelle (GLB mit einer gemeinsamen Farbtafel) als Liste von Dreiecken.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';

/** Nur was die Farbtafeln brauchen: 8 Bit, Palette, RGB oder RGBA, ohne Interlacing. */
export function readPng(file) {
  const b = readFileSync(file);
  let at = 8;
  let width, height, type, palette;
  const data = [];
  while (at < b.length) {
    const length = b.readUInt32BE(at);
    const name = b.toString('ascii', at + 4, at + 8);
    const body = b.subarray(at + 8, at + 8 + length);
    if (name === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[12] !== 0) throw new Error(`PNG-Format nicht unterstützt: ${file}`);
      type = body[9];
    }
    if (name === 'PLTE') palette = body;
    if (name === 'IDAT') data.push(body);
    at += length + 12;
  }
  const channels = { 2: 3, 3: 1, 6: 4 }[type];
  if (!channels) throw new Error(`PNG-Farbtyp ${type} nicht unterstützt`);
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x];
      const left = x >= channels ? pixels[y * stride + x - channels] : 0;
      const up = y ? pixels[(y - 1) * stride + x] : 0;
      const corner = y && x >= channels ? pixels[(y - 1) * stride + x - channels] : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [a, c, d] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        add = a <= c && a <= d ? left : c <= d ? up : corner;
      }
      pixels[y * stride + x] = (value + add) & 255;
    }
  }
  return {
    width,
    height,
    at(u, v) {
      const x = Math.min(width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * width)));
      const y = Math.min(height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * height)));
      const i = y * stride + x * channels;
      if (type === 3) return [...palette.subarray(pixels[i] * 3, pixels[i] * 3 + 3)];
      return [pixels[i], pixels[i + 1], pixels[i + 2]];
    },
  };
}

const SIZES = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3 };

/** @returns {{points: number[][], uvs: number[][]}[]} Dreiecke in Modellkoordinaten */
export function readTriangles(file) {
  const b = readFileSync(file);
  const jsonLength = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + jsonLength));
  const bin = b.subarray(20 + jsonLength + 8);

  const read = (index) => {
    const a = j.accessors[index];
    const view = j.bufferViews[a.bufferView];
    const size = SIZES[a.componentType];
    const parts = PARTS[a.type];
    const stride = view.byteStride || size * parts;
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: parts }, (_, k) => {
      const at = start + i * stride + k * size;
      if (a.componentType === 5126) return bin.readFloatLE(at);
      const value = size === 1 ? bin.readUInt8(at) : size === 2 ? bin.readUInt16LE(at) : bin.readUInt32LE(at);
      return a.normalized ? value / (2 ** (size * 8) - 1) : value;
    }));
  };

  const triangles = [];
  const walk = (index, parent) => {
    const node = j.nodes[index];
    const local = new THREE.Matrix4();
    if (node.matrix) local.fromArray(node.matrix);
    else local.compose(
      new THREE.Vector3(...(node.translation ?? [0, 0, 0])),
      new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
      new THREE.Vector3(...(node.scale ?? [1, 1, 1])),
    );
    const world = parent.clone().multiply(local);
    const mirrored = world.determinant() < 0;
    if (node.mesh !== undefined) {
      for (const p of j.meshes[node.mesh].primitives) {
        const positions = read(p.attributes.POSITION).map((v) => new THREE.Vector3(...v).applyMatrix4(world).toArray());
        const uvs = read(p.attributes.TEXCOORD_0);
        const indices = read(p.indices).map((v) => v[0]);
        for (let i = 0; i < indices.length; i += 3) {
          const corner = mirrored ? [indices[i], indices[i + 2], indices[i + 1]] : indices.slice(i, i + 3);
          triangles.push({ points: corner.map((c) => positions[c]), uvs: corner.map((c) => uvs[c]) });
        }
      }
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of j.scenes[j.scene ?? 0].nodes) walk(root, new THREE.Matrix4());
  const texture = j.images?.[0]?.uri ?? 'Textures/colormap.png';
  return { triangles, texture: join(dirname(file), texture) };
}

export function normalY([a, b, c]) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return n[1] / (Math.hypot(...n) || 1);
}
