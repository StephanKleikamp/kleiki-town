// SPDX-License-Identifier: GPL-3.0-or-later
// Rauch, Dampf, Funken und Explosionen als kleine Klötze, die wachsen und vergehen.
import * as THREE from 'three';
import { TILE_MASK, WORLD_H } from '../engine/engine.js';
import { ZONEBIT } from '../map/tiles.js';
import { tileCenter } from './cityView.js';

const PWRBIT = 0x8000;
const MAX_SMOKE = 700;
const MAX_SPARKS = 250;

// Wolken je Sekunde, Lebensdauer, Größe, Farbe, Auftrieb
const KINDS = {
  chimney: { rate: 1.1, life: 3.2, size: 0.17, color: 0xd5d8dc, rise: 0.55 },
  soot: { rate: 2.2, life: 3.8, size: 0.28, color: 0x6e6a68, rise: 0.65 },
  steam: { rate: 2.0, life: 3.5, size: 0.4, color: 0xffffff, rise: 0.6 },
  fire: { rate: 1.6, life: 2.6, size: 0.25, color: 0x4a4440, rise: 0.9 },
};

/** Wo auf der Karte raucht es? */
export function findEmitters(map) {
  const emitters = [];
  for (let i = 0; i < map.length; i++) {
    const t = map[i] & TILE_MASK;
    const burning = (t >= 56 && t <= 63) || (t >= 860 && t <= 883);
    const working = map[i] & ZONEBIT && map[i] & PWRBIT && t >= 625 && t <= 826;
    if (!burning && !working) continue;
    const [x, z] = tileCenter(Math.floor(i / WORLD_H), i % WORLD_H);
    const add = (kind, dx = 0, y = 0.5, dz = 0) => emitters.push({ kind, x: x + dx, y, z: z + dz });
    if (burning) {
      add('fire');
    } else if (t <= 692) {
      const density = Math.min(7, Math.floor((t - 625) / 9)) % 4;
      add('chimney', 0.75, 1.15 + density * 0.2, -0.85);
      if (density > 2) add('chimney', 1.05, 1.95, -0.35);
    } else if (t >= 745 && t <= 760) {
      for (const dz of [-0.65, 0.25]) add('soot', 1.7, 2.75, dz);
    } else if (t >= 811) {
      for (const dx of [-0.45, 1.35]) add('steam', dx, 2.1, -0.25);
    }
  }
  return emitters;
}

function cloud(parent, material, max) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), material, max);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.setColorAt(0, new THREE.Color());
  parent.add(mesh);
  return { mesh, max, particles: [] };
}

export function createEffects() {
  const group = new THREE.Group();
  const smoke = cloud(group, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), MAX_SMOKE);
  const sparks = cloud(group, new THREE.MeshBasicMaterial(), MAX_SPARKS);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  let emitters = [];
  let share = 1; // Bei sehr vielen Schornsteinen raucht jeder etwas weniger.

  function spawn(into, particle) {
    if (into.particles.length < into.max) into.particles.push({ age: 0, ...particle });
  }

  function puff({ kind, x, y, z }) {
    const k = KINDS[kind];
    spawn(smoke, {
      x: x + (Math.random() - 0.5) * 0.15, y, z: z + (Math.random() - 0.5) * 0.15,
      vx: 0.18 + Math.random() * 0.12, vy: k.rise * (0.8 + Math.random() * 0.4), vz: (Math.random() - 0.5) * 0.12,
      life: k.life * (0.7 + Math.random() * 0.6), size: k.size, color: k.color, gravity: 0,
    });
  }

  function spark(x, y, z, force) {
    const a = Math.random() * Math.PI * 2;
    const out = Math.random() * force;
    spawn(sparks, {
      x, y, z, vx: Math.cos(a) * out, vy: 0.6 + Math.random() * force * 1.4, vz: Math.sin(a) * out,
      life: 0.5 + Math.random() * 0.7, size: 0.07 + Math.random() * 0.09,
      color: Math.random() < 0.5 ? 0xffb21f : 0xff5a1f, gravity: 3.5,
    });
  }

  function move(system, dt) {
    const alive = system.particles.filter((p) => (p.age += dt) < p.life);
    system.particles = alive;
    alive.forEach((p, i) => {
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const a = p.age / p.life;
      // wachsen und am Ende zusammenschrumpfen
      const size = p.size * (0.5 + a) * Math.min(1, (1 - a) * 3);
      matrix.makeScale(size, size, size).setPosition(p.x, p.y, p.z);
      system.mesh.setMatrixAt(i, matrix);
      system.mesh.setColorAt(i, color.set(p.color));
    });
    system.mesh.count = alive.length;
    system.mesh.instanceMatrix.needsUpdate = true;
    system.mesh.instanceColor.needsUpdate = true;
  }

  return {
    group,

    scan(map) {
      emitters = findEmitters(map);
      const wanted = emitters.reduce((sum, e) => sum + KINDS[e.kind].rate * KINDS[e.kind].life, 0);
      share = Math.min(1, (MAX_SMOKE * 0.85) / (wanted || 1));
    },

    burst(x, z) {
      for (let i = 0; i < 40; i++) spark(x, 0.4, z, 2.2);
      for (let i = 0; i < 12; i++) puff({ kind: 'fire', x: x + Math.random() - 0.5, y: 0.3 + Math.random(), z: z + Math.random() - 0.5 });
    },

    /** @param {number} dt  Sekunden, bei Pause 0 */
    update(dt) {
      if (!dt) return;
      for (const emitter of emitters) {
        if (Math.random() < KINDS[emitter.kind].rate * share * dt) puff(emitter);
        if (emitter.kind === 'fire' && Math.random() < 1.5 * share * dt) spark(emitter.x, 0.4, emitter.z, 0.5);
      }
      move(smoke, dt);
      move(sparks, dt);
    },

    clear() {
      emitters = [];
      for (const system of [smoke, sparks]) {
        system.particles = [];
        system.mesh.count = 0;
      }
    },

    count: () => smoke.particles.length + sparks.particles.length,
  };
}
