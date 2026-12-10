// SPDX-License-Identifier: GPL-3.0-or-later
// Das Fenster „Berater“. Erst ein Druck auf den Knopf schickt die Zahlen der
// Stadt an den eigenen Server, der Groq fragt.
import { facts } from '../game/advice.js';

const $ = (id) => document.getElementById(id);

function problem(status, data) {
  if (status === 429) {
    const minutes = Math.ceil((data.seconds ?? 60) / 60);
    return `Der Berater hat gerade viel zu tun. Frag in ${minutes === 1 ? 'einer Minute' : `${minutes} Minuten`} noch einmal.`;
  }
  return 'Der Berater ist gerade nicht erreichbar. Versuch es später noch einmal.';
}

export function createAdvisor({ engine }) {
  const button = $('advisor-ask');
  const answer = $('advisor-answer');
  let city = 0; // zählt Städtewechsel, damit alte Antworten verschwinden

  async function ask() {
    const asked = city;
    button.disabled = true;
    answer.textContent = 'Der Berater sieht sich deine Stadt an …';
    let text;
    try {
      const response = await fetch('/api/berater', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(facts(engine)),
        signal: AbortSignal.timeout(50_000),
      });
      const data = await response.json().catch(() => ({}));
      text = response.ok && data.text ? data.text : problem(response.status, data);
    } catch {
      text = navigator.onLine ? problem(0, {}) : 'Der Berater braucht eine Internetverbindung.';
    }
    button.disabled = false;
    if (asked !== city) return;
    answer.textContent = text;
    button.textContent = 'Noch einmal fragen';
  }

  button.addEventListener('click', ask);
  $('menu-advisor').addEventListener('click', () => $('advisor').showModal());

  return {
    reset() {
      city++;
      answer.textContent = '';
      button.textContent = 'Berater fragen';
    },
  };
}
