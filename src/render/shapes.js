// SPDX-License-Identifier: GPL-3.0-or-later
// Kleiner Baukasten: Grundkörper mit Eckfarben, am Ende zu einer Geometrie verschmolzen.
// Ein Feld ist 1 × 1 groß, der Boden liegt bei y = 0, x zeigt nach Osten, z nach Süden.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const color = new THREE.Color();

/** Die Kamera schaut nie von unten, die Unterseite wäre verschenkt. */
export function openBottom(box) {
  // BoxGeometry: sechs Indizes je Seite, die vierte Seite zeigt nach unten.
  box.setIndex(Array.from(box.index.array).filter((_, i) => i < 18 || i >= 24));
  return box;
}

export class Shapes {
  parts = [];
  windows = 0;

  /**
   * @param {number} [lamp]  0: leuchtet nie. Zwischen 0 und 1: Fenster, nachts
   *   je Gebäude an oder aus. 2: Lampe, nachts immer an.
   */
  add(geometry, hex, lamp = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    color.set(hex);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('lamp', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(lamp), 1));
    this.parts.push(g);
    return g;
  }

  /** Quader ohne Unterseite. y ist die Unterkante, turn die Drehung um die Hochachse. */
  box(hex, w, h, d, x = 0, y = 0, z = 0, turn = 0) {
    const g = openBottom(new THREE.BoxGeometry(w, h, d));
    if (turn) g.rotateY(turn);
    g.translate(x, y + h / 2, z);
    return this.add(g, hex);
  }

  /** Wie box(), leuchtet aber nachts. */
  window(hex, w, h, d, x = 0, y = 0, z = 0, lamp = this.nextLamp()) {
    const g = openBottom(new THREE.BoxGeometry(w, h, d));
    g.translate(x, y + h / 2, z);
    return this.add(g, hex, lamp);
  }

  /** Einzelnes Fenster an einer Südwand, nur zwei Dreiecke. y ist die Mitte. */
  pane(hex, w, h, x, y, z) {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(x, y, z);
    return this.add(g, hex, this.nextLamp());
  }

  /** Jedes Fenster bekommt eine andere Zahl, damit nicht alle zugleich leuchten. */
  nextLamp() {
    return 0.05 + ((this.windows++ * 0.381966) % 0.9);
  }

  /** Zylinder oder Kegelstumpf, stehend. */
  cylinder(hex, top, bottom, h, x = 0, y = 0, z = 0, sides = 10) {
    const g = new THREE.CylinderGeometry(top, bottom, h, sides);
    g.translate(x, y + h / 2, z);
    return this.add(g, hex);
  }

  /** Waagerechte Fläche in der Höhe y, nur zwei Dreiecke. Für alles Flache. */
  flat(hex, w, d, x = 0, y = 0, z = 0) {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    return this.add(g, hex);
  }

  cone(hex, radius, h, x = 0, y = 0, z = 0, sides = 6) {
    const g = new THREE.ConeGeometry(radius, h, sides, 1, true);
    g.translate(x, y + h / 2, z);
    return this.add(g, hex);
  }

  /** Walmdach über einem Rechteck. */
  roof(hex, w, h, d, x = 0, y = 0, z = 0) {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, h, 4, 1, true);
    g.rotateY(Math.PI / 4);
    g.scale(w, 1, d);
    g.translate(x, y + h / 2, z);
    return this.add(g, hex);
  }

  ball(hex, radius, x = 0, y = 0, z = 0) {
    const g = new THREE.IcosahedronGeometry(radius, 0);
    g.translate(x, y, z);
    return this.add(g, hex);
  }

  dome(hex, radius, x = 0, y = 0, z = 0) {
    const g = new THREE.SphereGeometry(radius, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    g.translate(x, y, z);
    return this.add(g, hex);
  }

  build() {
    const merged = mergeGeometries(this.parts);
    for (const g of this.parts) g.dispose();
    merged.computeBoundingSphere();
    return merged;
  }
}
