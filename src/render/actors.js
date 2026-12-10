// SPDX-License-Identifier: GPL-3.0-or-later
// Die Figuren der Engine in 3D. Alle Modelle schauen nach Osten (+x).
import * as THREE from 'three';
import { WORLD_H, WORLD_W } from '../engine/engine.js';
import { SPRITES, spriteTile } from '../life/sprites.js';
import { Shapes } from './shapes.js';

const HEIGHT = { airplane: 6, helicopter: 4.5, ship: -0.2 };
const JUMP = 6; // Weiter gesprungen: sofort hinsetzen statt hinübergleiten.

function shapes(build) {
  const s = new Shapes();
  build(s);
  return s.build();
}

const MODELS = {
  train(s) {
    s.box(0x2f3238, 1.45, 0.07, 0.24, -0.1, 0.05, 0);
    s.box(0xc0392b, 0.62, 0.24, 0.34, 0.3, 0.12, 0);
    s.box(0xc0392b, 0.24, 0.4, 0.34, 0.02, 0.12, 0);
    s.window(0x9fd0f0, 0.25, 0.1, 0.36, 0.02, 0.36, 0);
    s.cylinder(0x2f3238, 0.06, 0.08, 0.2, 0.45, 0.36, 0);
    s.window(0xfff6c8, 0.02, 0.07, 0.12, 0.62, 0.2, 0, 2);
    s.box(0x3b6ea8, 0.62, 0.28, 0.32, -0.52, 0.12, 0);
    s.window(0x9fd0f0, 0.5, 0.09, 0.34, -0.52, 0.23, 0);
  },
  bus(s) {
    s.box(0xf2b01e, 0.68, 0.26, 0.3, 0, 0.08, 0);
    s.window(0x3a4a5c, 0.58, 0.1, 0.32, -0.02, 0.2, 0);
    for (const x of [-0.22, 0.22]) s.box(0x23252a, 0.13, 0.08, 0.33, x, 0.02, 0);
  },
  ship(s) {
    s.box(0x8c2f2a, 1.7, 0.24, 0.6, 0, 0, 0);
    s.box(0x8c2f2a, 0.42, 0.24, 0.42, 0.85, 0, 0, Math.PI / 4);
    s.box(0x2f3238, 1.75, 0.07, 0.64, 0, 0.24, 0);
    s.box(0xf2f2ee, 0.42, 0.34, 0.46, -0.55, 0.31, 0);
    s.window(0x35516b, 0.44, 0.1, 0.48, -0.55, 0.48, 0);
    s.cylinder(0xcc4433, 0.09, 0.09, 0.26, -0.6, 0.65, 0);
    [0x3d7fe0, 0xf2c230, 0x46a860].forEach((hex, i) => s.box(hex, 0.3, 0.2, 0.44, -0.08 + i * 0.34, 0.31, 0));
  },
  airplane(s) {
    const body = new THREE.CylinderGeometry(0.17, 0.17, 1.5, 10);
    body.rotateZ(Math.PI / 2);
    s.add(body, 0xf2f2ee);
    const nose = new THREE.ConeGeometry(0.17, 0.34, 10);
    nose.rotateZ(-Math.PI / 2);
    nose.translate(0.92, 0, 0);
    s.add(nose, 0xcc4433);
    s.box(0xd8dde4, 0.42, 0.05, 2.0, 0.05, -0.03, 0);
    s.box(0xd8dde4, 0.22, 0.04, 0.75, -0.66, 0.02, 0);
    s.box(0xcc4433, 0.26, 0.4, 0.05, -0.68, 0.08, 0);
    s.window(0x35516b, 0.9, 0.06, 0.35, 0.1, 0.05, 0);
    for (const z of [-1.0, 1.0]) s.window(z < 0 ? 0xff3030 : 0x30ff60, 0.07, 0.07, 0.07, 0.05, -0.03, z, 2);
  },
  helicopter(s) {
    s.box(0x2b6fd0, 0.62, 0.34, 0.38, 0.05, -0.17, 0);
    s.window(0xa8dcf5, 0.2, 0.22, 0.4, 0.3, -0.08, 0);
    s.box(0x2b6fd0, 0.65, 0.09, 0.09, -0.55, -0.02, 0);
    s.box(0xf2f2ee, 0.12, 0.28, 0.04, -0.86, -0.04, 0);
    s.cylinder(0x2f3238, 0.03, 0.03, 0.14, 0.05, 0.17, 0, 6);
    for (const z of [-0.2, 0.2]) s.box(0x2f3238, 0.7, 0.03, 0.04, 0.05, -0.3, z);
  },
  rotor(s) {
    s.box(0x23252a, 1.7, 0.02, 0.08);
    s.box(0x23252a, 0.08, 0.02, 1.7);
  },
  monsterBody(s) {
    const skin = 0x4f9e5a;
    const back = 0xf08a2c;
    s.box(skin, 0.85, 1.15, 0.85, 0, 0.75, 0);
    s.box(0xb9d98a, 0.1, 0.85, 0.6, 0.42, 0.85, 0);
    s.box(skin, 0.72, 0.58, 0.68, 0.25, 1.9, 0);
    s.box(skin, 0.4, 0.24, 0.52, 0.74, 1.95, 0);
    s.box(0x7a2020, 0.34, 0.08, 0.46, 0.72, 1.87, 0);
    for (const z of [-0.2, 0.2]) {
      s.window(0xffe23a, 0.06, 0.13, 0.14, 0.61, 2.24, z, 2);
      s.box(skin, 0.42, 0.14, 0.16, 0.55, 1.35, z * 2.7);
      s.cone(0xf2f2ee, 0.05, 0.12, 0.9, 1.83, z, 4);
    }
    for (let i = 0; i < 3; i++) s.cone(back, 0.2, 0.34, -0.5, 1.0 + i * 0.42, 0, 4);
    for (let i = 0; i < 3; i++) s.cone(back, 0.13, 0.24, -0.05 + i * 0.24, 2.48, 0, 4);
    for (let i = 0; i < 4; i++) {
      const size = 0.55 - i * 0.11;
      s.box(skin, 0.42, size, size, -0.6 - i * 0.36, 0.75 - i * 0.17, 0);
    }
  },
  monsterLeg(s) {
    s.box(0x438a4d, 0.34, 0.75, 0.3, 0, -0.75, 0);
    s.box(0x438a4d, 0.5, 0.17, 0.34, 0.12, -0.75, 0);
  },
};

export function createActors(material, effects) {
  const group = new THREE.Group();
  const geometries = {};
  const geometry = (name) => (geometries[name] ??= shapes(MODELS[name]));
  const part = (name) => new THREE.Mesh(geometry(name), material);

  const funnel = new THREE.MeshLambertMaterial({ color: 0xc9ccd4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const debris = new THREE.MeshLambertMaterial({ color: 0x6b5a48 });
  const shade = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
  const disc = new THREE.CircleGeometry(0.55, 16).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: 10 }, (_, i) => new THREE.CylinderGeometry(0.32 + i * 0.15, 0.17 + i * 0.15, 0.55, 12, 1, true));
  const chip = new THREE.BoxGeometry(0.16, 0.12, 0.16);

  /** @returns {{object: THREE.Object3D, animate?: (time: number) => void}} */
  function make(name) {
    const object = new THREE.Group();
    if (name === 'tornado') {
      const levels = rings.map((ring, i) => {
        const mesh = new THREE.Mesh(ring, funnel);
        mesh.position.y = 0.3 + i * 0.48;
        object.add(mesh);
        return mesh;
      });
      const chips = Array.from({ length: 14 }, () => object.add(new THREE.Mesh(chip, debris)).children.at(-1));
      const animate = (time) => {
        levels.forEach((mesh, i) => {
          mesh.position.x = Math.sin(time * 4 + i * 0.7) * 0.04 * i;
          mesh.position.z = Math.cos(time * 3.3 + i * 0.7) * 0.04 * i;
          mesh.rotation.y = time * (9 - i * 0.5);
        });
        chips.forEach((c, i) => {
          const a = time * (3.5 + (i % 3)) + i * 1.7;
          const height = (i * 0.37 + time * 0.8) % 3.5;
          const radius = 0.5 + height * 0.35;
          c.position.set(Math.cos(a) * radius, 0.2 + height, Math.sin(a) * radius);
          c.rotation.set(a, a * 1.3, 0);
        });
      };
      animate(0);
      return { object, animate };
    }
    if (name === 'monster') {
      const body = part('monsterBody');
      const legs = [-0.26, 0.26].map((z) => {
        const leg = part('monsterLeg');
        leg.position.set(0, 0.75, z);
        return leg;
      });
      const figure = new THREE.Group();
      figure.add(body, ...legs);
      figure.scale.setScalar(1.35);
      object.add(figure);
      return {
        object,
        animate(time) {
          const stride = Math.sin(time * 5);
          legs[0].rotation.z = stride * 0.45;
          legs[1].rotation.z = -stride * 0.45;
          figure.position.y = Math.abs(Math.cos(time * 5)) * 0.12;
          figure.rotation.x = stride * 0.05;
        },
      };
    }
    object.add(part(name));
    if (HEIGHT[name] > 0) {
      const shadow = new THREE.Mesh(disc, shade);
      shadow.position.y = 0.05 - HEIGHT[name];
      object.add(shadow);
    }
    if (name !== 'helicopter') return { object };
    const rotor = part('rotor');
    rotor.position.y = 0.33;
    object.add(rotor);
    return { object, animate: (time) => (rotor.rotation.y = time * 22) };
  }

  const active = new Map(); // Kennung der Engine -> Figur
  let time = 0;

  return {
    group,

    /**
     * @param {object[]} sprites  engine.sprites()
     * @param {number} dt    Sekunden seit dem letzten Bild
     * @param {number} step  dasselbe, bei Pause 0
     */
    update(sprites, dt, step) {
      time += step;
      const seen = new Set();
      for (const sprite of sprites) {
        const info = SPRITES[sprite.type];
        if (!info) continue;
        const { name } = info;
        const [u, v] = spriteTile(sprite);
        const x = u - WORLD_W / 2;
        const z = v - WORLD_H / 2;
        seen.add(sprite.id);
        let actor = active.get(sprite.id);
        if (actor && actor.name !== name) {
          group.remove(actor.object);
          actor = null;
        }
        if (!actor) {
          if (name === 'explosion') {
            effects.burst(x, z);
            actor = { name, object: new THREE.Group() };
          } else {
            actor = { name, ...make(name), heading: 0, angle: 0 };
          }
          Object.assign(actor, { toX: x, toZ: z });
          actor.object.position.set(x, HEIGHT[name] ?? 0, z);
          active.set(sprite.id, actor);
          group.add(actor.object);
        }
        if (name === 'explosion') continue;

        const { position } = actor.object;
        const moveX = x - actor.toX;
        const moveZ = z - actor.toZ;
        if (Math.hypot(moveX, moveZ) > 0.03) {
          actor.heading = Math.atan2(-moveZ, moveX);
          actor.toX = x;
          actor.toZ = z;
        }
        // Die Engine bewegt in Sprüngen, hier wird dazwischen geglättet.
        const share = Math.hypot(x - position.x, z - position.z) > JUMP ? 1 : 1 - Math.exp(-dt * 9);
        position.x += (x - position.x) * share;
        position.z += (z - position.z) * share;
        if (name !== 'tornado') {
          const turn = Math.atan2(Math.sin(actor.heading - actor.angle), Math.cos(actor.heading - actor.angle));
          actor.angle += turn * (1 - Math.exp(-dt * 8));
          actor.object.rotation.y = actor.angle;
        }
        actor.animate?.(time);
      }
      for (const [id, actor] of active) {
        if (seen.has(id)) continue;
        group.remove(actor.object);
        active.delete(id);
      }
    },

    clear() {
      for (const actor of active.values()) group.remove(actor.object);
      active.clear();
    },

    /** Welche Figuren gerade zu sehen sind. */
    names: () => [...active.values()].map((actor) => actor.name),
  };
}
