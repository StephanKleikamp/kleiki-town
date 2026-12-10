// SPDX-License-Identifier: GPL-3.0-or-later
// Autos, die auf den Straßen fahren. Reine Zierde ohne Einfluss auf die
// Simulation: Wo die Engine Verkehr meldet, sind mehr unterwegs.
import { WORLD_H, WORLD_W } from '../engine/engine.js';
import { E, N, roadTile, S, W } from '../map/tiles.js';

export const MAX_CARS = 320;
const SPEED = 1.1; // Felder pro Sekunde
// Richtung, Schritt in x und y, Gegenrichtung
const STEPS = [[N, 0, -1, S], [E, 1, 0, W], [S, 0, 1, N], [W, -1, 0, E]];

export class Traffic {
  cars = [];
  spots = []; // Felder, auf denen Autos losfahren
  wanted = 0;

  constructor(random = Math.random) {
    this.random = random;
  }

  /** Straßen neu zählen. */
  scan(map) {
    const spots = [];
    let wanted = 0;
    let quiet = 0;
    for (let i = 0; i < map.length; i++) {
      const road = roadTile(map[i]);
      if (!road) continue;
      if (road.traffic === 2) {
        spots.push(i, i, i);
        wanted += 0.9;
      } else if (road.traffic === 1) {
        spots.push(i);
        wanted += 0.35;
      } else if (++quiet % 12 === 0) {
        spots.push(i); // ein paar Autos auch ohne gemeldeten Verkehr
        wanted += 0.25;
      }
    }
    this.spots = spots;
    this.wanted = Math.min(MAX_CARS, Math.round(wanted));
  }

  /** Nächstes Feld, möglichst nicht zurück. null: Hier geht es nirgends hin. */
  next(map, from, previous) {
    const road = roadTile(map[from]);
    if (!road) return null;
    const x = Math.floor(from / WORLD_H);
    const y = from % WORLD_H;
    const options = [];
    for (const [bit, dx, dy, back] of STEPS) {
      if (!(road.mask & bit)) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= WORLD_W || ny >= WORLD_H) continue;
      const to = nx * WORLD_H + ny;
      if (roadTile(map[to])?.mask & back) options.push(to);
    }
    const onward = options.filter((to) => to !== previous);
    if (!onward.length) return options[0] ?? null;
    const straight = from * 2 - previous;
    if (onward.includes(straight) && this.random() < 0.7) return straight;
    return onward[Math.floor(this.random() * onward.length)];
  }

  /** @param {number} dt  vergangene Sekunden, 0 bei Pause */
  step(map, dt) {
    const alive = [];
    for (const car of this.cars) {
      if (!roadTile(map[car.from]) || !roadTile(map[car.to])) continue; // Straße abgerissen
      car.t += car.speed * dt;
      while (car.t >= 1 && car.to !== null) {
        car.t -= 1;
        const to = this.next(map, car.to, car.from);
        car.from = car.to;
        car.to = to;
      }
      if (car.to !== null) alive.push(car);
    }
    if (alive.length > this.wanted) alive.length = this.wanted;
    // Pro Bild nur einige neue, falls viele Startfelder Sackgassen sind.
    for (let tries = 0; tries < 40 && alive.length < this.wanted && this.spots.length; tries++) {
      const from = this.spots[Math.floor(this.random() * this.spots.length)];
      const to = this.next(map, from, -1);
      if (to === null) continue;
      alive.push({ from, to, t: this.random(), speed: SPEED * (0.8 + this.random() * 0.5), color: Math.floor(this.random() * 6) });
    }
    this.cars = alive;
  }

  /** Stelle in Feldern und Fahrtrichtung eines Autos, rechts auf der Straße. */
  place({ from, to, t }) {
    const fx = Math.floor(from / WORLD_H);
    const fy = from % WORLD_H;
    const dx = Math.floor(to / WORLD_H) - fx;
    const dy = (to % WORLD_H) - fy;
    return { x: fx + 0.5 + dx * t - dy * 0.15, y: fy + 0.5 + dy * t + dx * 0.15, dx, dy };
  }
}
