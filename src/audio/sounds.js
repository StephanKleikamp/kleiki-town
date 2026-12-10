// SPDX-License-Identifier: GPL-3.0-or-later
// Alle Geräusche entstehen im Browser (Web Audio), es gibt keine Tondateien.

// Frühestens so viele Sekunden später wieder dasselbe Geräusch.
const PAUSE = {
  Siren: 5, Monster: 2.5, FogHornLow: 8, HonkHonkLow: 4, HonkHonkMed: 4, HonkHonkHigh: 4,
  HeavyTraffic: 6, ExplosionHigh: 0.3, ExplosionLow: 0.6, wind: 1.6, quake: 3, build: 0.08, demolish: 0.12, UhUh: 0.3, Sorry: 0.3,
};

export function createSounds() {
  let context = null;
  let output = null;
  let hiss = null; // eine Sekunde Rauschen für Knall und Wind
  let enabled = true;
  const last = {};
  const played = {};

  /** Hüllkurve bis zum Ausgang. Gibt den Eingang zurück. */
  function envelope(start, length, volume, attack = 0.01) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(output);
    return gain;
  }

  function play(source, nodes, start, length) {
    source.start(start);
    source.stop(start + length + 0.05);
    // Sonst sammeln sich die Knoten bis zum nächsten Aufräumen des Browsers.
    source.onended = () => [source, ...nodes].forEach((node) => node.disconnect());
  }

  function tone(type, from, to, start, length, volume, attack) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = envelope(start, length, volume, attack);
    oscillator.connect(gain);
    play(oscillator, [gain], start, length);
    return oscillator;
  }

  function noise(from, to, start, length, volume, attack, type = 'lowpass') {
    const source = context.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = envelope(start, length, volume, attack);
    source.connect(filter).connect(gain);
    play(source, [filter, gain], start, length);
  }

  const honk = (pitch) => (t) => {
    for (const at of [0, 0.22]) {
      tone('square', pitch, pitch, t + at, 0.16, 0.05);
      tone('square', pitch * 1.26, pitch * 1.26, t + at, 0.16, 0.04);
    }
  };

  const RECIPES = {
    build(t) {
      tone('sine', 190, 70, t, 0.14, 0.3);
      noise(3000, 800, t, 0.07, 0.12);
    },
    demolish(t) {
      noise(1800, 200, t, 0.35, 0.28);
      tone('triangle', 110, 40, t, 0.25, 0.2);
    },
    UhUh(t) {
      tone('square', 220, 200, t, 0.12, 0.06);
      tone('square', 165, 150, t + 0.15, 0.18, 0.06);
    },
    Sorry(t) {
      RECIPES.UhUh(t);
    },
    ExplosionHigh(t) {
      noise(2600, 150, t, 0.7, 0.4);
      tone('sine', 120, 35, t, 0.5, 0.35);
    },
    ExplosionLow(t) {
      noise(900, 60, t, 1.3, 0.5, 0.03);
      tone('sine', 70, 28, t, 1.1, 0.45);
    },
    Siren(t) {
      for (let i = 0; i < 3; i++) {
        tone('sawtooth', 560, 880, t + i * 0.7, 0.36, 0.05, 0.08);
        tone('sawtooth', 880, 560, t + i * 0.7 + 0.35, 0.36, 0.05, 0.08);
      }
    },
    Monster(t) {
      for (const [pitch, at] of [[130, 0], [96, 0.45]]) {
        tone('sawtooth', pitch, pitch * 0.45, t + at, 0.8, 0.2, 0.08);
        tone('sawtooth', pitch * 1.06, pitch * 0.5, t + at, 0.8, 0.14, 0.08);
        noise(600, 200, t + at, 0.7, 0.12, 0.08);
      }
    },
    FogHornLow(t) {
      tone('sawtooth', 104, 98, t, 1.4, 0.07, 0.2);
      tone('sawtooth', 131, 124, t, 1.4, 0.05, 0.2);
    },
    HonkHonkLow: honk(262),
    HonkHonkMed: honk(370),
    HonkHonkHigh: honk(494),
    // Der Hubschrauber meldet Stau: Knattern.
    HeavyTraffic(t) {
      for (let i = 0; i < 10; i++) noise(420, 160, t + i * 0.09, 0.07, 0.16);
    },
    wind(t) {
      noise(300, 900, t, 1.1, 0.14, 0.5, 'bandpass');
      noise(800, 250, t + 0.9, 1.0, 0.12, 0.4, 'bandpass');
    },
    quake(t) {
      noise(180, 50, t, 2.2, 0.6, 0.15);
      tone('sine', 48, 30, t, 2.0, 0.4, 0.2);
    },
  };

  return {
    /** Muss aus einem Klick heraus aufgerufen werden, sonst bleibt der Browser stumm. */
    unlock() {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Context) return;
      try {
        if (!context) {
          context = new Context();
          output = context.createDynamicsCompressor(); // fängt Spitzen ab, wenn viel zugleich knallt
          output.connect(context.destination);
          hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
          const data = hiss.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        context.resume().catch(() => {});
      } catch (error) {
        console.warn('Kein Ton möglich:', error);
        context = null;
      }
    },

    /** Name wie in der Engine ("Siren") oder "build", "demolish", "wind", "quake". */
    play(name) {
      const recipe = RECIPES[name];
      if (!recipe || !enabled || context?.state !== 'running') return;
      const now = context.currentTime;
      if (now - (last[name] ?? -99) < (PAUSE[name] ?? 0.4)) return;
      last[name] = now;
      played[name] = (played[name] ?? 0) + 1;
      recipe(now);
    },

    setEnabled(on) {
      enabled = on;
      if (!context) return;
      if (on) context.resume().catch(() => {});
      else context.suspend().catch(() => {});
    },

    get enabled() {
      return enabled;
    },

    /** Für Tests: was bisher erklungen ist. */
    info: () => ({ state: context?.state ?? 'none', played: { ...played } }),
  };
}
