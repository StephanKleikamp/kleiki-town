// SPDX-License-Identifier: GPL-3.0-or-later
// Alle Exemplare eines Modells in einem InstancedMesh (ein Zeichenaufruf).
// Hinzufügen und Entfernen kosten gleich wenig: Beim Entfernen rückt das
// letzte Exemplar in die Lücke.
import * as THREE from 'three';

export class Pool {
  handles = [];

  constructor(parent, geometry, material, castShadow = true, capacity = 32) {
    this.castShadow = castShadow;
    this.parent = parent;
    this.geometry = geometry;
    this.material = material;
    this.mesh = this.createMesh(capacity);
  }

  createMesh(capacity) {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false; // Die Exemplare liegen über die ganze Karte verteilt.
    mesh.castShadow = this.castShadow;
    mesh.receiveShadow = true;
    this.parent.add(mesh);
    return mesh;
  }

  get count() {
    return this.handles.length;
  }

  add(matrix) {
    const slot = this.handles.length;
    if (slot === this.mesh.instanceMatrix.count) this.grow();
    const handle = { pool: this, slot };
    this.handles.push(handle);
    this.mesh.setMatrixAt(slot, matrix);
    this.changed();
    return handle;
  }

  remove(handle) {
    const last = this.handles.pop();
    if (last !== handle) {
      const array = this.mesh.instanceMatrix.array;
      array.copyWithin(handle.slot * 16, last.slot * 16, last.slot * 16 + 16);
      last.slot = handle.slot;
      this.handles[last.slot] = last;
    }
    this.changed();
  }

  changed() {
    this.mesh.count = this.handles.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  grow() {
    const old = this.mesh;
    const mesh = this.createMesh(old.instanceMatrix.count * 2);
    mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    mesh.scale.copy(old.scale);
    this.parent.remove(old);
    old.dispose();
    this.mesh = mesh;
  }
}
