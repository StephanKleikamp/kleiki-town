// SPDX-License-Identifier: GPL-3.0-or-later
// Zeiger und Tasten beim Bauen. Gebaut wird erst beim Loslassen: Bis dahin zeigt
// die Vorschau Felder und Preis. Ein zweiter Finger bricht ab.
// Mit dem Werkzeug „Info“ bleibt die Kamera frei, ein Antippen fragt ein Feld ab.
import { anchorFor, linePath, toolById } from './tools.js';
import { apply, plan } from './builder.js';

/**
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {object} options.stage    aus render/stage.js
 * @param {object} options.preview  aus render/preview.js
 * @param {object} options.engine
 * @param {object} options.history  aus build/history.js, für „Rückgängig“
 * @param {(tool: object|null) => void} options.onTool        anderes Werkzeug gewählt
 * @param {(info: {plan?: object, result?: object}) => void} options.onInfo
 * @param {(x: number, y: number) => void} options.onInspect  Feld angetippt (Werkzeug „Info“)
 */
export function createBuildInput({ canvas, stage, preview, engine, history, onTool, onInfo, onInspect }) {
  let tool = null;
  let asking = false; // Werkzeug „Info“
  let tap = null; // {id, x, y}: noch kann es ein Antippen werden
  let drag = null; // {id, from, to}
  let shown = ''; // welche Vorschau gerade zu sehen ist
  let panKey = false;
  let spoiled = false; // Geste mit mehreren Fingern: bis alle weg sind nicht bauen
  const pointers = new Set();

  const anchorAt = (event) => {
    const point = stage.pick(event.clientX, event.clientY);
    return point && anchorFor(tool.size, ...point);
  };
  const tilesFor = (from, to) => (tool.line ? linePath(from, to) : [to]);

  function show(from, to) {
    const key = `${from}:${to}`;
    if (key === shown) return;
    shown = key;
    const result = plan(engine, tool, tilesFor(from, to));
    preview.show(tool, result, to);
    onInfo({ plan: result });
  }

  function clear() {
    shown = '';
    preview.hide();
    onInfo({});
  }

  function cancel() {
    drag = null;
    clear();
  }

  function select(id) {
    tool = toolById(id);
    asking = id === 'info';
    tap = null;
    cancel();
    stage.setBuilding(!!tool);
    canvas.classList.toggle('building', !!tool);
    canvas.classList.toggle('asking', asking);
    onTool(asking ? { id: 'info' } : tool);
  }

  canvas.addEventListener('pointerdown', (event) => {
    pointers.add(event.pointerId);
    if (asking) tap = pointers.size === 1 && event.button === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    if (!tool) return;
    if (pointers.size > 1) {
      spoiled = true;
      cancel();
      return;
    }
    canvas.focus({ preventScroll: true });
    if (event.button !== 0 || panKey) return;
    const at = anchorAt(event);
    if (!at) return;
    drag = { id: event.pointerId, from: at, to: at };
    shown = '';
    show(at, at);
  });

  canvas.addEventListener('pointermove', (event) => {
    // Wer die Karte verschiebt, will nichts abfragen.
    if (tap && event.pointerId === tap.id && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) tap = null;
    if (!tool || spoiled || panKey) return;
    if (drag) {
      if (event.pointerId !== drag.id) return;
      drag.to = anchorAt(event) ?? drag.to;
      show(drag.from, drag.to);
    } else if (event.pointerType === 'mouse' && !event.buttons) {
      const at = anchorAt(event);
      if (at) show(at, at);
      else if (shown) clear();
    }
  });

  function release(event, build) {
    pointers.delete(event.pointerId);
    if (tap?.id === event.pointerId) {
      const point = build && stage.pick(event.clientX, event.clientY);
      tap = null;
      if (point) onInspect(Math.floor(point[0]), Math.floor(point[1]));
    }
    if (drag?.id === event.pointerId) {
      const { from, to } = drag;
      drag = null;
      preview.hide();
      if (build) {
        // Die Meldung soll stehen bleiben, bis der Zeiger auf ein anderes Feld zieht.
        shown = `${to}:${to}`;
        onInfo({ result: history.record(tool.label, () => apply(engine, tool, tilesFor(from, to))) });
      } else {
        clear();
      }
    }
    if (!pointers.size) spoiled = false;
  }
  canvas.addEventListener('pointerup', (event) => release(event, true));
  canvas.addEventListener('pointercancel', (event) => release(event, false));
  canvas.addEventListener('pointerleave', (event) => {
    if (!drag && event.pointerType === 'mouse' && shown) clear();
  });

  function setPanKey(held) {
    panKey = held;
    stage.setPanKey(held);
    canvas.classList.toggle('panning', held);
  }

  addEventListener('keydown', (event) => {
    if ((!tool && !asking) || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
      if (drag) cancel();
      else select(null);
    } else if (tool && event.code === 'Space' && (event.target === canvas || event.target === document.body)) {
      event.preventDefault();
      if (!event.repeat) {
        cancel();
        setPanKey(true);
      }
    }
  });
  addEventListener('keyup', (event) => event.code === 'Space' && panKey && setPanKey(false));
  addEventListener('blur', () => panKey && setPanKey(false));

  return {
    select,
    /** Nach einem Stadtwechsel passt die Vorschau nicht mehr. */
    reset: cancel,
  };
}
