// SPDX-License-Identifier: GPL-3.0-or-later
// Der KI-Berater: nimmt die Zahlen einer Stadt, fragt Groq und gibt ein paar
// Tipps zurück. Ohne Abhängigkeiten. Speichert nichts und protokolliert weder
// Anfragen noch Adressen.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { clean } from '../src/game/adviceFields.js';
import { PROBLEMS } from '../src/game/texts.js';

const GROQ = 'https://api.groq.com/openai/v1/chat/completions';
const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const MAX_BODY = 2000;
const MINUTE = 60_000;
// Das Groq-Kontingent teilen sich mehrere Apps, deshalb knapp.
export const LIMITS = {
  client: { count: 5, window: 10 * MINUTE },
  all: { count: 4, window: MINUTE },
  day: { count: 300, window: 24 * 60 * MINUTE },
};

const SYSTEM = `Du bist der Stadtberater im Städtebau-Spiel Kleiki-Town und sprichst die Person, die spielt, mit „du“ an.
Antworte auf Deutsch in höchstens 90 Wörtern: zuerst ein Satz zur Lage der Stadt, dann genau drei konkrete Tipps als Zeilen, die mit „1.“, „2.“ und „3.“ beginnen, das Dringendste zuerst. Kein Markdown. Erfinde keine Zahlen und keine Spielfunktionen.
Du kennst nur die genannten Zahlen und siehst weder Karte noch Namen: Sage nichts über Lage, Landschaft, Flüsse oder wo etwas steht.
Die Werkzeuge heißen: Wohnen, Gewerbe, Industrie, Straße, Schiene, Strom, Park, Polizei, Feuerwehr, Kohlestrom, Atomstrom, Stadion, Hafen, Flughafen, Abriss. Steuersatz und Unterhalt stellt man im „Haushalt“ ein.
Spielregeln:
- Ist der Unterhalt höher als die Einnahmen, leert sich die Kasse. Das ist dringend, vor allem bei wenig Geld: Steuern leicht erhöhen oder weniger Neues bauen, bis wieder genug hereinkommt.
- Gebiete wachsen nur mit Strom und einer Straße daneben.
- Haben einzelne Gebiete keinen Strom, fehlt meist nur die Leitung (Werkzeug „Strom“). Ein neues Kraftwerk braucht es erst, wenn die vorhandenen nicht für alle Gebiete reichen.
- Von einer Art mit hoher Nachfrage mehr ausweisen, bei Nachfrage unter null nichts davon.
- Ein Steuersatz über 8 % bremst das Wachstum, unter 7 % fördert er es.
- Industrie und Verkehr verschmutzen, Wohnen gehört weit weg davon. Schienen entlasten Straßen.
- Polizeiwachen senken die Kriminalität, Parks machen die Nachbarschaft wertvoller, Feuerwachen helfen gegen Brände.
- Ein Kohlekraftwerk versorgt etwa 50 Gebiete, ein Atomkraftwerk etwa 150.
- Große Städte wachsen erst weiter mit Stadion (Wohnen), Flughafen (Gewerbe) oder Hafen (Industrie).`;

const n = (value) => value.toLocaleString('de-DE');
const sign = (value) => (value > 0 ? `+${n(value)}` : n(value));

/** Die Zahlen als lesbarer Text für das Sprachmodell. */
export function describe(f) {
  const needs = [f.needsStadium && 'ein Stadion', f.needsAirport && 'einen Flughafen', f.needsPort && 'einen Hafen'].filter(Boolean);
  const complaints = f.problems.map(([id, percent]) => `${PROBLEMS[id]} (${percent} %)`);
  return [
    `Jahr ${f.year}, ${n(f.population)} Einwohner (${sign(f.populationChange)} im letzten Jahr).`,
    `Bewertung ${f.score} von 1000, ${f.approval} % sind zufrieden.`,
    `Kasse ${n(f.funds)} $. Steuersatz ${f.tax} %, Einnahmen etwa ${n(f.income)} $ und Unterhalt ${n(f.costs)} $ im Jahr.`,
    `Unterhalt bezahlt: Straßen ${f.roadFunding} %, Polizei ${f.policeFunding} %, Feuerwehr ${f.fireFunding} %.`,
    `Nachfrage von -100 bis +100: Wohnen ${sign(f.demandHomes)}, Gewerbe ${sign(f.demandShops)}, Industrie ${sign(f.demandFactories)}.`,
    `Gebiete: ${f.homes} Wohnen, ${f.shops} Gewerbe, ${f.factories} Industrie. Ohne Strom: ${f.unpowered}.`,
    `Kraftwerke: ${f.powerPlants}, Polizeiwachen: ${f.policeStations}, Feuerwachen: ${f.fireStations}.`,
    `Durchschnitt (0 ist gut, 255 sehr schlecht): Kriminalität ${f.crime}, Verschmutzung ${f.pollution}, Verkehr ${f.traffic}.`,
    needs.length ? `Zum Weiterwachsen fehlt: ${needs.join(', ')}.` : '',
    complaints.length ? `Die Bürger beklagen: ${complaints.join(', ')}.` : '',
  ].filter(Boolean).join('\n');
}

/** Falls das Modell doch Markdown schreibt. */
export const plain = (text) =>
  text.replace(/\*\*|__|`/g, '').replace(/^[ \t]*#+[ \t]*/gm, '').replace(/^[ \t]*[*•-][ \t]+/gm, '• ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);

/** Zählt Anfragen in einem gleitenden Zeitfenster. */
function counter({ count, window }) {
  const seen = new Map();
  return {
    /** @returns {number} 0, wenn erlaubt, sonst Sekunden bis zum nächsten Versuch */
    wait(key, now) {
      const times = (seen.get(key) ?? []).filter((t) => now - t < window);
      seen.set(key, times);
      return times.length < count ? 0 : Math.ceil((times[0] + window - now) / 1000);
    },
    add(key, now) {
      seen.get(key).push(now);
    },
    sweep(now) {
      for (const [key, times] of seen) if (times.every((t) => now - t >= window)) seen.delete(key);
    },
  };
}

export function createAdvisor({ key, fetch = globalThis.fetch, now = Date.now }) {
  // Adressen nur als Kurzwert mit zufälligem Zusatz, nur im Arbeitsspeicher.
  const salt = randomBytes(16);
  const client = counter(LIMITS.client);
  const all = counter(LIMITS.all);
  const day = counter(LIMITS.day);
  setInterval(() => [client, all, day].forEach((c) => c.sweep(now())), MINUTE).unref();

  async function ask(text) {
    for (const model of MODELS) {
      try {
        const response = await fetch(GROQ, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }],
            temperature: 0.6,
            reasoning_effort: 'low',
            max_completion_tokens: 1000,
          }),
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) {
          console.warn(`Groq ${model}: Status ${response.status}`);
          continue;
        }
        const answer = plain((await response.json()).choices?.[0]?.message?.content ?? '');
        if (answer) return answer;
      } catch (error) {
        console.warn(`Groq ${model}: ${error.name}`);
      }
    }
    return null;
  }

  function reply(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }

  return createServer(async (req, res) => {
    if (req.url !== '/api/berater') return reply(res, 404, { error: 'unknown' });
    if (req.method !== 'POST') return reply(res, 405, { error: 'method' });
    // Fremde Webseiten können diesen Inhaltstyp nicht ohne Erlaubnis schicken.
    if (!req.headers['content-type']?.startsWith('application/json')) return reply(res, 415, { error: 'type' });

    let body = '';
    try {
      for await (const chunk of req) {
        body += chunk;
        if (body.length > MAX_BODY) return reply(res, 413, { error: 'size' });
      }
    } catch {
      return; // Verbindung abgebrochen
    }
    let facts = null;
    try {
      facts = clean(JSON.parse(body));
    } catch {
      // kein JSON
    }
    if (!facts) return reply(res, 400, { error: 'facts' });
    if (!key) return reply(res, 503, { error: 'off' });

    const time = now();
    const who = createHash('sha256').update(salt).update(String(req.headers['x-real-ip'] ?? req.socket.remoteAddress)).digest('base64');
    const limits = [[client, who], [all, ''], [day, '']];
    const seconds = Math.max(...limits.map(([c, k]) => c.wait(k, time)));
    if (seconds) return reply(res, 429, { error: 'wait', seconds });
    for (const [c, k] of limits) c.add(k, time);

    const text = await ask(describe(facts));
    return text ? reply(res, 200, { text }) : reply(res, 502, { error: 'groq' });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const key = process.env.GROQ_API_KEY;
  if (!key) console.warn('GROQ_API_KEY fehlt, der Berater ist aus.');
  // Fester Port wie in nginx.conf. Nicht PORT lesen: Coolify setzt das auf den Port von nginx.
  createAdvisor({ key }).listen(3110, '127.0.0.1');
}
