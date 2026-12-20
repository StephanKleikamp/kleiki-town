// SPDX-License-Identifier: GPL-3.0-or-later
// Zeilen und Balken aus inspect() als Bausteine für die Info-Karte und die Sprechblase.

/** Balken: Beschriftung, Text und eine Füllung, deren Breite eine CSS-Variable setzt. */
export function barsOf(bars) {
  return bars.map(({ label, value, text, bad }) => {
    const item = document.createElement('div');
    item.className = bad ? 'bar bad' : 'bar';
    const name = document.createElement('span');
    name.textContent = label;
    const note = document.createElement('span');
    note.textContent = text;
    const track = document.createElement('i');
    track.style.setProperty('--fill', String(Math.round(value * 100)));
    item.append(name, note, track);
    item.setAttribute('role', 'meter');
    item.setAttribute('aria-label', `${label}: ${text}`);
    item.setAttribute('aria-valuemin', '0');
    item.setAttribute('aria-valuemax', '100');
    item.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    return item;
  });
}

/** Wertepaare für eine <dl>. */
export function rowsOf(rows) {
  return rows.map(({ label, value, bad }) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    if (bad) dd.className = 'bad';
    row.append(dt, dd);
    return row;
  });
}
