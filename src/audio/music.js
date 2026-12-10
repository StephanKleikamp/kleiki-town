// SPDX-License-Identifier: GPL-3.0-or-later
// Ruhige Hintergrundmusik, nur auf Wunsch (Einstellungen). Die Stücke sind
// gemeinfrei (CC0, siehe public/lizenzen/Musik-CC0.txt) und werden erst
// geladen, wenn jemand die Musik einschaltet.
// Die Lautstärke gleicht die Stücke an (gemessen: −18, −16 und −20 dB) und
// hält die Musik leiser als die Geräusche der Stadt.
const TRACKS = [
  { file: '/music/new-town.mp3', volume: 0.31 },
  { file: '/music/quaint-town.mp3', volume: 0.26 },
  { file: '/music/town-one.mp3', volume: 0.4 },
];

export function createMusic() {
  let audio = null;
  let wanted = false;
  let muted = false;
  let track = Math.floor(Math.random() * TRACKS.length);

  function load() {
    audio.src = TRACKS[track].file;
    audio.volume = TRACKS[track].volume;
  }

  function play() {
    // Browser erlauben Ton erst nach einer Berührung, dann klappt es beim nächsten Mal.
    audio.play().catch(() => {});
  }

  function update() {
    if (!wanted || muted || document.hidden) {
      audio?.pause();
      return;
    }
    if (!audio) {
      audio = new Audio();
      load();
      audio.addEventListener('ended', () => {
        track = (track + 1) % TRACKS.length;
        load();
        update();
      });
    }
    if (audio.paused) play();
  }

  document.addEventListener('visibilitychange', update);

  return {
    setWanted(on) {
      wanted = on;
      update();
    },
    /** Der Lautsprecher-Knopf schaltet auch die Musik stumm. */
    setMuted(on) {
      muted = on;
      update();
    },
    unlock: update,
    get playing() {
      return audio !== null && !audio.paused;
    },
    get track() {
      return audio?.src ?? '';
    },
  };
}
