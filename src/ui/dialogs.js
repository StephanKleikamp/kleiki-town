// SPDX-License-Identifier: GPL-3.0-or-later
// Die Fenster: Neue Stadt, Haushalt, Bericht, Katastrophen, Szenario.
import { budget, canTrigger, history, report, scenario, setFunding, setTax, trigger } from '../game/game.js';
import { CITIES, DISASTERS, LEVELS, SCENARIOS } from '../game/texts.js';
import { drawChart } from './chart.js';

const numbers = new Intl.NumberFormat('de-DE');
const money = (value) => `${numbers.format(value)} $`;
const signed = (value) => `${value > 0 ? '+' : ''}${numbers.format(value)}`;
const $ = (id) => document.getElementById(id);

function create(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

/** Eine Zeile "Begriff: Wert" in einer <dl>. */
function fact(list, label, value, id) {
  const row = create('div');
  const dd = create('dd', value);
  if (id) dd.id = id;
  row.append(create('dt', label), dd);
  list.append(row);
}

/** Schaltfläche mit großer erster und kleiner zweiter Zeile. */
function choice(list, title, detail, onClick) {
  const button = create('button');
  button.type = 'button';
  button.append(create('strong', title));
  if (detail) button.append(create('small', detail));
  button.addEventListener('click', onClick);
  list.append(button);
  return button;
}

function slider(parent, id, label, max, value, onInput) {
  const row = create('label', undefined, 'slider');
  const input = create('input');
  Object.assign(input, { type: 'range', id, min: 0, max, step: 1 });
  input.value = value;
  const shown = create('output');
  row.append(create('span', label), shown, input);
  input.addEventListener('input', () => onInput(Number(input.value)));
  parent.append(row);
  return shown;
}

/**
 * @param {object} options
 * @param {object} options.engine
 * @param {() => string} options.cityName
 * @param {(seed: number, level: string, name: string) => void} options.onNewMap
 * @param {(name: string) => void} options.onGuided  neue Karte mit Anleitung
 * @param {(id: string) => void} options.onScenario  z. B. "SC_HAMBURG"
 * @param {(id: string) => void} options.onExample   z. B. "kyoto"
 * @param {(text: string) => void} options.onImpossible
 * @param {() => void} options.onChange  der Spieler hat an der Stadt etwas verändert
 */
export function createDialogs({ engine, cityName, onNewMap, onGuided, onScenario, onExample, onImpossible, onChange }) {
  // --- Neue Stadt ---
  LEVELS.forEach((level, i) => {
    const label = create('label');
    const radio = create('input');
    Object.assign(radio, { type: 'radio', name: 'level', value: level.engine, checked: i === 0 });
    label.append(radio, ` ${level.label} (${money(level.funds)})`);
    $('new-level').append(label);
  });
  $('new-map').addEventListener('click', () => {
    $('newgame').close();
    const level = $('new-level').querySelector('input:checked').value;
    onNewMap(Math.floor(Math.random() * 100000), level, $('new-name').value.trim() || 'Neustadt');
  });
  $('new-guided').addEventListener('click', () => {
    $('newgame').close();
    onGuided($('new-name').value.trim() || 'Neustadt');
  });
  for (const s of SCENARIOS) {
    const button = choice($('scenario-list'), `${s.name} ${s.year}`, s.story, () => {
      $('newgame').close();
      onScenario(s.engine);
    });
    button.dataset.scenario = s.engine;
  }
  for (const [id, label] of Object.entries(CITIES)) {
    const button = choice($('city-list'), label, '', () => {
      $('newgame').close();
      onExample(id);
    });
    button.dataset.city = id;
  }

  // --- Haushalt ---
  function openBudget() {
    const box = $('budget-sliders');
    box.replaceChildren();
    const first = budget(engine);
    const outputs = {};
    outputs.tax = slider(box, 'tax', 'Steuersatz', 20, first.tax, (value) => {
      setTax(engine, value);
      onChange();
      refresh();
    });
    for (const area of first.areas) {
      outputs[area.id] = slider(box, `fund-${area.id}`, area.label, 100, area.percent, (value) => {
        setFunding(engine, area.id, value);
        onChange();
        refresh();
      });
    }
    function refresh() {
      const b = budget(engine);
      outputs.tax.textContent = `${b.tax} %`;
      for (const area of b.areas) outputs[area.id].textContent = `${area.percent} % · ${money(area.cost)} von ${money(area.need)}`;
      const sums = $('budget-sums');
      sums.replaceChildren();
      fact(sums, 'In der Kasse', money(b.funds), 'sum-funds');
      fact(sums, 'Steuern pro Jahr', money(b.income), 'sum-income');
      fact(sums, 'Unterhalt pro Jahr', money(b.costs), 'sum-costs');
      fact(sums, 'Bleibt übrig', `${signed(b.balance)} $`, 'sum-balance');
      $('sum-balance').classList.toggle('bad', b.balance < 0);
    }
    refresh();
    $('budget').showModal();
  }

  // --- Bericht ---
  let long = false;
  function drawCharts() {
    const years = long ? 120 : 10;
    const series = (id, name, kind) => ({ name, kind, values: history(engine, id, long) });
    drawChart($('chart-zones'), {
      title: 'Wachstum der Gebiete',
      years,
      format: (v) => numbers.format(v),
      series: [series('residential', 'Wohnen', 'res'), series('commercial', 'Gewerbe', 'com'), series('industrial', 'Industrie', 'ind')],
    });
    drawChart($('chart-troubles'), {
      title: 'Kriminalität und Verschmutzung',
      years,
      max: 255,
      format: (v) => `${Math.round((v / 255) * 100)} %`,
      series: [series('crime', 'Kriminalität', 'crime'), series('pollution', 'Verschmutzung', 'pollution')],
    });
    for (const button of document.querySelectorAll('[data-range]')) button.classList.toggle('on', (button.dataset.range === '120') === long);
  }
  for (const button of document.querySelectorAll('[data-range]')) {
    button.addEventListener('click', () => {
      long = button.dataset.range === '120';
      drawCharts();
    });
  }
  function openReport() {
    const r = report(engine);
    $('report-title').textContent = `Bericht: ${cityName()}`;
    const running = scenario(engine);
    $('report-scenario').hidden = !running;
    if (running) {
      const left = running.yearsLeft === 1 ? 'Noch 1 Jahr.' : `Noch ${running.yearsLeft} Jahre.`;
      $('report-scenario').textContent = `Szenario ${running.name}: ${running.goal} ${running.yearsLeft > 0 ? left : 'Die Wertung ist vorbei.'}`;
    }
    const facts = $('facts');
    facts.replaceChildren();
    fact(facts, 'Bewertung', `${r.score} von 1000 (${signed(r.scoreDelta)})`, 'fact-score');
    fact(facts, 'Zufrieden mit dir', `${r.approval} %`);
    // Bei der ersten Zählung nach dem Laden wäre die ganze Stadt "neu".
    const change = r.populationDelta && r.populationDelta < r.population ? ` (${signed(r.populationDelta)} im Jahr)` : '';
    fact(facts, 'Einwohner', `${numbers.format(r.population)}${change}`);
    fact(facts, 'Größe', r.cityClass);
    fact(facts, 'Wert der Stadt', money(r.value));
    fact(facts, 'Schwierigkeit', r.level);
    const problems = $('problems');
    problems.replaceChildren(...r.problems.map((p) => create('li', `${p.label} (${p.percent} % nennen das)`)));
    if (!r.problems.length) problems.append(create('li', 'Noch nichts. Die Bürger werden einmal im Jahr gefragt.'));
    $('report').showModal();
    drawCharts(); // erst jetzt ist die Breite bekannt
  }

  // --- Katastrophen ---
  const triggers = DISASTERS.map((d) => {
    const button = choice($('disaster-list'), `${d.icon} ${d.label}`, '', () => {
      $('disasters').close();
      if (trigger(engine, d.id)) onChange();
      else onImpossible(d.impossible);
    });
    button.dataset.disaster = d.id;
    return { button, d };
  });
  $('random-disasters').addEventListener('change', () => {
    engine.setDisasters($('random-disasters').checked);
    onChange();
  });
  function openDisasters() {
    $('random-disasters').checked = engine.disasters; // ein Spielstand kann es geändert haben
    for (const { button, d } of triggers) {
      button.disabled = !canTrigger(engine, d.id);
      button.title = button.disabled ? 'Dafür brauchst du ein Atomkraftwerk.' : '';
    }
    $('disasters').showModal();
  }

  // --- Szenario: Auftrag und Ergebnis ---
  function story(title, text, goal, button) {
    $('story-title').textContent = title;
    $('story-text').textContent = text;
    $('story-goal').textContent = goal;
    $('story-ok').textContent = button;
    for (const open of document.querySelectorAll('dialog[open]')) open.close();
    $('story').showModal();
  }

  $('menu-city').addEventListener('click', () => $('newgame').showModal());
  $('menu-budget').addEventListener('click', openBudget);
  $('menu-report').addEventListener('click', openReport);
  $('menu-disasters').addEventListener('click', openDisasters);

  return {
    scenarioStart(id) {
      const s = SCENARIOS.find((entry) => entry.engine === id);
      story(`${s.name} ${s.year}`, s.story, `${s.goal} Du hast ${s.years} Jahre Zeit.`, 'Los geht’s');
    },
    scenarioEnd(won) {
      const running = scenario(engine);
      story(
        won ? 'Geschafft!' : 'Leider nicht geschafft',
        won ? 'Du hast das Szenario gewonnen.' : 'Die Zeit ist um, das Ziel wurde nicht erreicht.',
        running ? `Das Ziel war: ${running.goal}` : '',
        'Weiterspielen',
      );
    },
  };
}
