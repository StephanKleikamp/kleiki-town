// SPDX-License-Identifier: GPL-3.0-or-later
// Bauvorschau: farbige Felder unter dem Zeiger, bei Gebäuden dazu das Modell.
import * as THREE from 'three';
import { tileCenter } from './cityView.js';
import { buildModel } from './models.js';

const COLORS = {
  build: 0x4dff7a,
  demolish: 0xffa01f,
  same: 0xffffff,
  blocked: 0xff3b3b,
};
const MAX_MARKS = 256; // die längste Linie hat 219 Felder

export function createPreview() {
  const group = new THREE.Group();

  const marks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2),
    // Immer obenauf, damit Hochhäuser die Markierung nicht verdecken.
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthTest: false, depthWrite: false }),
    MAX_MARKS,
  );
  marks.renderOrder = 10;
  marks.frustumCulled = false;
  marks.count = 0;
  group.add(marks);

  const ghostMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.75 });
  const ghost = new THREE.Mesh(undefined, ghostMaterial);
  ghost.renderOrder = 11;
  ghost.visible = false;
  group.add(ghost);

  const models = new Map();
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();

  return {
    group,

    /**
     * @param {object} tool    Werkzeug aus build/tools.js
     * @param {object} result  Ergebnis von plan()
     * @param {[number, number]} anchor  Ankerfeld unter dem Zeiger
     */
    show(tool, result, [x, y]) {
      const count = Math.min(result.marks.length, MAX_MARKS);
      for (let i = 0; i < count; i++) {
        const mark = result.marks[i];
        const [cx, cz] = tileCenter(mark.x, mark.y);
        marks.setMatrixAt(i, matrix.makeTranslation(cx, 0.06, cz));
        let kind = mark.state === 'build' || mark.state === 'same' ? mark.state : 'blocked';
        if (result.reason === 'money') kind = 'blocked';
        else if (kind === 'build' && tool.id === 'bulldoze') kind = 'demolish';
        marks.setColorAt(i, color.set(COLORS[kind]));
      }
      marks.count = count;
      marks.instanceMatrix.needsUpdate = true;
      if (marks.instanceColor) marks.instanceColor.needsUpdate = true;

      ghost.visible = !!tool.model && !result.reason;
      if (ghost.visible) {
        if (!models.has(tool.model)) models.set(tool.model, buildModel(tool.model));
        ghost.geometry = models.get(tool.model);
        const [cx, cz] = tileCenter(x, y);
        const offset = tool.size / 2 - 1.5;
        ghost.position.set(cx + offset, 0.02, cz + offset);
      }
    },

    /** Felder hell hervorheben, z. B. das abgefragte Gebäude. */
    mark(tiles) {
      const count = Math.min(tiles.length, MAX_MARKS);
      for (let i = 0; i < count; i++) {
        const [cx, cz] = tileCenter(...tiles[i]);
        marks.setMatrixAt(i, matrix.makeTranslation(cx, 0.06, cz));
        marks.setColorAt(i, color.set(COLORS.same));
      }
      marks.count = count;
      ghost.visible = false;
      marks.instanceMatrix.needsUpdate = true;
      if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
    },

    hide() {
      marks.count = 0;
      ghost.visible = false;
    },
  };
}
