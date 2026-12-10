// SPDX-License-Identifier: GPL-3.0-or-later
// Phase 0: Die Simulation läuft sichtbar in Zahlen, noch ohne 3D-Karte.
import './style.css';
import createModule from './engine/wasm/micropolisengine.js';
import wasmUrl from './engine/wasm/micropolisengine.wasm?url';
import dataUrl from './engine/wasm/micropolisengine.data?url';
import { createEngine } from './engine/engine.js';

const CITIES = {
  haight: 'Haight',
  kyoto: 'Kyoto',
  yokohama: 'Yokohama',
  radial: 'Radial',
  deadwood: 'Deadwood',
  badnews: 'Bad News',
};
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
// Häufige Meldungen, die das Protokoll nur zumüllen würden.
const QUIET = new Set(['simulateRobots', 'simulateChurch', 'updateMap', 'makeSound', 'updateBudget']);
const DEMAND_MAX = 1500; // So weit reicht die Nachfrage der Engine nach oben und unten.

const $ = (id) => document.getElementById(id);
const numbers = new Intl.NumberFormat('de-DE');
const demand = { residential: 0, commercial: 0, industrial: 0 };
const eventLines = [];
let engine = null;
let speed = 16; // Simulationsschritte pro Sekunde
let dirty = true;

function onEvent(name, data) {
  if (name === 'updateDemand') Object.assign(demand, data);
  if (QUIET.has(name)) return;
  eventLines.unshift(`${name} ${JSON.stringify(data)}`);
  eventLines.length = Math.min(eventLines.length, 12);
  dirty = true;
}

function render() {
  const s = engine.state();
  $('date').textContent = `${MONTHS[s.month]} ${s.year}`;
  $('funds').textContent = `${numbers.format(s.funds)} $`;
  $('population').textContent = numbers.format(s.population);
  $('score').textContent = numbers.format(s.score);
  $('demand').textContent = [demand.residential, demand.commercial, demand.industrial]
    .map((v) => `${v > 0 ? '+' : ''}${Math.round((v / DEMAND_MAX) * 100)} %`)
    .join(' / ');
  if (dirty) {
    $('events').replaceChildren(...eventLines.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
    dirty = false;
  }
}

// Fester Takt, unabhängig von der Bildrate (60 oder 120 Hz).
let last = 0;
let budget = 0;
function frame(now) {
  budget += Math.min(now - last, 100) * speed / 1000;
  last = now;
  const steps = Math.floor(budget);
  budget -= steps;
  engine.tick(steps);
  render();
  requestAnimationFrame(frame);
}

for (const [id, label] of Object.entries(CITIES)) $('city').add(new Option(label, id));
$('city').addEventListener('change', () => engine.loadCity($('city').value));

for (const button of document.querySelectorAll('[data-speed]')) {
  button.addEventListener('click', () => {
    speed = Number(button.dataset.speed);
    for (const other of document.querySelectorAll('[data-speed]')) other.classList.toggle('on', other === button);
  });
}
$('about-open').addEventListener('click', () => $('about').showModal());

$('start').addEventListener('click', () => {
  $('title').hidden = true;
  $('game').hidden = false;
  requestAnimationFrame((now) => {
    last = now;
    requestAnimationFrame(frame);
  });
});

try {
  engine = await createEngine({
    createModule,
    locateFile: (file) => (file.endsWith('.wasm') ? wasmUrl : dataUrl),
    onEvent,
  });
  engine.loadCity('haight');
  $('start').textContent = 'Stadt starten';
  $('start').disabled = false;
} catch (error) {
  console.error(error);
  $('start').textContent = 'Die Engine konnte nicht geladen werden';
}
