// SPDX-License-Identifier: GPL-3.0-or-later
// Werkzeugleiste und die Meldungszeile darüber.
import { TOOLS } from '../build/tools.js';

const numbers = new Intl.NumberFormat('de-DE');
const money = (value) => `${numbers.format(value)} $`;

/**
 * @param {HTMLElement} bar
 * @param {(id: string|null, clicked: boolean) => void} onSelect  clicked: mit Maus oder Finger
 * @returns {(id: string|null) => void} markiert das gewählte Werkzeug
 */
export function createToolbar(bar, onSelect) {
  const entries = [{ id: null, label: 'Ansicht', icon: '✋' }, { id: 'info', label: 'Info', icon: 'ℹ️' }, ...TOOLS];
  const buttons = entries.map((tool) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.tool = tool.id ?? '';
    for (const [name, text] of [['icon', tool.icon], ['name', tool.label], ['price', tool.cost ? money(tool.cost) : '']]) {
      const span = document.createElement('span');
      span.className = name;
      span.textContent = text;
      if (name === 'icon') span.ariaHidden = 'true';
      button.append(span);
    }
    button.addEventListener('click', (event) => onSelect(tool.id, event.detail > 0));
    bar.append(button);
    return button;
  });

  return (id) => {
    for (const button of buttons) {
      const on = button.dataset.tool === (id ?? '');
      button.classList.toggle('on', on);
      button.ariaPressed = String(on);
      if (on) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };
}

const REASONS = {
  money: 'Dafür reicht das Geld nicht',
  bulldoze: 'Hier musst du erst abreißen',
  blocked: 'Hier kann man nicht bauen',
  same: 'Das ist hier schon gebaut',
};

/**
 * Text der Meldungszeile.
 * @returns {{text: string, bad: boolean}}
 */
export function buildMessage(tool, { plan, result } = {}) {
  const demolish = tool.id === 'bulldoze';
  const info = result ?? plan;
  if (!info) {
    const price = `${money(tool.cost)}${tool.line ? ' je Feld' : ''}`;
    return { text: [tool.label, price, tool.note].filter(Boolean).join(' · '), bad: false };
  }
  if (info.reason) {
    let text = demolish && info.reason !== 'money' ? 'Hier gibt es nichts abzureißen' : REASONS[info.reason];
    if (plan && info.reason === 'money') text += `: kostet ${money(plan.cost)}`;
    if (result?.count) text = `Das Geld hat nur für ${result.count} ${result.count === 1 ? 'Feld' : 'Felder'} gereicht`;
    return { text, bad: true };
  }
  if (result) return { text: `${demolish ? 'Abgerissen' : 'Gebaut'} für ${money(result.cost)}`, bad: false };
  const fields = `${plan.count} ${plan.count === 1 ? 'Feld' : 'Felder'}`;
  let what = tool.line ? fields : tool.label;
  if (demolish) what = plan.count === 1 ? 'Abreißen' : `${fields} abreißen`;
  return { text: `${what} · ${money(plan.cost)}`, bad: false };
}
