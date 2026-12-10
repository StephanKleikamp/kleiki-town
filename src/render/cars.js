// SPDX-License-Identifier: GPL-3.0-or-later
// Die fahrenden Autos, alle in einem InstancedMesh.
import * as THREE from 'three';
import { WORLD_H, WORLD_W } from '../engine/engine.js';
import { MAX_CARS } from '../life/traffic.js';
import { Shapes } from './shapes.js';

const PAINT = [0xe0503c, 0x3d7fe0, 0xf2c230, 0xf2f2ee, 0x5a606b, 0x46a860];

/** Ein Auto, das nach Osten fährt. Weiß, damit jede Instanz ihre Farbe bekommt. */
function carModel() {
  const s = new Shapes();
  s.box(0xffffff, 0.24, 0.07, 0.13, 0, 0.05, 0);
  s.box(0x3a4a5c, 0.12, 0.05, 0.11, -0.01, 0.12, 0);
  for (const z of [-0.04, 0.04]) s.window(0xfff6c8, 0.012, 0.025, 0.03, 0.122, 0.07, z, 2);
  return s.build();
}

export function createCars(material) {
  const mesh = new THREE.InstancedMesh(carModel(), material, MAX_CARS);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const matrix = new THREE.Matrix4();
  const colors = PAINT.map((hex) => new THREE.Color(hex));
  mesh.setColorAt(0, colors[0]); // legt den Farbspeicher vor dem ersten Bild an

  return {
    mesh,
    draw(traffic) {
      traffic.cars.forEach((car, i) => {
        const { x, y, dx, dy } = traffic.place(car);
        matrix.makeRotationY(Math.atan2(-dy, dx)).setPosition(x - WORLD_W / 2, 0, y - WORLD_H / 2);
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, colors[car.color]);
      });
      mesh.count = traffic.cars.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    },
  };
}
