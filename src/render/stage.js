// SPDX-License-Identifier: GPL-3.0-or-later
// Renderer, Licht und Kamera rund um die CityView.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { WORLD_H, WORLD_W } from '../engine/engine.js';

const TILT = THREE.MathUtils.degToRad(48); // Neigung der Kamera beim Start
const SHADOW_PAUSE = 1; // Schatten höchstens einmal pro Sekunde neu rechnen

// Licht am Tag und in der Nacht; dazwischen wird gemischt.
const DAY = { sky: 0xaed6f1, hemi: 0xe4f2ff, ground: 0x8a7a60, hemiPower: 1.7, sun: 0xfff0d6, sunPower: 1.7 };
const NIGHT = { sky: 0x101a33, hemi: 0x7f9ad6, ground: 0x2a2c3a, hemiPower: 0.75, sun: 0x93aef0, sunPower: 0.45 };
const DUSK = 0xe8946a; // Abendrot am Himmel

export function createStage(canvas, view) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // Tablets und Handys haben sehr feine Displays, 1,5 sieht dort fast gleich aus.
  const touch = matchMedia('(pointer: coarse)').matches;
  let pixelRatio = Math.min(devicePixelRatio, touch ? 1.5 : 2);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Die Stadt steht still, Schatten müssen nur nach Änderungen neu berechnet werden.
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(DAY.sky);
  scene.add(view.group);
  const hemisphere = new THREE.HemisphereLight(DAY.hemi, DAY.ground, DAY.hemiPower);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(DAY.sun, DAY.sunPower);
  sun.position.set(-55, 75, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -82, right: 82, top: 72, bottom: -72, near: 20, far: 220 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(35, 1, 1, 900);
  // MapControls: links ziehen verschiebt, rechts ziehen dreht, Rad zoomt;
  // ein Finger verschiebt, zwei Finger zoomen und drehen.
  const controls = new MapControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.15;
  controls.zoomToCursor = true;
  controls.minDistance = 8;
  controls.maxDistance = 260;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(72);
  controls.listenToKeyEvents(canvas); // Pfeiltasten

  // Der Blickpunkt bleibt auf der Karte.
  const shift = new THREE.Vector3();
  controls.addEventListener('change', () => {
    const { target } = controls;
    shift.copy(target);
    target.x = THREE.MathUtils.clamp(target.x, -WORLD_W / 2, WORLD_W / 2);
    target.z = THREE.MathUtils.clamp(target.z, -WORLD_H / 2, WORLD_H / 2);
    target.y = 0;
    camera.position.add(shift.subVectors(target, shift));
  });

  // Grafik-Effekte nach Wunsch; ohne sie wird direkt gezeichnet.
  let postfx = null;
  let effectsAsked = 0;
  // Sonst zählt info() mit Effekten nur den letzten Durchgang.
  renderer.info.autoReset = false;
  function draw() {
    renderer.info.reset();
    if (postfx) postfx.render(night);
    else renderer.render(scene, camera);
  }

  let width = 0;
  let height = 0;
  function resize() {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    postfx?.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  let shadowsStale = true;
  let shadowTime = -SHADOW_PAUSE;

  // Läuft es dauerhaft ruckelig, wird die Qualität einmal heruntergesetzt.
  let frames = 0;
  let since = 0;
  let slow = 0;
  let fps = 0;
  let reduced = false;
  function measure(seconds) {
    frames++;
    const span = seconds - since;
    if (span < 2) return;
    fps = frames / span;
    frames = 0;
    since = seconds;
    // Lange Pausen (Tab im Hintergrund) zählen nicht.
    slow = fps < 30 && span < 4 ? slow + 1 : 0;
    if (slow === 3 && !reduced) {
      reduced = true;
      pixelRatio = Math.min(pixelRatio, 1);
      sun.castShadow = false;
      width = 0;
    }
  }

  // Beim Bauen gehören linke Maustaste und einzelner Finger dem Werkzeug.
  let building = false;
  let panKey = false;
  function assignButtons() {
    controls.mouseButtons = {
      LEFT: building && !panKey ? null : THREE.MOUSE.PAN,
      MIDDLE: building ? THREE.MOUSE.PAN : THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.touches = building
      ? { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN }
      : { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  }

  let night = 0;
  const other = new THREE.Color();
  const blend = (color, from, to, share) => color.set(from).lerp(other.set(to), share);
  function setNight(value) {
    if (value === night) return;
    night = value;
    view.night.value = value;
    blend(scene.background, DAY.sky, NIGHT.sky, value).lerp(other.set(DUSK), Math.max(0, 1 - Math.abs(value - 0.45) * 2.4) * 0.6);
    blend(hemisphere.color, DAY.hemi, NIGHT.hemi, value);
    blend(hemisphere.groundColor, DAY.ground, NIGHT.ground, value);
    blend(sun.color, DAY.sun, NIGHT.sun, value);
    hemisphere.intensity = THREE.MathUtils.lerp(DAY.hemiPower, NIGHT.hemiPower, value);
    sun.intensity = THREE.MathUtils.lerp(DAY.sunPower, NIGHT.sunPower, value);
  }

  const offset = new THREE.Vector3();
  const orbit = new THREE.Spherical();

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();

  return {
    camera,
    controls,
    setNight,
    /**
     * @param {{shadows: boolean, miniature: boolean, glow: boolean}} wanted
     * @returns {Promise<boolean>} false, wenn die Effekte nicht geladen werden konnten
     */
    async setEffects(wanted) {
      const asked = ++effectsAsked;
      let next = null;
      if (wanted.shadows || wanted.miniature || wanted.glow) {
        try {
          const { createPostFx } = await import('./postfx.js');
          if (asked !== effectsAsked) return true; // inzwischen anders entschieden
          next = createPostFx(renderer, scene, camera, wanted);
        } catch (error) {
          console.warn(error);
          return false;
        }
      }
      postfx?.dispose();
      postfx = next;
      width = 0; // Größen neu setzen
      return true;
    },
    /** Das aktuelle Bild als PNG. Neu zeichnen, sonst ist der Puffer schon leer. */
    photo() {
      draw();
      return new Promise((resolve) => renderer.domElement.toBlob(resolve, 'image/png'));
    },

    setBuilding(on) {
      building = on;
      assignButtons();
    },

    /** Leertaste: Linke Maustaste verschiebt wieder, auch beim Bauen. */
    setPanKey(held) {
      panKey = held;
      assignButtons();
    },

    /** Bildschirmpunkt -> Position auf der Karte in Feldern, oder null daneben. */
    pick(clientX, clientY) {
      const box = canvas.getBoundingClientRect();
      pointer.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.ray.intersectPlane(floor, hit)) return null;
      const x = hit.x + WORLD_W / 2;
      const y = hit.z + WORLD_H / 2;
      return x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H ? [x, y] : null;
    },

    /** Gegenstück zu pick(): Wo auf dem Bildschirm liegt eine Stelle der Karte? */
    screenOf(x, y) {
      const box = canvas.getBoundingClientRect();
      camera.updateMatrixWorld();
      hit.set(x - WORLD_W / 2, 0, y - WORLD_H / 2).project(camera);
      return [box.left + ((hit.x + 1) / 2) * box.width, box.top + ((1 - hit.y) / 2) * box.height];
    },

    /** Die vier Bildschirmecken auf dem Boden, in Feldern. Für die Übersichtskarte. */
    viewCorners() {
      camera.updateMatrixWorld();
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
        raycaster.setFromCamera(pointer.set(x, y), camera);
        // Geht der Strahl über den Horizont, endet er weit draußen.
        if (!raycaster.ray.intersectPlane(floor, hit)) raycaster.ray.at(400, hit);
        return [hit.x + WORLD_W / 2, hit.z + WORLD_H / 2];
      });
    },

    /** Zu einem Punkt wandern, Blickwinkel und Abstand bleiben. */
    goTo(x, z) {
      camera.position.x += x - controls.target.x;
      camera.position.z += z - controls.target.z;
      controls.target.set(x, 0, z);
      controls.update();
    },

    /** Aquarium: langsam um den Blickpunkt kreisen und sanft zum Ziel gleiten. */
    fly(seconds, x, z, distance) {
      const { target } = controls;
      orbit.setFromVector3(offset.subVectors(camera.position, target));
      const ease = 1 - Math.exp(-seconds / 4);
      target.x += (x - target.x) * ease;
      target.z += (z - target.z) * ease;
      // Hochkant braucht mehr Abstand, damit gleich viel zu sehen ist.
      orbit.radius += (distance * (camera.aspect < 1 ? 1.35 : 1) - orbit.radius) * ease;
      orbit.phi += (TILT - orbit.phi) * ease;
      orbit.theta += seconds * 0.05;
      camera.position.setFromSpherical(orbit).add(target);
    },

    /** Kamera auf einen Punkt der Karte richten, Blick nach Norden. */
    focus(x, z) {
      resize();
      const distance = camera.aspect < 1 ? 70 : 48;
      controls.target.set(x, 0, z);
      camera.position.set(x, Math.cos(TILT) * distance, z + Math.sin(TILT) * distance);
      controls.update();
    },

    render(seconds, mapChanged) {
      resize();
      measure(seconds);
      shadowsStale ||= mapChanged;
      if (shadowsStale && seconds - shadowTime >= SHADOW_PAUSE) {
        renderer.shadowMap.needsUpdate = true;
        shadowTime = seconds;
        shadowsStale = false;
      }
      view.animate(seconds);
      controls.update();
      draw();
    },

    info() {
      const gl = renderer.getContext();
      const gpu = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        fps: Math.round(fps),
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        pixels: `${canvas.width}×${canvas.height}`,
        reduced,
        effects: postfx !== null,
        night,
        gpu: gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      };
    },
  };
}
