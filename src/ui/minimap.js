// SPDX-License-Identifier: GPL-3.0-or-later
// Die Übersichtskarte: zeigt die ganze Stadt und das Blickfeld, ein Antippen springt hin.
import { WORLD_H, WORLD_W } from '../engine/engine.js';
import { paintMinimap } from '../map/minimap.js';
import { tileCenter } from '../render/cityView.js';

const REPAINT = 0.6; // Sekunden
const FRAME = 0.1; // das Blickfeld folgt der Kamera öfter
const $ = (id) => document.getElementById(id);

/**
 * @param {object} options
 * @param {object} options.engine
 * @param {object} options.stage
 * @param {() => object|null} options.layer  gewählte Einblendung oder null
 */
export function createMinimap({ engine, stage, layer }) {
  const box = $('minimap');
  const button = $('menu-map');
  const canvas = $('minimap-canvas');
  const g = canvas.getContext('2d');
  const picture = new OffscreenCanvas(WORLD_W, WORLD_H);
  const paint = picture.getContext('2d');
  const image = paint.createImageData(WORLD_W, WORLD_H);
  let repaint = 0;
  let frame = 0;
  let held = null;

  function setOpen(open) {
    box.hidden = !open;
    button.classList.toggle('on', open);
    button.ariaPressed = String(open);
    repaint = 0;
    frame = 0;
  }
  button.addEventListener('click', () => setOpen(box.hidden));
  $('minimap-close').addEventListener('click', () => setOpen(false));

  function jump(event) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(WORLD_W - 1, Math.max(0, ((event.clientX - rect.left) / rect.width) * WORLD_W));
    const y = Math.min(WORLD_H - 1, Math.max(0, ((event.clientY - rect.top) / rect.height) * WORLD_H));
    stage.goTo(...tileCenter(x - 0.5, y - 0.5));
    frame = 0;
  }
  canvas.addEventListener('pointerdown', (event) => {
    held = event.pointerId;
    canvas.setPointerCapture?.(held);
    jump(event);
  });
  canvas.addEventListener('pointermove', (event) => event.pointerId === held && jump(event));
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => (held = null));

  return {
    update(dt) {
      if (box.hidden) return;
      repaint -= dt;
      frame -= dt;
      if (repaint <= 0) {
        repaint = REPAINT;
        const shown = layer();
        paintMinimap(engine.map(), image.data, shown, shown && engine.layer(shown.index));
        paint.putImageData(image, 0, 0);
        frame = 0;
      }
      if (frame > 0) return;
      frame = FRAME;
      // Doppelte Auflösung, damit die Linie auf feinen Bildschirmen scharf bleibt.
      g.imageSmoothingEnabled = false;
      g.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const scale = canvas.width / WORLD_W;
      g.beginPath();
      for (const [x, y] of stage.viewCorners()) g.lineTo(x * scale, y * scale);
      g.closePath();
      g.lineWidth = 4;
      g.strokeStyle = 'rgb(0 0 0 / 0.55)';
      g.stroke();
      g.lineWidth = 2;
      g.strokeStyle = '#fff';
      g.stroke();
    },
  };
}
