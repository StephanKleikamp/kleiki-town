// SPDX-License-Identifier: GPL-3.0-or-later
// Alles, was sich in der Stadt bewegt, und die Einblendungen.
import * as THREE from 'three';
import { LAYERS } from '../life/layers.js';
import { Traffic } from '../life/traffic.js';
import { createActors } from './actors.js';
import { createAlerts } from './alerts.js';
import { createCars } from './cars.js';
import { createEffects } from './effects.js';
import { createOverlay } from './overlay.js';

const SCAN = 1; // so oft werden Straßen und Schornsteine neu gesucht (Sekunden)
const REPAINT = 0.5;

/** @param {{group: THREE.Group, material: THREE.Material}} view  die CityView */
export function createLife(view) {
  const group = new THREE.Group();
  const traffic = new Traffic();
  const cars = createCars(view.material);
  const effects = createEffects();
  const actors = createActors(view.material, effects);
  const overlay = createOverlay();
  const alerts = createAlerts();
  group.add(cars.mesh, actors.group, effects.group, overlay.mesh, alerts.group);
  view.group.add(group);

  let layer = null;
  let scanIn = 0;
  let paintIn = 0;

  return {
    /**
     * @param {object} engine
     * @param {number} dt        Sekunden seit dem letzten Bild
     * @param {boolean} running  false: Pause, alles steht
     */
    update(engine, dt, running) {
      const map = engine.map();
      const step = running ? dt : 0;
      scanIn -= dt;
      if (scanIn <= 0) {
        scanIn = SCAN;
        traffic.scan(map);
        effects.scan(map);
        alerts.scan(map);
      }
      alerts.update(dt);
      traffic.step(map, step);
      cars.draw(traffic);
      actors.update(engine.sprites(), dt, step);
      effects.update(step);
      paintIn -= dt;
      if (layer && paintIn <= 0) {
        paintIn = REPAINT;
        overlay.show(layer, engine.layer(layer.index));
      }
    },

    /** Einblendung wählen, null schaltet sie aus. Gibt die Beschreibung zurück. */
    setLayer(id) {
      layer = LAYERS.find((entry) => entry.id === id) ?? null;
      paintIn = 0;
      if (!layer) overlay.hide();
      return layer;
    },

    /** Die Blitze über Gebäuden ohne Strom, im Aquarium ausgeblendet. */
    showAlerts(on) {
      alerts.group.visible = on;
    },

    /** Gleich neu suchen, z. B. nach dem Bauen. */
    rescan() {
      scanIn = 0;
    },

    /** Nach einem Stadtwechsel. */
    reset() {
      traffic.cars = [];
      actors.clear();
      effects.clear();
      scanIn = 0;
      paintIn = 0;
    },

    /** Ist diese Figur gerade unterwegs, z. B. "tornado"? */
    has: (name) => actors.names().includes(name),

    info: () => ({
      cars: traffic.cars.length,
      actors: actors.names(),
      particles: effects.count(),
      layer: overlay.mesh.visible ? layer?.id ?? null : null,
      unpowered: alerts.count(),
    }),
  };
}
