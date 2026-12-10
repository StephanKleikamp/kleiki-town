// SPDX-License-Identifier: GPL-3.0-or-later
// Eine Einblendung als halbdurchsichtige Farbfläche über der ganzen Stadt.
import * as THREE from 'three';
import { LAYER_H, LAYER_W, WORLD_H, WORLD_W } from '../engine/engine.js';
import { paintLayer } from '../life/layers.js';

export function createOverlay() {
  const pixels = new Uint8Array(LAYER_W * LAYER_H * 4);
  const texture = new THREE.DataTexture(pixels, LAYER_W, LAYER_H);
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W, WORLD_H).rotateX(-Math.PI / 2),
    // Immer obenauf, sonst verdecken Hochhäuser die Farben.
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }),
  );
  mesh.position.y = 0.1;
  mesh.renderOrder = 5;
  mesh.visible = false;

  return {
    mesh,
    show(layer, values) {
      paintLayer(layer, values, pixels);
      texture.needsUpdate = true;
      mesh.visible = true;
    },
    hide() {
      mesh.visible = false;
    },
  };
}
