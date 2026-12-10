// SPDX-License-Identifier: GPL-3.0-or-later
// Kleines Liniendiagramm in SVG: Legende mit Werten, Namen am Linienende,
// Zeiger zum Ablesen und eine Tabelle für alle, die lieber Zahlen lesen.

const SVG = 'http://www.w3.org/2000/svg';
const HEIGHT = 170;
const NAMES = 100; // Platz rechts für die Namen an den Linien
const SAMPLES = 120;

function element(parent, tag, attributes = {}, text) {
  const node = parent.ownerDocument.createElementNS(parent.namespaceURI === SVG || tag === 'svg' ? SVG : parent.namespaceURI, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

/**
 * @param {HTMLElement} box
 * @param {object} options
 * @param {string} options.title
 * @param {{name: string, kind: string, values: number[]}[]} options.series  je 120 Werte, ältester zuerst
 * @param {number} options.years        Zeitraum der Werte
 * @param {number} [options.max]        feste Obergrenze, sonst aus den Daten
 * @param {(value: number) => string} [options.format]
 */
export function drawChart(box, { title, series, years, max, format = String }) {
  box.replaceChildren();
  // So breit wie der Platz, damit die Schrift auf jedem Gerät gleich groß ist.
  const width = Math.max(240, box.clientWidth || 460);
  const PLOT = { left: 4, right: width - NAMES, top: 8, bottom: 146 };
  const top = max ?? Math.max(10, ...series.flatMap((s) => s.values));
  const x = (i) => PLOT.left + (i / (SAMPLES - 1)) * (PLOT.right - PLOT.left);
  const y = (v) => PLOT.bottom - (Math.min(v, top) / top) * (PLOT.bottom - PLOT.top);
  const ago = (i) => {
    const back = Math.round(((SAMPLES - 1 - i) / (SAMPLES - 1)) * years);
    return back === 0 ? 'heute' : back === 1 ? 'vor 1 Jahr' : `vor ${back} Jahren`;
  };

  element(box, 'h3', {}, title);
  const legend = element(box, 'p', { class: 'legend' });
  const readings = series.map((s) => {
    const item = element(legend, 'span');
    element(item, 'i', { class: `key ${s.kind}` });
    element(item, 'span', {}, `${s.name} `);
    return element(item, 'b');
  });
  const when = element(legend, 'em');
  const read = (i) => {
    series.forEach((s, n) => (readings[n].textContent = format(s.values[i])));
    when.textContent = ago(i);
  };

  const svg = element(box, 'svg', { viewBox: `0 0 ${width} ${HEIGHT}`, role: 'img', 'aria-label': `${title} in den letzten ${years} Jahren` });
  for (const share of [0, 0.5, 1]) {
    element(svg, 'line', { class: 'grid', x1: PLOT.left, x2: PLOT.right, y1: y(top * share), y2: y(top * share) });
  }
  element(svg, 'text', { class: 'axis', x: PLOT.left, y: HEIGHT - 6 }, `vor ${years} Jahren`);
  element(svg, 'text', { class: 'axis', x: PLOT.right, y: HEIGHT - 6, 'text-anchor': 'end' }, 'heute');
  for (const s of series) {
    element(svg, 'polyline', { class: `line ${s.kind}`, points: s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ') });
  }
  // Namen an die Linienenden, mit Abstand, damit sie sich nicht überdecken.
  const ends = series.map((s) => ({ name: s.name, y: y(s.values.at(-1)) + 4 })).sort((a, b) => a.y - b.y);
  ends.forEach((end, i) => (end.y = Math.max(end.y, i ? ends[i - 1].y + 13 : 10)));
  for (let i = ends.length - 1; i >= 0; i--) {
    ends[i].y = Math.min(ends[i].y, i === ends.length - 1 ? PLOT.bottom + 4 : ends[i + 1].y - 13);
  }
  for (const end of ends) element(svg, 'text', { class: 'name', x: PLOT.right + 6, y: end.y }, end.name);

  const cursor = element(svg, 'line', { class: 'cursor', y1: PLOT.top, y2: PLOT.bottom, x1: -10, x2: -10 });
  const point = (event) => {
    const rect = svg.getBoundingClientRect();
    const at = ((event.clientX - rect.left) / rect.width) * width;
    const i = Math.round(Math.max(0, Math.min(1, (at - PLOT.left) / (PLOT.right - PLOT.left))) * (SAMPLES - 1));
    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    read(i);
  };
  svg.addEventListener('pointermove', point);
  svg.addEventListener('pointerdown', point);
  svg.addEventListener('pointerleave', () => {
    cursor.setAttribute('x1', -10);
    cursor.setAttribute('x2', -10);
    read(SAMPLES - 1);
  });
  read(SAMPLES - 1);

  const details = element(box, 'details');
  element(details, 'summary', {}, 'Als Tabelle');
  const table = element(details, 'table');
  const head = element(table, 'tr');
  for (const name of ['Zeitpunkt', ...series.map((s) => s.name)]) element(head, 'th', {}, name);
  for (let step = 10; step >= 0; step--) {
    const i = Math.round((1 - step / 10) * (SAMPLES - 1));
    const row = element(table, 'tr');
    element(row, 'td', {}, ago(i));
    for (const s of series) element(row, 'td', {}, format(s.values[i]));
  }
}
