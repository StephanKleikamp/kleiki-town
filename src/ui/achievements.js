// SPDX-License-Identifier: GPL-3.0-or-later
// Das Fenster „Erfolge und Ziele“ und die Meldung, wenn man etwas erreicht hat.
import { ACHIEVEMENTS, createRecord, measure } from '../game/achievements.js';

const CHECK = 2; // Sekunden
const numbers = new Intl.NumberFormat('de-DE');
const day = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const $ = (id) => document.getElementById(id);

function create(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

/**
 * @param {object} options
 * @param {object} options.engine
 * @param {Storage | null} options.storage
 * @param {() => boolean} options.counts  zählt die gezeigte Stadt?
 * @param {(text: string, key: string) => void} options.say
 */
export function createAchievements({ engine, storage, counts, say }) {
  const record = createRecord(storage);
  let wait = CHECK;
  let sure = false;

  const announce = (a) => a && say(`🏆 Erfolg: ${a.title}`, `achievement-${a.id}`);

  function render() {
    const next = record.next();
    const city = counts() ? measure(engine) : null;
    let goal = 'Alle Ziele erreicht. Starke Leistung!';
    if (next) {
      goal = `Nächstes Ziel: ${next.title} – ${next.text}`;
      // Bei Mengen auch zeigen, wie weit es noch ist.
      if (city && next.target > 1) goal += ` (${numbers.format(Math.max(0, Math.min(next.value(city), next.target)))} von ${numbers.format(next.target)})`;
    }
    $('goal-next').textContent = goal;
    $('goal-note').hidden = !!city;
    $('goal-count').textContent = `${record.count()} von ${ACHIEVEMENTS.length} erreicht`;
    $('goal-list').replaceChildren(
      ...ACHIEVEMENTS.map((a) => {
        const when = record.when(a.id);
        const row = create('li', undefined, when ? 'done' : '');
        row.dataset.achievement = a.id;
        const words = create('div');
        words.append(create('strong', a.title), create('small', when ? `${a.text} · ${day.format(when)}` : a.text));
        row.append(create('span', when ? '🏆' : '○', 'mark'), words);
        return row;
      }),
    );
    $('goal-reset').hidden = !record.count();
    $('goal-reset').textContent = sure ? 'Wirklich alle löschen?' : 'Erfolge löschen';
  }

  $('menu-goals').addEventListener('click', () => {
    sure = false;
    render();
    $('goals').showModal();
  });
  // Erst beim zweiten Tippen.
  $('goal-reset').addEventListener('click', () => {
    if (sure) record.clear();
    sure = !sure;
    render();
  });

  return {
    update(dt) {
      wait -= dt;
      if (wait > 0) return;
      wait = CHECK;
      if (counts()) record.check(measure(engine)).forEach(announce);
    },
    scenarioWon() {
      announce(record.unlock('scenario'));
    },
    /** Eine neue Stadt braucht einen Moment, bis ihre Zahlen stimmen. */
    pause() {
      wait = CHECK;
    },
  };
}
