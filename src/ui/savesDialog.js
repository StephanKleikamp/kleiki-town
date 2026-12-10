// SPDX-License-Identifier: GPL-3.0-or-later
// Das Fenster "Speichern und Laden": Plätze im Browser und Dateien.
import { AUTO_SLOT, fileName, nameFromFile, SLOTS } from '../game/saves.js';
import { MONTHS } from '../game/texts.js';
import { download } from './download.js';

const $ = (id) => document.getElementById(id);
const numbers = new Intl.NumberFormat('de-DE');
const when = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const LARGEST_FILE = 100_000; // eine Stadt hat höchstens 51 KB

/** Spieldatum, Einwohner und Kasse eines Spielstands in einer Zeile. */
export const describe = (save) =>
  `${MONTHS[save.month]} ${save.year} · ${numbers.format(save.population)} Einwohner · ${numbers.format(save.funds)}\u00a0$`; // „$“ nicht allein umbrechen

function create(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

/**
 * @param {object} options
 * @param {ReturnType<import('../game/saves.js').createStore>} options.store
 * @param {() => object} options.current  die laufende Stadt als Spielstand
 * @param {() => Uint8Array} options.bytes  die laufende Stadt als .cty-Datei
 * @param {() => string} options.cityName
 * @param {(save: object) => void} options.onLoad
 * @param {(bytes: Uint8Array, name: string) => boolean} options.onImport  false: keine Stadt-Datei
 * @param {(text: string) => void} options.say  kurze Meldung im Spiel
 */
export function createSavesDialog({ store, current, bytes, cityName, onLoad, onImport, say }) {
  function problem(text) {
    $('save-problem').textContent = text;
    $('save-problem').hidden = !text;
  }

  function button(parent, action, label, onClick) {
    const element = create('button', label);
    element.type = 'button';
    element.dataset.action = action;
    element.addEventListener('click', onClick);
    parent.append(element);
    return element;
  }

  /** Erst beim zweiten Tippen: für alles, was einen Spielstand vernichtet. */
  function carefulButton(parent, action, label, onClick) {
    const element = button(parent, action, label, () => {
      if (element.classList.contains('sure')) return onClick();
      element.classList.add('sure');
      element.textContent = 'Wirklich?';
    });
  }

  function write(slot) {
    const ok = store.write(slot, current());
    render();
    problem(ok ? '' : 'Dein Browser lässt kein Speichern zu (privates Fenster oder voller Speicher). Lade die Stadt als Datei herunter.');
  }

  function row(slot) {
    const save = store.read(slot);
    const item = create('li');
    item.dataset.slot = slot;
    const label = slot === AUTO_SLOT ? 'Automatisch' : `Platz ${slot}`;
    const text = create('div');
    text.append(
      create('strong', `${label}: ${save ? save.name : 'leer'}`),
      create('small', save ? `${describe(save)} · gespeichert ${when.format(save.savedAt)}` : ''),
    );
    const actions = create('div', undefined, 'actions');
    if (save) {
      button(actions, 'load', 'Laden', () => {
        $('saves').close();
        onLoad(save);
      });
    }
    if (slot !== AUTO_SLOT) {
      if (!save) button(actions, 'save', 'Hier speichern', () => write(slot));
      else {
        carefulButton(actions, 'save', 'Überschreiben', () => write(slot));
        carefulButton(actions, 'delete', 'Löschen', () => {
          store.remove(slot);
          render();
        });
      }
    }
    item.append(text, actions);
    return item;
  }

  function render() {
    const slots = store.read(AUTO_SLOT) ? [AUTO_SLOT, ...SLOTS] : SLOTS;
    $('slot-list').replaceChildren(...slots.map(row));
  }

  $('menu-save').addEventListener('click', () => {
    render();
    problem('');
    $('saves').showModal();
  });

  $('export').addEventListener('click', () => {
    download(new Blob([bytes()], { type: 'application/octet-stream' }), fileName(cityName(), 'cty'));
  });

  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', async () => {
    const [file] = $('import-file').files;
    $('import-file').value = ''; // dieselbe Datei soll sich noch einmal wählen lassen
    if (!file) return;
    const content = file.size <= LARGEST_FILE ? new Uint8Array(await file.arrayBuffer()) : null;
    if (content && onImport(content, nameFromFile(file.name))) {
      $('saves').close();
      say(`„${file.name}“ geöffnet.`);
    } else {
      problem(`„${file.name}“ ist keine Stadt-Datei (.cty).`);
    }
  });
}
