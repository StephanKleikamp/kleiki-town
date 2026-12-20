// SPDX-License-Identifier: GPL-3.0-or-later
import './style.css';
import createModule from './engine/wasm/micropolisengine.js';
import wasmUrl from './engine/wasm/micropolisengine.wasm?url';
import dataUrl from './engine/wasm/micropolisengine.data?url';
import { createEngine, isCityFile } from './engine/engine.js';
import { AUTO_SLOT, capture, createStore, fileName, restore, SLOTS } from './game/saves.js';
import { CITIES, message, MONTHS, SCENARIO_LOST, SCENARIO_WON, SCENARIOS } from './game/texts.js';
import { CityView, tileCenter } from './render/cityView.js';
import { createStage } from './render/stage.js';
import { loadKit, useKit } from './render/kenney.js';
import { createPreview } from './render/preview.js';
import { createLife } from './render/life.js';
import { createSounds } from './audio/sounds.js';
import { createMusic } from './audio/music.js';
import { nightness } from './life/daylight.js';
import { createBuildInput } from './build/input.js';
import { createHistory } from './build/history.js';
import { buildMessage, createToolbar } from './ui/toolbar.js';
import { createNotices } from './ui/notices.js';
import { createDialogs } from './ui/dialogs.js';
import { createInfo } from './ui/info.js';
import { createTooltip } from './ui/tooltip.js';
import { createGuide } from './ui/guide.js';
import { createMinimap } from './ui/minimap.js';
import { createAchievements } from './ui/achievements.js';
import { findSite } from './game/guide.js';
import { createViewTools } from './ui/viewtools.js';
import { createAquarium, WATCH_SPEED } from './ui/aquarium.js';
import { createAdvisor } from './ui/advisor.js';
import { createSavesDialog, describe } from './ui/savesDialog.js';
import { createSettings, readHouses, readOptions } from './ui/settings.js';
import { download } from './ui/download.js';

const START_CITY = 'haight';
const DEMAND_MAX = 1500; // So weit reicht die Nachfrage der Engine nach oben und unten.
const DEBUG = new URLSearchParams(location.search).has('debug');
const AUTOSAVE = 15; // Sekunden zwischen zwei automatischen Spielständen

const $ = (id) => document.getElementById(id);
const numbers = new Intl.NumberFormat('de-DE');
const demand = { residential: 0, commercial: 0, industrial: 0 };
const events = [];
const sounds = createSounds();
const music = createMusic();
let engine = null;
let view = null;
let stage = null;
let life = null; // Fahrzeuge, Rauch, Einblendungen
let daylight = 'auto';
let dayClock = 0; // Sekunden, die das Spiel gelaufen ist
let night = 0;
let building = null; // Zeiger und Tasten beim Bauen
let info = null; // Karte zum Werkzeug „Info“
let tooltip = null; // Sprechblase über Gebäuden (ohne Bauwerkzeug)
let guide = null; // „Erste Schritte“
let minimap = null; // Übersichtskarte
let layer = null; // gewählte Einblendung
let history = null; // für „Rückgängig“
let achievements = null;
let own = false; // selbst gegründete Stadt: nur dort zählen Erfolge
let notices = null;
let aquarium = null; // die Stadt baut sich selbst
let advisor = null; // Tipps von der KI
let dialogs = null;
let cityName = '';
let funding = []; // Prozentsätze vor dem Jahreswechsel
let speed = 16; // Simulationsschritte pro Sekunde
// Automatisch gespeichert wird erst, wenn man selbst etwas verändert hat. Sonst
// überschriebe schon das Ansehen einer Beispielstadt die eigene.
let touched = false;
let sinceSave = 0;
let fromAquarium = false; // noch nie selbst verändert
let spareOld = false; // beim ersten Bauen die gespeicherte Stadt umziehen
let keepOut = false; // diese Stadt nicht automatisch speichern

let storage = null;
try {
  storage = window.localStorage;
} catch {
  // Der Browser verbietet es; dann gibt es nur Dateien.
}
const store = createStore(storage);

/** Grafik-Effekte und Musik an oder aus. @returns {Promise<boolean>} false, wenn etwas fehlt */
function applyOptions(options) {
  music.setWanted(options.music);
  return stage.setEffects(options);
}

/** Neue oder klassische Gebäude. @returns {Promise<boolean>} false, wenn die neuen fehlen */
async function chooseHouses(houses) {
  useKit(houses === 'new');
  let ok = true;
  if (houses === 'new') {
    await loadKit().catch((error) => {
      console.warn(error);
      ok = false;
    });
  }
  view?.reset(); // die Bildschleife baut die Stadt gleich neu auf
  return ok;
}

/** Die Stadt als Spielstand, mit dem Vermerk, ob man sie selbst gegründet hat. */
const snapshot = () => ({ ...capture(engine, cityName), ...(own && { own: true }) });

function autosave() {
  sinceSave = 0;
  if (touched && !keepOut) store.write(AUTO_SLOT, snapshot());
}

function changed() {
  if (fromAquarium) {
    fromAquarium = false;
    aquarium.claim();
    spareOld = true;
  }
  if (spareOld) {
    spareOld = false;
    keepOut = !moveOldSave();
  }
  touched = true;
}

/**
 * Wer in einer Aquarium-Stadt weiterbaut, soll die eigene Stadt nicht verlieren:
 * Sie zieht vorher auf einen freien Speicherplatz um.
 * @returns {boolean} false: kein Platz, die alte bleibt wo sie ist
 */
function moveOldSave() {
  const old = store.read(AUTO_SLOT);
  if (!old) return true;
  const free = SLOTS.find((slot) => !store.read(slot));
  const moved = free && store.write(free, old);
  const text = moved
    ? `Deine Stadt „${old.name}“ liegt jetzt auf Speicherplatz ${free}.`
    : 'Alle Speicherplätze sind voll. Sichere diese Stadt selbst mit 💾.';
  notices.show({ text, tone: 'info' }, -1, -1, 'saves');
  return !!moved;
}

function onEvent(name, data) {
  if (name === 'updateDemand') Object.assign(demand, data);
  if (name === 'sendMessage') showMessage(data);
  if (name === 'showBudgetAndWait') showYearEnd();
  if (name === 'makeSound') sounds.play(data.sound);
  if (name === 'startEarthquake') {
    shake();
    sounds.play('quake');
  }
  if (DEBUG && !['simulateRobots', 'simulateChurch', 'updateMap', 'makeSound'].includes(name)) {
    events.unshift(`${name} ${JSON.stringify(data)}`);
    events.length = Math.min(events.length, 6);
  }
}

function showMessage({ messageIndex, x, y }) {
  if (messageIndex === SCENARIO_WON || messageIndex === SCENARIO_LOST) {
    if (messageIndex === SCENARIO_WON) achievements?.scenarioWon();
    dialogs?.scenarioEnd(messageIndex === SCENARIO_WON);
    return;
  }
  const text = message(messageIndex);
  if (text) notices?.show(text, x, y);
}

const percentages = () => [engine.sim.roadPercent, engine.sim.policePercent, engine.sim.firePercent];

/** Die Engine rechnet gerade das Jahr ab. */
function showYearEnd() {
  if (!notices) return;
  const s = engine.sim;
  const now = percentages();
  const costs = Math.trunc(s.roadFund * now[0]) + Math.trunc(s.policeFund * now[1]) + Math.trunc(s.fireFund * now[2]);
  // Reicht das Geld nicht, kürzt die Engine die Prozentsätze selbst.
  if (now.some((value, i) => value < funding[i] - 0.001)) {
    notices.show({ text: 'Die Kasse ist leer: Der Unterhalt wurde gekürzt. Sieh in den Haushalt.', tone: 'alarm' });
  } else if (s.taxFund || costs) {
    const text = `Jahresabschluss: ${numbers.format(s.taxFund)} $ Steuern, ${numbers.format(costs)} $ Unterhalt.`;
    notices.show({ text, tone: 'info' }, -1, -1, 'year');
  }
}

function shake() {
  const canvas = $('map');
  canvas.classList.remove('shake');
  void canvas.offsetWidth; // Animation neu beginnen
  canvas.classList.add('shake');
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
  // Solange ein Fenster offen ist, steht die Zeit.
  const running = !document.querySelector('dialog[open]');
  const dt = Math.max(0, Math.min(now - last, 100)) / 1000;
  const pace = aquarium.watching ? WATCH_SPEED : speed;
  const moving = running && pace > 0;
  budget += running ? dt * pace : 0;
  last = now;
  const steps = Math.floor(budget);
  budget -= steps;
  funding = percentages();
  engine.tick(steps);
  if (aquarium.watching && running) aquarium.advance(steps, dt);
  life.showAlerts(!aquarium.watching);

  sinceSave += dt;
  if (sinceSave >= AUTOSAVE) autosave();

  const redrawn = view.update(engine.map());
  life.update(engine, dt, moving);
  info.update(dt);
  tooltip.update(dt);
  guide.update(dt);
  achievements.update(dt);
  showUndo();
  if (moving) {
    dayClock += dt;
    if (life.has('tornado')) sounds.play('wind');
  }
  // Weich zur Zieldunkelheit, auch wenn man von Hand umschaltet.
  const dark = nightness(dayClock, daylight);
  night = Math.abs(dark - night) < 0.005 ? dark : night + (dark - night) * Math.min(1, dt * 3);
  stage.setNight(night);
  stage.render(now / 1000, redrawn > 0);
  minimap.update(dt);
  renderHud();
  if (DEBUG && now - debugTime > 500) {
    debugTime = now;
    const i = stage.info();
    setText('debug', `${i.fps} fps · ${i.calls} Aufrufe · ${numbers.format(i.triangles)} Dreiecke · ${i.pixels}${i.reduced ? ' · reduziert' : ''}\n${i.gpu}\n${events.join('\n')}`);
  }
  requestAnimationFrame(frame);
}

/** Andere Stadt zeigen. `load` lädt oder erzeugt sie in der Engine. */
function openCity(name, load) {
  autosave(); // die verlassene Stadt nicht verlieren
  touched = false;
  fromAquarium = false;
  spareOld = false;
  keepOut = false;
  guide.stop();
  history.clear();
  own = false;
  achievements.pause();
  aquarium.forget();
  advisor.reset();
  notices.clear();
  cityName = name;
  setText('city-name', name);
  Object.assign(demand, { residential: 0, commercial: 0, industrial: 0 });
  load();
  life.reset();
  view.update(engine.map());
  stage.focus(...view.cityCenter(engine.map()));
  building?.reset();
  info?.reset();
  tooltip?.hide();
}

/** Neue Karte mit Anleitung, die Kamera über einer freien Fläche. */
function openGuided(name = 'Neustadt') {
  openCity(name, () => engine.generate(Math.floor(Math.random() * 100_000), 'LEVEL_EASY', name));
  stage.focus(...tileCenter(...findSite(engine.map())));
  // Ohne laufende Zeit verteilt die Engine keinen Strom.
  if (!speed) document.querySelector('[data-speed="16"]').click();
  own = true;
  guide.start();
}

const openExample = (id) => openCity(CITIES[id], () => engine.loadCity(id));

function loadSave(save) {
  openCity(save.name, () => restore(engine, save));
  own = save.own === true;
  changed();
  notices.show({ text: `„${save.name}“ geladen.`, tone: 'info' }, -1, -1, 'saves');
}

function setUpSaving() {
  const say = (text) => notices.show({ text, tone: 'info' }, -1, -1, 'saves');
  createSavesDialog({
    store,
    current: snapshot,
    bytes: () => engine.saveBytes(),
    cityName: () => cityName,
    onLoad: loadSave,
    onImport(bytes, name) {
      if (!isCityFile(bytes)) return false;
      openCity(name, () => engine.loadBytes(bytes));
      changed();
      return true;
    },
    say,
  });
  $('photo').addEventListener('click', async () => {
    const picture = await stage.photo();
    if (!picture) return say('Das Bild ließ sich nicht erstellen.');
    download(picture, fileName(`${cityName} ${engine.state().year}`, 'png'));
    say('Bild von der Stadt gespeichert.');
  });
  // Beim Wegwischen oder Schließen noch schnell sichern.
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && autosave());
  addEventListener('pagehide', autosave);
}

function setUpGame() {
  notices = createNotices($('notices'), (x, y) => stage.goTo(...tileCenter(x, y)));
  dialogs = createDialogs({
    engine,
    cityName: () => cityName,
    onNewMap(seed, level, name) {
      openCity(name, () => engine.generate(seed, level, name));
      own = true;
    },
    onGuided: openGuided,
    onScenario(id) {
      openCity(SCENARIOS.find((s) => s.engine === id).name, () => engine.loadScenario(id));
      dialogs.scenarioStart(id);
    },
    onExample: openExample,
    onImpossible: (text) => notices.show({ text, tone: 'info' }),
    onChange: changed,
  });
  createSettings({ storage, onHouses: chooseHouses, onOptions: applyOptions });
  achievements = createAchievements({
    engine,
    storage,
    counts: () => own && !aquarium?.watching,
    say: (text, key) => notices.show({ text, tone: 'good' }, -1, -1, key),
  });
  createViewTools({
    onLayer: (id) => (layer = life.setLayer(id)),
    onDaylight(mode) {
      daylight = mode.id;
      notices.show({ text: mode.label, tone: 'info' }, -1, -1, 'daylight');
    },
    onSound(on) {
      music.setMuted(!on);
      sounds.setEnabled(on);
      if (on) sounds.unlock();
    },
  });
}

function showUndo() {
  const entry = history.last();
  $('undo').hidden = !entry || aquarium.watching;
  if (entry) setText('undo', `↩️ Rückgängig: ${entry.label}`);
}

function undo() {
  const done = history.undo();
  if (!done) return;
  changed();
  life.rescan();
  building.reset();
  sounds.play('build');
  notices.show({ text: `${done.label} zurückgenommen, ${numbers.format(done.cost)} $ zurück.`, tone: 'info' }, -1, -1, 'undo');
}

function setUpBuilding() {
  const preview = createPreview();
  view.group.add(preview.group);
  let tool = null;
  let markTool = () => {};
  info = createInfo({ engine, preview });
  let picked = null; // gewähltes Werkzeug; null ist „Ansicht“
  tooltip = createTooltip({
    canvas: $('map'),
    stage,
    engine,
    preview,
    allowed: () => !picked && !document.querySelector('dialog[open]') && !aquarium?.watching,
  });

  function showInfo(info) {
    if (!tool) return;
    const { text, bad } = buildMessage(tool, info);
    setText('message', text);
    $('message').classList.toggle('bad', bad);
  }

  history = createHistory(engine);
  $('undo').addEventListener('click', undo);
  addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
    if (document.querySelector('dialog[open]') || aquarium.watching) return;
    event.preventDefault();
    undo();
  });
  building = createBuildInput({
    canvas: $('map'),
    stage,
    preview,
    engine,
    history,
    onTool(selected) {
      const asking = selected?.id === 'info';
      picked = selected;
      tooltip.hide();
      tool = asking ? null : selected;
      markTool(selected?.id ?? null);
      $('status').hidden = !tool;
      if (selected) $('hint').hidden = true;
      if (asking) info.open();
      else info.close();
      showInfo({});
    },
    onInspect: (x, y) => info.show(x, y),
    onInfo(info) {
      if (info.result) sounds.play(!info.result.count ? 'UhUh' : tool.id === 'bulldoze' ? 'demolish' : 'build');
      if (info.result?.count) {
        changed();
        life.rescan();
      }
      showInfo(info);
    },
  });
  markTool = createToolbar($('tools'), (id, clicked) => {
    building.select(id);
    // Nach einem Klick gehören Leertaste und Pfeiltasten wieder der Karte.
    if (clicked) $('map').focus({ preventScroll: true });
  });
  markTool(null);
}

function setUpAquarium() {
  aquarium = createAquarium({
    engine,
    stage,
    openCity(name, load) {
      openCity(name, load);
      fromAquarium = true;
    },
    onEnter() {
      building.select(null);
      guide.stop();
      history.clear(); // ab jetzt baut die KI
      autosave(); // eigene Änderungen sichern, ab jetzt baut die KI
      touched = false;
    },
    onLeave() {
      notices.clear();
      notices.show({ text: 'Jetzt baust du. Mit 🐠 macht die KI weiter.', tone: 'info' }, -1, -1, 'aquarium');
      $('map').focus({ preventScroll: true });
    },
  });
  $('menu-aquarium').addEventListener('click', () => aquarium.enter());
}

/**
 * @param {object} [save]  Spielstand zum Weiterspielen
 * @param {boolean} [watch]  gleich ins Aquarium
 * @param {boolean} [learn]  neue Karte mit „Erste Schritte“
 */
function startGame(save, watch = false, learn = false) {
  sounds.unlock(); // geht nur aus einem Klick heraus
  // Ab jetzt auch ohne Netz. Beim Entwickeln würde der Zwischenspeicher stören.
  if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch((error) => console.warn('Kein Offline-Speicher:', error));
  $('title').hidden = true;
  $('game').hidden = false;
  document.body.classList.add('playing');
  try {
    view = new CityView();
    stage = createStage($('map'), view);
    life = createLife(view);
  } catch (error) {
    console.error(error);
    $('hint').textContent = 'Dein Browser kann die 3D-Karte nicht anzeigen (WebGL fehlt).';
    return;
  }
  guide = createGuide({ engine });
  minimap = createMinimap({ engine, stage, layer: () => layer });
  setUpBuilding();
  setUpGame();
  setUpSaving();
  setUpAquarium();
  advisor = createAdvisor({ engine });
  applyOptions(readOptions(storage)); // noch im Klick, damit die Musik starten darf
  if (save) loadSave(save);
  else if (watch) aquarium.enter();
  else if (learn) {
    openGuided();
    spareOld = true; // eine gespeicherte Stadt nicht überschreiben
  } else openExample(START_CITY);
  $('debug').hidden = !DEBUG;
  if (DEBUG) window.kleiki = { engine, view, stage, life, sounds, music, aquarium };
  // Handys stellen den Ton manchmal wieder ab, die nächste Berührung weckt ihn.
  addEventListener('pointerdown', () => {
    if (sounds.enabled) sounds.unlock();
    music.unlock();
  });
  // Den Bedienhinweis nach der ersten Berührung der Karte ausblenden.
  $('map').addEventListener('pointerdown', () => setTimeout(() => ($('hint').hidden = true), 4000), { once: true });
  requestAnimationFrame((now) => {
    last = now;
    requestAnimationFrame(frame);
  });
}

for (const button of document.querySelectorAll('[data-speed]')) {
  button.addEventListener('click', () => {
    speed = Number(button.dataset.speed);
    for (const other of document.querySelectorAll('[data-speed]')) other.classList.toggle('on', other === button);
  });
}
// Cheat: zweimal schnell auf das „o“ in „Town“. Zwei Klicks statt „dblclick“,
// damit es auch mit dem Finger geht.
let cheatTap = -Infinity;
$('cheat').addEventListener('click', (event) => {
  if (event.timeStamp - cheatTap > 500) {
    cheatTap = event.timeStamp;
    return;
  }
  cheatTap = -Infinity;
  engine.sim.totalFunds += 10_000;
  changed();
  notices?.show({ text: '💰 10.000 $ geschenkt.', tone: 'good' }, -1, -1, 'cheat');
});
$('about-open').addEventListener('click', () => $('about').showModal());
$('start').addEventListener('click', () => startGame());
$('watch').addEventListener('click', () => startGame(null, true));
$('learn').addEventListener('click', () => startGame(null, false, true));

const resumable = store.read(AUTO_SLOT);
if (resumable) {
  $('resume').textContent = `Weiterspielen: ${resumable.name}`;
  $('resume-detail').textContent = describe(resumable);
  $('resume').hidden = false;
  $('resume-detail').hidden = false;
  $('start').classList.add('secondary');
  $('resume').addEventListener('click', () => startGame(resumable));
}

try {
  engine = await createEngine({
    createModule,
    locateFile: (file) => (file.endsWith('.wasm') ? wasmUrl : dataUrl),
    onEvent,
  });
  // Klappt das Laden nicht, gibt es die klassischen Gebäude.
  await chooseHouses(readHouses(storage));
  $('start').textContent = resumable ? 'Neu anfangen' : 'Stadt starten';
  $('start').disabled = false;
  $('watch').disabled = false;
  $('learn').disabled = false;
  $('resume').disabled = false;
} catch (error) {
  console.error(error);
  $('start').textContent = 'Die Engine konnte nicht geladen werden';
}
