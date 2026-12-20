// SPDX-License-Identifier: GPL-3.0-or-later
// Sprechblase zu Gebäuden, Straßen und Leitungen: am Rechner erscheint sie, wenn die Maus
// kurz auf einem Gebäude ruht, am Handy nach einem Tipp. Nur ohne Bauwerkzeug.
import { inspect } from '../game/inspect.js';
import { barsOf, rowsOf } from './detail.js';

const DWELL = 220; // ms, bis die Sprechblase der Maus folgt
const REFRESH = 1; // Sekunden, in denen sich die Werte neu lesen
const TOUCH_SHOW = 8; // Sekunden, bis die Blase am Handy von selbst verschwindet
const MARGIN = 8; // Abstand zum Fensterrand in Pixeln
const $ = (id) => document.getElementById(id);

/**
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {object} options.stage    für pick()
 * @param {object} options.engine
 * @param {object} options.preview  hebt das Gebäude hervor
 * @param {() => boolean} options.allowed  false beim Bauen, im Dialog, im Aquarium
 */
export function createTooltip({ canvas, stage, engine, preview, allowed }) {
  const tip = $('tip');
  let at = null; // Gebäude oder Feld, das gerade erklärt wird
  let key = '';
  let wait = 0;
  let timer = 0;
  let hideTimer = 0;
  let spot = [0, 0]; // Bildschirmpunkt der Zeigers
  let touch = false;
  let tap = null; // {id, x, y, time}

  function place() {
    const { width, height } = tip.getBoundingClientRect();
    // Maus: rechts unten vom Zeiger. Finger: über dem Finger, damit die Hand nichts verdeckt.
    let x = touch ? spot[0] - width / 2 : spot[0] + 16;
    let y = touch ? spot[1] - height - 28 : spot[1] + 20;
    if (!touch && x + width > innerWidth - MARGIN) x = spot[0] - width - 16;
    if (touch && y < MARGIN) y = spot[1] + 28;
    x = Math.max(MARGIN, Math.min(innerWidth - width - MARGIN, x));
    y = Math.max(MARGIN, Math.min(innerHeight - height - MARGIN, y));
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  function hide() {
    clearTimeout(timer);
    clearTimeout(hideTimer);
    if (tip.hidden && !at) return;
    at = null;
    key = '';
    tip.hidden = true;
    preview.hide();
  }

  /** Inhalt neu lesen; false, wenn dort nichts zu erklären ist. */
  function render() {
    const info = at && inspect(engine, ...at);
    if (!info || info.kind === 'ground') return false;
    preview.mark(info.tiles);
    const next = JSON.stringify(info);
    if (next !== key) {
      key = next;
      $('tip-title').textContent = info.title;
      $('tip-bars').replaceChildren(...barsOf(info.bars));
      // Die Dichte steht schon im Balken „Belegung“.
      $('tip-rows').replaceChildren(...rowsOf(info.rows.filter((row) => !(row.label === 'Dichte' && info.bars.length))));
      $('tip-hint').textContent = info.hint;
    }
    return true;
  }

  function open(x, y, clientX, clientY) {
    at = [x, y];
    spot = [clientX, clientY];
    if (!render()) return hide();
    tip.hidden = false;
    place();
  }

  const tileAt = (event) => {
    const point = stage.pick(event.clientX, event.clientY);
    return point && [Math.floor(point[0]), Math.floor(point[1])];
  };

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') {
      // Wer mit dem Finger die Karte verschiebt, will nichts lesen.
      if (tap && event.pointerId === tap.id && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) {
        tap = null;
        hide();
      }
      return;
    }
    if (event.buttons || !allowed()) return hide();
    touch = false;
    spot = [event.clientX, event.clientY];
    if (!tip.hidden) place();
    clearTimeout(timer);
    timer = setTimeout(() => {
      const tile = tileAt(event);
      if (!tile) return hide();
      // Dasselbe Gebäude: nur nachziehen, nicht neu zeichnen.
      open(...tile, event.clientX, event.clientY);
    }, tip.hidden ? DWELL : 90);
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return hide();
    tap = allowed() && event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp } : null;
    // Ein zweiter Finger heißt zoomen, nicht lesen.
    if (!event.isPrimary) hide();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'mouse' || tap?.id !== event.pointerId) return;
    const quick = event.timeStamp - tap.time < 500;
    tap = null;
    if (!quick || !allowed()) return;
    const tile = tileAt(event);
    if (!tile) return hide();
    touch = true;
    open(...tile, event.clientX, event.clientY);
    clearTimeout(hideTimer);
    if (!tip.hidden) hideTimer = setTimeout(hide, TOUCH_SHOW * 1000);
  });
  canvas.addEventListener('pointercancel', () => {
    tap = null;
  });
  canvas.addEventListener('pointerleave', (event) => event.pointerType === 'mouse' && hide());
  canvas.addEventListener('wheel', hide, { passive: true });
  addEventListener('keydown', (event) => event.key === 'Escape' && hide());
  addEventListener('blur', hide);

  return {
    hide,
    /** Die Werte ändern sich mit der Stadt. */
    update(dt) {
      if (!at) return;
      if (!allowed()) return hide();
      wait -= dt;
      if (wait > 0) return;
      wait = REFRESH;
      if (!render()) return hide();
      place();
    },
  };
}
