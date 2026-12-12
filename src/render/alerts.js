// SPDX-License-Identifier: GPL-3.0-or-later
// Blitz über Gebäuden ohne Strom. Die Engine markiert jede Gebäudemitte mit Strom;
// fehlt die Marke, steht dort ein Zeichen, das auch hinter Hochhäusern sichtbar ist.
import * as THREE from 'three';
import { WORLD_H } from '../engine/engine.js';
import { BUILDING_SIZE, describeTile, ZONEBIT } from '../map/tiles.js';
import { tileCenter } from './cityView.js';

const PWRBIT = 0x8000;
const HEIGHT = 1.6; // knapp über den niedrigen Häusern
const SIZE = 1.5; // Felder

/**
 * @param {Uint16Array} map  Karte der Engine
 * @returns {[number, number][]} Mitte jedes Gebäudes ohne Strom, in Szenenkoordinaten
 */
export function findUnpowered(map) {
  const found = [];
  for (let i = 0; i < map.length; i++) {
    const word = map[i];
    if (!(word & ZONEBIT) || word & PWRBIT) continue;
    const x = Math.floor(i / WORLD_H);
    const y = i % WORLD_H;
    const model = describeTile(word, x, y).parts[0]?.model;
    const size = model && BUILDING_SIZE[model.split(':')[0]];
    if (!size) continue;
    const [cx, cz] = tileCenter(x, y);
    const offset = size / 2 - 1.5;
    found.push([cx + offset, cz + offset]);
  }
  return found;
}

function boltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  g.beginPath();
  g.arc(32, 32, 29, 0, Math.PI * 2);
  g.fillStyle = '#20262f';
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#ffd23f';
  g.stroke();
  g.beginPath();
  for (const [x, y] of [[37, 9], [18, 36], [30, 36], [26, 55], [47, 26], [34, 26]]) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = '#ffd23f';
  g.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createAlerts() {
  const material = new THREE.SpriteMaterial({ map: boltTexture(), depthTest: false, depthWrite: false, transparent: true });
  const group = new THREE.Group();
  const sprites = [];
  let shown = 0;
  let clock = 0;

  return {
    group,

    /** Neu suchen, wo der Strom fehlt. */
    scan(map) {
      const places = findUnpowered(map);
      places.forEach(([x, z], i) => {
        if (!sprites[i]) {
          const sprite = new THREE.Sprite(material);
          sprite.scale.set(SIZE, SIZE, 1);
          sprite.renderOrder = 8;
          sprites.push(sprite);
          group.add(sprite);
        }
        sprites[i].position.set(x, HEIGHT, z);
        sprites[i].visible = true;
      });
      for (let i = places.length; i < shown; i++) sprites[i].visible = false;
      shown = places.length;
    },

    /** Sanft pulsieren, auch bei angehaltener Zeit. */
    update(dt) {
      clock += dt;
      material.opacity = 0.72 + 0.28 * Math.sin(clock * 4);
    },

    count: () => shown,
  };
}
