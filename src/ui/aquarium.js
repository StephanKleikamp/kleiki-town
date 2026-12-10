// SPDX-License-Identifier: GPL-3.0-or-later
// Aquarium-Modus: Die Bau-KI baut, die Kamera kreist, man schaut zu. Ein Tippen
// holt die Leisten zurück, dann baut man selbst weiter.
import { createMayor, survey } from '../ai/mayor.js';
import { tileCenter } from '../render/cityView.js';

export const WATCH_SPEED = 64; // Simulationsschritte pro Sekunde
const BUILD_EVERY = 24; // so viele Simulationsschritte je Bauschritt
const MAX_YEARS = 80; // dann beginnt eine neue Stadt
const FULL_YEARS = 10; // ebenso, wenn so lange kein Platz mehr ist
const WIDE = 22; // Sekunden Überblick
const CLOSE = 14; // Sekunden Nahaufnahme der Baustelle
const NAMES = ['Seeblick', 'Fischbach', 'Korallenfeld', 'Muschelhausen', 'Wellingen', 'Buntbarsch', 'Algenau', 'Perlmund', 'Kiesgrund', 'Strömingen'];

const numbers = new Intl.NumberFormat('de-DE');
const $ = (id) => document.getElementById(id);

/**
 * @param {object} options
 * @param {object} options.engine
 * @param {object} options.stage
 * @param {(name: string, load: () => void) => void} options.openCity  neue Stadt zeigen
 * @param {() => void} options.onEnter  das Zuschauen beginnt
 * @param {() => void} options.onLeave  jemand will selbst bauen
 */
export function createAquarium({ engine, stage, openCity, onEnter, onLeave }) {
  let mayor = null; // gehört zur gezeigten Stadt
  let watching = false;
  let claimed = false; // selbst weitergebaut: diese Stadt wird nicht ersetzt
  let disasters = true; // Einstellung von vorher
  let ticks = 0;
  let startYear = 0;
  let fullSince = null;
  let shot = null; // wohin die Kamera gerade fliegt
  let shotLeft = 0;
  let close = false;
  let wakeLock = null;

  function newCity() {
    const seed = 1 + Math.floor(Math.random() * 100_000);
    const name = NAMES[seed % NAMES.length];
    openCity(name, () => engine.generate(seed, 'LEVEL_EASY', name));
    engine.setDisasters(false); // ein Aquarium ist ruhig
    mayor = createMayor(engine, { seed });
    claimed = false;
    ticks = BUILD_EVERY; // sofort der erste Bauschritt
    startYear = engine.state().year;
    fullSince = null;
    shot = null;
    close = false;
    stage.focus(...tileCenter(...mayor.core));
    $('aquarium-name').textContent = name;
  }

  /** Überblick über die ganze Stadt oder Blick auf die letzte Baustelle. */
  function aim() {
    if (close) return { at: tileCenter(...mayor.focus), distance: 26 };
    const { centers } = survey(engine.map());
    if (!centers.length) return { at: tileCenter(...mayor.core), distance: 34 };
    const x = centers.reduce((sum, c) => sum + c.x, 0) / centers.length;
    const y = centers.reduce((sum, c) => sum + c.y, 0) / centers.length;
    const far = centers.map((c) => Math.hypot(c.x - x, c.y - y)).sort((a, b) => a - b);
    const radius = far[Math.floor(far.length * 0.85)];
    return { at: tileCenter(x, y), distance: Math.min(95, 30 + radius * 1.6) };
  }

  async function keepAwake() {
    try {
      wakeLock = await navigator.wakeLock?.request('screen');
      if (!watching) wakeLock?.release();
    } catch {
      // dann darf der Bildschirm eben ausgehen
    }
  }

  function enter() {
    if (watching) return;
    disasters = engine.disasters;
    onEnter();
    if (mayor) engine.setDisasters(false);
    else newCity();
    watching = true;
    stage.controls.enabled = false;
    shot = null;
    shotLeft = 0;
    document.body.classList.add('watching');
    $('aquarium').hidden = false;
    $('aquarium').focus({ preventScroll: true });
    document.documentElement.requestFullscreen?.().catch(() => {});
    keepAwake();
  }

  function leave() {
    if (!watching) return;
    watching = false;
    stage.controls.enabled = true;
    engine.setDisasters(disasters);
    document.body.classList.remove('watching');
    $('aquarium').hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    wakeLock?.release().catch(() => {});
    onLeave();
  }

  $('aquarium').addEventListener('click', leave);
  addEventListener('keydown', (event) => event.key === 'Escape' && leave());
  addEventListener('visibilitychange', () => watching && document.visibilityState === 'visible' && keepAwake());

  return {
    enter,
    leave,
    get watching() {
      return watching;
    },
    /** Eine andere Stadt wurde geöffnet, die KI kennt sie nicht. */
    forget() {
      mayor = null;
    },
    /** Der Spieler hat selbst etwas verändert. */
    claim() {
      claimed = true;
    },

    /** Einmal je Bild: bauen und die Kamera bewegen. */
    advance(steps, seconds) {
      ticks += steps;
      while (ticks >= BUILD_EVERY) {
        ticks -= BUILD_EVERY;
        mayor.step();
      }
      const { year, population } = engine.state();
      if (mayor.full) fullSince ??= year;
      const done = year - startYear >= MAX_YEARS || (fullSince !== null && year - fullSince >= FULL_YEARS);
      if (done && !claimed) newCity();

      shotLeft -= seconds;
      if (!shot || shotLeft <= 0) {
        close = shot ? !close : false;
        shot = aim();
        shotLeft = close ? CLOSE : WIDE;
      }
      stage.fly(seconds, ...shot.at, shot.distance);

      const text = `Jahr ${year} · ${numbers.format(population)} Einwohner`;
      if ($('aquarium-stats').textContent !== text) $('aquarium-stats').textContent = text;
    },
  };
}
