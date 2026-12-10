// SPDX-License-Identifier: GPL-3.0-or-later
// Meldungen unter der Kopfleiste. Mit Ort führt ein Klick dorthin.
import { WORLD_H, WORLD_W } from '../engine/engine.js';

const MAX = 3;
const SECONDS = { info: 8, good: 10, alarm: 15 };

/**
 * @param {HTMLElement} list
 * @param {(x: number, y: number) => void} onGoto
 */
export function createNotices(list, onGoto) {
  const shown = new Map(); // Schlüssel -> {element, timer}

  function remove(key) {
    const notice = shown.get(key);
    if (!notice) return;
    clearTimeout(notice.timer);
    notice.element.remove();
    shown.delete(key);
  }

  return {
    /**
     * @param {{text: string, tone: string}} message
     * @param {number} [x]  Feld, an dem es passiert (-1 oder leer: ohne Ort)
     * @param {string} [key]  Meldungen mit gleichem Schlüssel ersetzen einander
     */
    show({ text, tone }, x = -1, y = -1, key = text) {
      // Dieselbe Meldung nicht stapeln, sondern erneuern.
      remove(key);
      while (shown.size >= MAX) {
        // Alarme bleiben möglichst stehen.
        const old = [...shown.entries()].find(([, n]) => !n.element.classList.contains('alarm')) ?? shown.entries().next().value;
        remove(old[0]);
      }
      const located = x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
      const element = document.createElement('li');
      element.className = tone;
      const body = document.createElement(located ? 'button' : 'span');
      body.className = 'text';
      body.textContent = text;
      if (located) {
        body.type = 'button';
        const go = document.createElement('small');
        go.textContent = 'Hinsehen →';
        body.append(go);
        body.addEventListener('click', () => onGoto(x, y));
      }
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'close';
      close.ariaLabel = 'Meldung schließen';
      close.textContent = '✕';
      close.addEventListener('click', () => remove(key));
      element.append(body, close);
      list.prepend(element);
      shown.set(key, { element, timer: setTimeout(() => remove(key), SECONDS[tone] * 1000) });
    },

    clear() {
      for (const key of [...shown.keys()]) remove(key);
    },
  };
}
