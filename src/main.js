// SPDX-License-Identifier: GPL-3.0-or-later
import './style.css';
import createModule from './engine/wasm/micropolisengine.js';
import wasmUrl from './engine/wasm/micropolisengine.wasm?url';
import dataUrl from './engine/wasm/micropolisengine.data?url';
import { createEngine } from './engine/engine.js';
import { CityView } from './render/cityView.js';
import { createStage } from './render/stage.js';
import { createPreview } from './render/preview.js';
import { createBuildInput } from './build/input.js';
import { buildMessage, createToolbar } from './ui/toolbar.js';

const CITIES = {
  haight: 'Haight',
  kyoto: 'Kyoto',
  yokohama: 'Yokohama',
  kobe: 'Kobe',
  happisle: 'Happy Isle',
  radial: 'Radial',
  scenario_hamburg: 'Hamburg',
  scenario_san_francisco: 'San Francisco',
  deadwood: 'Deadwood',
  badnews: 'Bad News',
};
const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
const DEMAND_MAX = 1500; // So weit reicht die Nachfrage der Engine nach oben und unten.
const DEBUG = new URLSearchParams(location.search).has('debug');

const $ = (id) => document.getElementById(id);
const numbers = new Intl.NumberFormat('de-DE');
const demand = { residential: 0, commercial: 0, industrial: 0 };
const events = [];
let engine = null;
let view = null;
let stage = null;
let building = null; // Zeiger und Tasten beim Bauen
let speed = 16; // Simulationsschritte pro Sekunde

function onEvent(name, data) {
  if (name === 'updateDemand') Object.assign(demand, data);
  if (DEBUG && !['simulateRobots', 'simulateChurch', 'updateMap', 'makeSound'].includes(name)) {
    events.unshift(`${name} ${JSON.stringify(data)}`);
    events.length = Math.min(events.length, 6);
  }
}

// Nur schreiben, was sich geändert hat: Das läuft in jedem Bild.
function setText(id, text) {
  const element = $(id);
  if (element.textContent !== text) element.textContent = text;
}

function renderHud() {
  const s = engine.state();
  setText('date', `${MONTHS[s.month]} ${s.year}`);
  setText('funds', `${numbers.format(s.funds)} $`);
  setText('population', numbers.format(s.population));
  setText('score', numbers.format(s.score));

  const percent = Object.values(demand).map((v) => Math.round(Math.max(-1, Math.min(1, v / DEMAND_MAX)) * 100));
  const label = `Nachfrage: Wohnen ${percent[0]} %, Gewerbe ${percent[1]} %, Industrie ${percent[2]} %`;
  if ($('demand').getAttribute('aria-label') !== label) {
    $('demand').setAttribute('aria-label', label);
    $('demand').title = label;
    [...$('demand').children].forEach((bar, i) => {
      bar.style.setProperty('--value', Math.abs(percent[i]) / 100);
      bar.classList.toggle('negative', percent[i] < 0);
    });
  }
}

// Fester Takt der Simulation, unabhängig von der Bildrate (60 oder 120 Hz).
let last = 0;
let budget = 0;
let debugTime = 0;
function frame(now) {
  budget += Math.min(now - last, 100) * speed / 1000;
  last = now;
  const steps = Math.floor(budget);
  budget -= steps;
  engine.tick(steps);

  const changed = view.update(engine.map());
  stage.render(now / 1000, changed > 0);
  renderHud();
  if (DEBUG && now - debugTime > 500) {
    debugTime = now;
    const i = stage.info();
    setText('debug', `${i.fps} fps · ${i.calls} Aufrufe · ${numbers.format(i.triangles)} Dreiecke · ${i.pixels}${i.reduced ? ' · reduziert' : ''}\n${i.gpu}\n${events.join('\n')}`);
  }
  requestAnimationFrame(frame);
}

function showCity(name) {
  engine.loadCity(name);
  view.update(engine.map());
  stage.focus(...view.cityCenter(engine.map()));
  building?.reset();
}

function setUpBuilding() {
  const preview = createPreview();
  view.group.add(preview.group);
  let tool = null;
  let markTool = () => {};

  function showInfo(info) {
    if (!tool) return;
    const { text, bad } = buildMessage(tool, info);
    setText('message', text);
    $('message').classList.toggle('bad', bad);
  }

  building = createBuildInput({
    canvas: $('map'),
    stage,
    preview,
    engine,
    onTool(selected) {
      tool = selected;
      markTool(tool?.id ?? null);
      $('status').hidden = !tool;
      if (tool) $('hint').hidden = true;
      showInfo({});
    },
    onInfo: showInfo,
  });
  markTool = createToolbar($('tools'), (id, clicked) => {
    building.select(id);
    // Nach einem Klick gehören Leertaste und Pfeiltasten wieder der Karte.
    if (clicked) $('map').focus({ preventScroll: true });
  });
  markTool(null);
}

function startGame() {
  $('title').hidden = true;
  $('game').hidden = false;
  document.body.classList.add('playing');
  try {
    view = new CityView();
    stage = createStage($('map'), view);
  } catch (error) {
    console.error(error);
    $('hint').textContent = 'Dein Browser kann die 3D-Karte nicht anzeigen (WebGL fehlt).';
    return;
  }
  setUpBuilding();
  showCity($('city').value);
  $('debug').hidden = !DEBUG;
  if (DEBUG) window.kleiki = { engine, view, stage };
  // Den Bedienhinweis nach der ersten Berührung der Karte ausblenden.
  $('map').addEventListener('pointerdown', () => setTimeout(() => ($('hint').hidden = true), 4000), { once: true });
  requestAnimationFrame((now) => {
    last = now;
    requestAnimationFrame(frame);
  });
}

for (const [id, label] of Object.entries(CITIES)) $('city').add(new Option(label, id));
$('city').addEventListener('change', () => showCity($('city').value));

for (const button of document.querySelectorAll('[data-speed]')) {
  button.addEventListener('click', () => {
    speed = Number(button.dataset.speed);
    for (const other of document.querySelectorAll('[data-speed]')) other.classList.toggle('on', other === button);
  });
}
$('about-open').addEventListener('click', () => $('about').showModal());
$('start').addEventListener('click', startGame);

try {
  engine = await createEngine({
    createModule,
    locateFile: (file) => (file.endsWith('.wasm') ? wasmUrl : dataUrl),
    onEvent,
  });
  $('start').textContent = 'Stadt starten';
  $('start').disabled = false;
} catch (error) {
  console.error(error);
  $('start').textContent = 'Die Engine konnte nicht geladen werden';
}
