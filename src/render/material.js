// SPDX-License-Identifier: GPL-3.0-or-later
// Das Material der Stadt. Flächen mit "lamp"-Wert leuchten nachts (siehe shapes.js).
import * as THREE from 'three';

/** @param {{value: number}} night  gemeinsamer Regler, 0 = Tag, 1 = Nacht */
export function createCityMaterial(night) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float lamp;
        varying float vLit;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float house = 0.0;
        #ifdef USE_INSTANCING
          house = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
        #endif
        vLit = lamp > 1.5 ? 1.0 : step(0.001, lamp) * step(0.4, fract(house + lamp * 7.31));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight;
        varying float vLit;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.32) * vLit * uNight * 0.95;`);
  };
  return material;
}
