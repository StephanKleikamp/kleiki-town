// SPDX-License-Identifier: GPL-3.0-or-later
// Die Stadt als 3D-Objekte. update() vergleicht die Karte der Engine mit dem
// letzten Stand und baut nur geänderte Felder neu. Braucht keinen Renderer.
import * as THREE from 'three';
import { WORLD_H, WORLD_W } from '../engine/engine.js';
import { describeTile, hash, LOOK_MASK } from '../map/tiles.js';
import { variantKey } from './kenney.js';
import { createCityMaterial } from './material.js';
import { buildModel } from './models.js';
import { Pool } from './pool.js';
import { openBottom } from './shapes.js';

const GROUND = {
  grass: 0x8cc465,
  forest: 0x6faa55,
  park: 0x86cc6a,
  water: 0x3f93d6,
  shore: 0x57aede,
  flood: 0x6a9fc0,
  res: 0xa9d687,
  com: 0xa9c4e2,
  ind: 0xe0cd8e,
  civic: 0xc3c6bd,
  burnt: 0x8a7a68,
};
const WATER = new Set(['water', 'shore']);
const WATER_LEVEL = -0.2;
const DEPTH = 0.8; // Dicke der Bodenklötze

/** Feld (x, y) der Engine -> Mitte des Feldes in der Szene. */
export const tileCenter = (x, y) => [x - WORLD_W / 2 + 0.5, y - WORLD_H / 2 + 0.5];

export class CityView {
  group = new THREE.Group();
  pools = new Map();
  tiles = new Array(WORLD_W * WORLD_H); // je Feld: Liste der Exemplare
  looks = new Int32Array(WORLD_W * WORLD_H).fill(-1);
  grounds = new Array(WORLD_W * WORLD_H); // je Feld: Bodenart

  night = { value: 0 }; // 0 = Tag, 1 = Nacht, für die Fenster

  constructor() {
    this.material = createCityMaterial(this.night);
    this.glow = new THREE.MeshBasicMaterial({ vertexColors: true });

    this.ground = new THREE.InstancedMesh(
      openBottom(new THREE.BoxGeometry(1, DEPTH, 1)),
      new THREE.MeshLambertMaterial(),
      WORLD_W * WORLD_H,
    );
    this.ground.receiveShadow = true;
    this.ground.frustumCulled = false;
    this.group.add(this.ground);

    // Sockel unter der Karte
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_W + 0.6, 1.6, WORLD_H + 0.6),
      new THREE.MeshLambertMaterial({ color: 0x7d5f45 }),
    );
    base.position.y = -DEPTH - 0.8 - 0.02 + WATER_LEVEL;
    this.group.add(base);
  }

  /**
   * @param {Uint16Array} map  Karte der Engine, spaltenweise (x * WORLD_H + y)
   * @returns {number} Anzahl der neu gebauten Felder
   */
  update(map) {
    let changed = 0;
    for (let i = 0; i < this.looks.length; i++) {
      const look = map[i] & LOOK_MASK;
      if (look === this.looks[i]) continue;
      this.looks[i] = look;
      this.rebuild(i, look);
      changed++;
    }
    return changed;
  }

  /** Alle Aufbauten wegräumen, der nächste update() baut sie neu (anderes Aussehen). */
  reset() {
    for (const pool of this.pools.values()) {
      this.group.remove(pool.mesh);
      pool.mesh.dispose();
      pool.geometry.dispose();
    }
    this.pools.clear();
    this.tiles.fill(undefined);
    this.looks.fill(-1);
  }

  rebuild(i, look) {
    const x = Math.floor(i / WORLD_H);
    const y = i % WORLD_H;
    const [cx, cz] = tileCenter(x, y);
    const { ground, parts } = describeTile(look, x, y);

    // Der Boden wandert nur dann neu zur Grafikkarte, wenn er sich ändert.
    // Meist ändert sich nur der Verkehr darauf.
    if (this.grounds[i] !== ground) {
      this.grounds[i] = ground;
      const top = WATER.has(ground) ? WATER_LEVEL : 0;
      this.ground.setMatrixAt(i, matrix.makeTranslation(cx, top - DEPTH / 2, cz));
      // Leichte Helligkeitsschwankung, damit große Flächen nicht tot wirken.
      const shade = WATER.has(ground) ? 1 : 0.95 + (hash(x, y) % 100) / 1000;
      this.ground.setColorAt(i, color.set(GROUND[ground]).multiplyScalar(shade));
      this.ground.instanceMatrix.needsUpdate = true;
      this.ground.instanceColor.needsUpdate = true;
    }

    for (const handle of this.tiles[i] ?? []) handle.pool.remove(handle);
    this.tiles[i] = parts.map((part) => {
      const offset = part.offset ?? 0;
      matrix.makeRotationY((part.turn * Math.PI) / 2).setPosition(cx + offset, 0, cz + offset);
      return this.pool(variantKey(part.model, x, y)).add(matrix);
    });
  }

  pool(model) {
    let pool = this.pools.get(model);
    if (!pool) {
      // Straßen und Gleise liegen flach am Boden und werfen keinen Schatten.
      const castShadow = !/^(road|rail|fountain|fire)/.test(model);
      pool = new Pool(this.group, buildModel(model), model === 'fire' ? this.glow : this.material, castShadow);
      this.pools.set(model, pool);
    }
    return pool;
  }

  /** Feuer flackern lassen. */
  animate(seconds) {
    const fire = this.pools.get('fire');
    if (fire) fire.mesh.scale.y = 1 + Math.sin(seconds * 11) * 0.12 + Math.sin(seconds * 17) * 0.08;
  }

  /** Schwerpunkt der Bebauung in Szenenkoordinaten, für den Kamerastart. */
  cityCenter(map) {
    let sumX = 0;
    let sumZ = 0;
    let count = 0;
    for (let i = 0; i < map.length; i++) {
      const t = map[i] & 0x3ff;
      if (t < 64) continue; // Natur, Schutt, Feuer
      const [cx, cz] = tileCenter(Math.floor(i / WORLD_H), i % WORLD_H);
      sumX += cx;
      sumZ += cz;
      count++;
    }
    return count ? [sumX / count, sumZ / count] : [0, 0];
  }

  instanceCount() {
    let total = 0;
    for (const pool of this.pools.values()) total += pool.count;
    return total;
  }
}

const matrix = new THREE.Matrix4();
const color = new THREE.Color();
