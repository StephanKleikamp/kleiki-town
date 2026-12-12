// SPDX-License-Identifier: GPL-3.0-or-later
// Die Karte „Erste Schritte“ unter der Kopfleiste. Sie merkt sich nichts.
import { progress, STEPS } from '../game/guide.js';

const CHECK = 0.5; // Sekunden
const $ = (id) => document.getElementById(id);

export function createGuide({ engine }) {
  let active = false;
  let step = -1;
  let wait = 0;

  function highlight(tools) {
    for (const button of document.querySelectorAll('#tools button')) {
      button.classList.toggle('wanted', tools.includes(button.dataset.tool));
    }
    document.querySelector('#tools button.wanted')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function render() {
    const next = STEPS[step];
    $('guide-progress').textContent = next ? `Erste Schritte · ${step + 1} von ${STEPS.length}` : 'Erste Schritte · geschafft';
    $('guide-title').textContent = next?.title ?? 'Deine Stadt lebt!';
    $('guide-text').textContent = next?.text ?? 'Warte etwas, dann ziehen die ersten Leute ein. Mit „Info“ siehst du, was einem Gebiet fehlt.';
    highlight(next?.tools ?? []);
  }

  function stop() {
    active = false;
    $('guide').hidden = true;
    highlight([]);
  }

  $('guide-close').addEventListener('click', stop);

  return {
    start() {
      active = true;
      step = -1;
      wait = 0;
      $('guide').hidden = false;
    },
    stop,
    get active() {
      return active;
    },
    update(dt) {
      wait -= dt;
      if (!active || wait > 0) return;
      wait = CHECK;
      const now = progress(engine.map());
      if (now === step) return;
      step = now;
      render();
    },
  };
}
