// Browser-Test: node test/browser.mjs <url>
// Braucht Playwright aus /root/tools/browser-check. WebGL läuft ohne Grafikkarte
// über SwiftShader und ist deshalb sehr langsam, die Wartezeiten sind großzügig.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire('/root/tools/browser-check/package.json');
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8099/';
const WAIT = { polling: 200, timeout: 90_000 };

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
const step = (name) => console.log(`✔ ${name}`);

// Für die passwortgeschützte Vorschau: E2E_AUTH=benutzer:passwort
const [username, ...rest] = (process.env.E2E_AUTH ?? '').split(':');
const httpCredentials = username ? { username, password: rest.join(':') } : undefined;

// Ohne Grafikkarte dauert mit den neuen Gebäuden alles ein Vielfaches. Die meisten
// Prüfungen laufen deshalb klassisch, nur `newHouses` lässt den Standard stehen.
async function open({ newHouses, ...options }) {
  const context = await browser.newContext({ ...options, httpCredentials });
  if (!newHouses) await context.addInitScript(() => localStorage.setItem('kleiki-town.houses', 'classic'));
  // Testläufe sollen nicht in der Statistik landen: Das Zählskript wird durch ein leeres ersetzt.
  await context.route('https://stats.stephan-kleikamp.de/**', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  // Treiber-Hinweise von SwiftShader sind keine Fehler der Seite.
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message/.test(m.text()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(`fehlgeschlagen: ${r.url()}`));
  await page.goto(new URL('?debug', url).href);
  await page.waitForSelector('#start:not([disabled])');
  return page;
}

async function start(page) {
  await page.click('#start');
  await page.waitForFunction(() => window.kleiki?.stage.info().calls > 0, null, WAIT);
}

const camera = (page) => page.evaluate(() => {
  const { controls } = window.kleiki.stage;
  return { x: controls.target.x, z: controls.target.z, distance: controls.getDistance(), angle: controls.getAzimuthalAngle() };
});

/** Wartet, bis die Kamera die Bedingung erfüllt, und gibt den Stand zurück. */
async function cameraUntil(page, condition, what) {
  const end = Date.now() + 60_000;
  let now = await camera(page);
  while (!condition(now)) {
    assert.ok(Date.now() < end, `${what}: Kamera steht bei ${JSON.stringify(now)}`);
    await page.waitForTimeout(250);
    now = await camera(page);
  }
  return now;
}

const moved = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Freie Baufläche in der Kartenmitte, Kamera darüber, Simulation angehalten. */
async function buildingSite(page) {
  await page.click('[data-speed="0"]');
  await page.evaluate(() => {
    const { engine, stage } = window.kleiki;
    const map = engine.map();
    for (let x = 40; x < 80; x++) for (let y = 35; y < 65; y++) map[x * 100 + y] = 0;
    engine.sim.totalFunds = 20_000;
    const { controls, camera } = stage;
    controls.enableDamping = false;
    controls.update(); // Restschwung der letzten Geste verbrauchen
    controls.target.set(0, 0, 0);
    camera.position.set(0, 24, 20);
    controls.update();
    controls.enableDamping = true;
  });
}

/** Bildschirmpunkt zur Mitte eines Feldes. */
const onTile = (page, x, y) => page.evaluate(([x, y]) => window.kleiki.stage.screenOf(x + 0.5, y + 0.5), [x, y]);
const funds = (page) => page.evaluate(() => window.kleiki.engine.sim.totalFunds);
const tileAt = (page, x, y) => page.evaluate(([x, y]) => window.kleiki.engine.map()[x * 100 + y] & 0x3ff, [x, y]);
const isRoad = (tile) => tile >= 64 && tile < 208;
const text = (page, id) => page.textContent(`#${id}`);
let cutOff; // Beschriftungen, die aus ihrem Diagramm ragen

try {
  const page = await open({ viewport: { width: 800, height: 500 } });
  const title = await page.textContent('#title');
  assert.match(title, /Micropolis is a registered trademark of Micropolis Corporation \(Micropolis GmbH\)/);
  assert.match(title, /Veränderte Fassung/);
  // Die Marke von Electronic Arts darf in der Oberfläche nicht vorkommen.
  assert.doesNotMatch(await page.content(), new RegExp(['sim', 'city'].join(''), 'i'));
  assert.ok(await page.isHidden('#resume'), 'ohne Spielstand kein „Weiterspielen“');
  assert.equal(await page.getAttribute('script[data-app]', 'data-app'), 'kleiki-town');
  assert.equal(await page.getAttribute('footer a[href*=datenschutz]', 'href'), 'https://stephan-kleikamp.de/datenschutz.html#kleikitown');
  step('Titelbild mit Pflicht-Hinweis, Engine geladen');

  await start(page);
  const info = await page.evaluate(() => ({ ...window.kleiki.stage.info(), objects: window.kleiki.view.instanceCount() }));
  assert.ok(info.objects > 3000, `nur ${info.objects} Objekte`);
  assert.ok(info.triangles > 100_000, `nur ${info.triangles} Dreiecke`);
  assert.ok(info.calls < 300, `${info.calls} Zeichenaufrufe`);
  step(`3D-Karte: ${info.objects} Objekte, ${info.calls} Zeichenaufrufe, ${info.triangles} Dreiecke`);

  await page.click('[data-speed="256"]');
  const date = await text(page, 'date');
  const population = await text(page, 'population');
  await page.waitForFunction(([d, p]) => document.getElementById('date').textContent !== d && document.getElementById('population').textContent !== p, [date, population], WAIT);
  assert.match(await page.getAttribute('#demand', 'aria-label'), /^Nachfrage: Wohnen -?\d+ %, Gewerbe -?\d+ %, Industrie -?\d+ %$/);
  step(`Simulation läuft: ${date} -> ${await text(page, 'date')}, ${await text(page, 'population')} Einwohner`);

  await page.click('[data-speed="0"]');
  await page.waitForTimeout(1500);
  const paused = await text(page, 'date');
  await page.waitForTimeout(3000);
  assert.equal(await text(page, 'date'), paused);
  step('Pause hält die Zeit an');

  // Maus: ziehen verschiebt, Rad zoomt, rechte Taste dreht.
  let before = await camera(page);
  await page.mouse.move(400, 250);
  await page.mouse.down();
  await page.mouse.move(520, 330, { steps: 4 });
  await page.mouse.up();
  await cameraUntil(page, (c) => moved(c, before) > 1, 'Ziehen');
  step('Maus ziehen verschiebt die Karte');

  await page.waitForTimeout(3000);
  before = await camera(page);
  await page.mouse.move(400, 250);
  await page.mouse.wheel(0, -400);
  await cameraUntil(page, (c) => c.distance < before.distance * 0.95, 'Mausrad');
  step('Mausrad zoomt');

  before = await camera(page);
  await page.mouse.move(400, 250);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(560, 250, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  await cameraUntil(page, (c) => Math.abs(c.angle - before.angle) > 0.1, 'Drehen');
  step('Rechte Maustaste dreht');

  await page.waitForTimeout(3000);
  before = await camera(page);
  await page.focus('#map');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await cameraUntil(page, (c) => moved(c, before) > 0.1, 'Pfeiltaste');
  step('Pfeiltasten verschieben');

  // Weit hinausschieben: Der Blickpunkt bleibt auf der Karte.
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(100, 120);
    await page.mouse.down();
    await page.mouse.move(700, 440, { steps: 3 });
    await page.mouse.up();
  }
  await page.waitForTimeout(3000);
  const edge = await camera(page);
  assert.ok(Math.abs(edge.x) <= 60.01 && Math.abs(edge.z) <= 50.01, JSON.stringify(edge));
  step('Der Blickpunkt bleibt auf der Karte');

  await page.click('#menu-city');
  await page.click('[data-city="kyoto"]');
  await page.waitForFunction((d) => document.getElementById('date').textContent !== d, paused, WAIT);
  assert.equal(await text(page, 'city-name'), 'Kyoto');
  step(`Stadtwechsel nach Kyoto, ${await text(page, 'date')}`);

  // Bauen mit der Maus
  await buildingSite(page);
  await page.click('[data-tool="road"]');
  assert.match(await page.textContent('#message'), /^Straße · 10 \$ je Feld/);
  before = await camera(page);
  await page.mouse.move(...(await onTile(page, 55, 50)));
  await page.mouse.down();
  await page.mouse.move(...(await onTile(page, 64, 50)), { steps: 3 });
  assert.equal(await page.textContent('#message'), '10 Felder · 100 $');
  assert.equal(await funds(page), 20_000);
  assert.equal(await tileAt(page, 60, 50), 0);
  await page.mouse.up();
  assert.equal(await page.textContent('#message'), 'Gebaut für 100 $');
  assert.equal(await funds(page), 19_900);
  assert.ok(isRoad(await tileAt(page, 55, 50)) && isRoad(await tileAt(page, 64, 50)));
  assert.ok(moved(await camera(page), before) < 0.01, 'Kamera hat sich beim Bauen bewegt');
  step('Straße ziehen: Preis in der Vorschau, gebaut beim Loslassen, Kamera steht');

  await page.click('[data-tool="coal"]');
  await page.mouse.move(...(await onTile(page, 57, 46)));
  assert.equal(await page.textContent('#message'), 'Kohlestrom · 3.000 $');
  await page.mouse.move(...(await onTile(page, 57, 50)));
  assert.equal(await page.textContent('#message'), 'Hier musst du erst abreißen');
  assert.equal(await funds(page), 19_900);
  await page.mouse.click(...(await onTile(page, 57, 46)));
  assert.equal(await funds(page), 16_900);
  await page.click('[data-tool="bulldoze"]');
  await page.mouse.click(...(await onTile(page, 58, 47))); // nicht die Mitte
  assert.equal(await funds(page), 16_899);
  // Wo das Kraftwerk stand (Kacheln 745 bis 760), liegt jetzt die Explosion.
  const rest = await tileAt(page, 57, 46);
  assert.ok(rest < 745 || rest > 760, `Kraftwerk steht noch (Kachel ${rest})`);
  step('Gebäude bauen und mit einem Klick irgendwo darauf abreißen');

  before = await camera(page);
  await page.mouse.move(400, 250);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(520, 250, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  await cameraUntil(page, (c) => Math.abs(c.angle - before.angle) > 0.1, 'Drehen beim Bauen');
  await page.waitForTimeout(3000);
  before = await camera(page);
  await page.focus('#map');
  await page.keyboard.down('Space');
  await page.mouse.move(400, 250);
  await page.mouse.down();
  await page.mouse.move(480, 300, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up('Space');
  await cameraUntil(page, (c) => moved(c, before) > 0.5, 'Leertaste und ziehen');
  assert.equal(await funds(page), 16_899);
  step('Beim Bauen: rechte Taste dreht, Leertaste verschiebt ohne zu bauen');

  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#status'));
  assert.equal(await page.getAttribute('[data-tool=""]', 'aria-pressed'), 'true');
  await page.waitForTimeout(3000);
  before = await camera(page);
  await page.mouse.move(400, 250);
  await page.mouse.down();
  await page.mouse.move(480, 300, { steps: 4 });
  await page.mouse.up();
  await cameraUntil(page, (c) => moved(c, before) > 0.5, 'Ziehen nach Esc');
  assert.equal(await funds(page), 16_899);
  step('Esc beendet das Bauen');

  await page.click('#about-open');
  assert.match(await page.textContent('#about'), /Micropolis is a registered trademark/);
  for (const href of await page.locator('#about a[href^="/lizenzen/"]').evaluateAll((a) => a.map((x) => x.href))) {
    const response = await page.request.get(href);
    assert.equal(response.status(), 200, href);
  }
  await page.click('#about button');
  await page.waitForFunction(() => !document.getElementById('about').open, null, WAIT);
  step('„Über“ mit Hinweis und Lizenztexten, lässt sich schließen');

  // Haushalt: Regler wirken auf die Engine, und solange das Fenster offen ist, steht die Zeit.
  const time = () => page.evaluate(() => window.kleiki.engine.state().time);
  await page.click('#menu-city');
  await page.click('[data-city="kyoto"]');
  await page.click('[data-speed="256"]');
  await page.click('#menu-budget');
  await page.waitForTimeout(500);
  const stopped = await time();
  await page.waitForTimeout(2000);
  assert.equal(await time(), stopped);
  await page.fill('#tax', '9');
  await page.fill('#fund-police', '40');
  const set = await page.evaluate(() => ({ tax: window.kleiki.engine.sim.cityTax, police: window.kleiki.engine.sim.policePercent }));
  assert.equal(set.tax, 9);
  assert.ok(Math.abs(set.police - 0.4) < 0.001, `Polizei ${set.police}`);
  assert.match(await page.textContent('#budget-sums'), /Steuern pro Jahr[1-9]/);
  await page.click('#budget button.primary');
  await page.waitForFunction((t) => window.kleiki.engine.state().time !== t, stopped, WAIT);
  await page.click('[data-speed="0"]');
  step('Haushalt: Steuer und Zuschüsse wirken, die Zeit steht solange');

  const yearEnd = await page.evaluate(() => {
    for (let i = 0; i < 100; i++) {
      window.kleiki.engine.tick(16);
      const found = [...document.querySelectorAll('#notices li')].find((li) => li.textContent.includes('Jahresabschluss'));
      if (found) return found.textContent;
    }
    return '';
  });
  assert.match(yearEnd, /Jahresabschluss: [\d.]+ \$ Steuern, [\d.]+ \$ Unterhalt/);
  step('Zum Jahreswechsel meldet sich der Haushalt');

  await page.click('#menu-report');
  assert.equal(await text(page, 'report-title'), 'Bericht: Kyoto');
  assert.match(await text(page, 'fact-score'), /^\d+ von 1000/);
  assert.equal(await page.locator('#report .chart polyline').count(), 5);
  const chart = page.locator('#chart-zones svg');
  await chart.scrollIntoViewIfNeeded();
  const area = await chart.boundingBox();
  await page.mouse.move(area.x + area.width * 0.3, area.y + area.height / 2);
  assert.match(await page.textContent('#chart-zones .legend em'), /^vor \d+ Jahren?$/);
  await page.click('[data-range="120"]');
  assert.match(await page.getAttribute('#chart-zones svg', 'aria-label'), /120 Jahren/);
  cutOff = (p) => p.evaluate(() => [...document.querySelectorAll('.chart svg')].flatMap((svg) => [...svg.querySelectorAll('text')]
    .filter((t) => t.getBoundingClientRect().right > svg.getBoundingClientRect().right + 1).map((t) => t.textContent)));
  assert.deepEqual(await cutOff(page), []);
  await page.click('#report form button');
  step('Bericht mit Bewertung und Diagrammen, Werte am Zeiger ablesbar');

  await page.click('#menu-disasters');
  await page.click('[data-disaster="quake"]');
  const quake = page.locator('#notices li.alarm', { hasText: 'Erdbeben' });
  await quake.waitFor();
  await page.evaluate(() => window.kleiki.stage.goTo(-55, -45));
  before = await camera(page);
  await quake.locator('button.text').click();
  await cameraUntil(page, (c) => moved(c, before) > 5, 'Hinsehen');
  step('Erdbeben: Meldung auf Deutsch, ein Klick führt hin');

  await page.click('#menu-city');
  await page.fill('#new-name', 'Testhausen');
  await page.check('input[value="LEVEL_MEDIUM"]');
  await page.click('#new-map');
  await page.waitForFunction(() => document.getElementById('funds').textContent === '10.000 $' && document.getElementById('population').textContent === '0', null, WAIT);
  assert.equal(await text(page, 'city-name'), 'Testhausen');
  assert.equal(await page.locator('#notices li').count(), 0);
  await page.click('#menu-disasters');
  assert.ok(await page.isDisabled('[data-disaster="meltdown"]'), 'Kernschmelze ohne Kraftwerk');
  await page.uncheck('#random-disasters');
  await page.click('#disasters form button');
  step('Neue Karte: leer, mit Startgeld nach Schwierigkeit');

  await page.click('#menu-city');
  await page.click('[data-scenario="SC_SAN_FRANCISCO"]');
  assert.match(await page.textContent('#story'), /San Francisco 1906[\s\S]*Du hast 5 Jahre Zeit/);
  await page.click('#story-ok');
  await page.click('#menu-report');
  assert.match(await text(page, 'report-scenario'), /^Szenario San Francisco: .*Noch \d Jahre?\.$/);
  await page.click('#report form button');
  await page.evaluate(() => {
    for (let i = 0; i < 500 && !document.querySelector('#story[open]'); i++) window.kleiki.engine.tick(16);
  });
  assert.match(await text(page, 'story-title'), /^(Geschafft!|Leider nicht geschafft)$/);
  assert.match(await text(page, 'story-goal'), /^Das Ziel war: /);
  await page.click('#story-ok');
  step(`Szenario: Auftrag, Bericht und Ergebnis nach fünf Jahren („${await text(page, 'story-title')}“)`);

  // Leben: Autos, Rauch, Figuren, Einblendungen, Tag und Nacht, Ton
  const life = () => page.evaluate(() => window.kleiki.life.info());
  await page.click('#menu-city');
  await page.click('[data-city="kyoto"]');
  await page.click('[data-speed="16"]');
  await page.waitForFunction(() => window.kleiki.life.info().cars > 50 && window.kleiki.life.info().particles > 0, null, WAIT);
  step(`Leben: ${(await life()).cars} Autos unterwegs, Schornsteine rauchen`);

  await page.click('#menu-disasters');
  await page.click('[data-disaster="tornado"]');
  await page.waitForFunction(() => window.kleiki.life.has('tornado') && window.kleiki.sounds.info().played.wind > 0, null, WAIT);
  await page.click('#menu-disasters');
  await page.click('[data-disaster="monster"]');
  await page.waitForFunction(() => window.kleiki.life.has('monster'), null, WAIT);
  step('Tornado und Monster sind zu sehen, der Wind ist zu hören');

  await page.click('#layers-button');
  await page.click('[data-layer="traffic"]');
  await page.waitForFunction(() => window.kleiki.life.info().layer === 'traffic', null, WAIT);
  assert.ok(await page.isHidden('#layers'), 'Menü bleibt offen');
  assert.ok(await page.isVisible('#legend'));
  assert.equal(await text(page, 'legend-name'), 'Verkehr');
  await page.click('#layers-button');
  await page.click('[data-layer=""]');
  await page.waitForFunction(() => window.kleiki.life.info().layer === null, null, WAIT);
  assert.ok(await page.isHidden('#legend'));
  step('Einblendung Verkehr an und wieder aus, mit Legende');

  await page.click('#daylight'); // immer Tag
  await page.click('#daylight'); // immer Nacht
  await page.waitForFunction(() => window.kleiki.stage.info().night === 1, null, WAIT);
  await page.click('#daylight'); // wieder von selbst
  await page.waitForFunction(() => window.kleiki.stage.info().night < 0.5, null, WAIT);
  step('Tag und Nacht lassen sich umschalten');

  const sound = () => page.evaluate(() => window.kleiki.sounds.info());
  const { state, played } = await sound();
  assert.equal(state, 'running');
  assert.ok(played.build > 0 && played.demolish > 0, JSON.stringify(played));
  await page.click('#sound');
  await page.waitForFunction(() => window.kleiki.sounds.info().state === 'suspended', null, WAIT);
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
  await page.click('#sound');
  await page.waitForFunction(() => window.kleiki.sounds.info().state === 'running', null, WAIT);
  step(`Geräusche beim Bauen und Abreißen, abschaltbar (${Object.keys(played).join(', ')})`);

  // Speichern, Laden, Dateien, Bild
  const slot = (n) => page.textContent(`[data-slot="${n}"]`);
  await page.click('[data-speed="0"]');
  await page.click('#menu-save');
  assert.match(await slot(1), /Platz 1: leer/);
  await page.click('[data-slot="1"] [data-action="save"]');
  assert.match(await slot(1), /Platz 1: Kyoto.*Einwohner.*gespeichert/);
  const saved = { funds: await funds(page), date: await text(page, 'date') };
  await page.click('#saves form button');
  await page.click('#menu-city');
  await page.click('[data-city="haight"]');
  await page.click('#menu-save');
  await page.click('[data-slot="1"] [data-action="load"]');
  assert.equal(await text(page, 'city-name'), 'Kyoto');
  assert.equal(await funds(page), saved.funds);
  await page.waitForFunction((date) => document.getElementById('date').textContent === date, saved.date, WAIT);
  step(`Speichern auf Platz 1 und wieder laden: Kyoto, ${saved.date}`);

  await page.click('#menu-save');
  await page.click('[data-slot="1"] [data-action="delete"]');
  assert.match(await slot(1), /Kyoto.*Wirklich\?/, 'einmal Tippen löscht noch nicht');
  await page.click('[data-slot="1"] [data-action="delete"]');
  assert.match(await slot(1), /Platz 1: leer/);
  step('Löschen erst beim zweiten Tippen');

  const [cityDownload] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  assert.equal(cityDownload.suggestedFilename(), 'Kyoto.cty');
  const cityBytes = readFileSync(await cityDownload.path());
  assert.equal(cityBytes.length, 27_120);
  const openFile = (name, buffer) => page.setInputFiles('#import-file', { name, mimeType: 'application/octet-stream', buffer });
  await openFile('kaputt.cty', Buffer.from('kein Spielstand'));
  await page.waitForSelector('#save-problem:not([hidden])');
  assert.equal(await text(page, 'save-problem'), '„kaputt.cty“ ist keine Stadt-Datei (.cty).');
  await openFile('meine_stadt.cty', cityBytes);
  await page.waitForFunction(() => !document.querySelector('#saves[open]'), null, WAIT);
  assert.equal(await text(page, 'city-name'), 'meine stadt');
  step('Stadt als Datei herunterladen und wieder öffnen, falsche Dateien werden abgelehnt');

  const [pictureDownload] = await Promise.all([page.waitForEvent('download'), page.click('#photo')]);
  assert.match(pictureDownload.suggestedFilename(), /^meine-stadt-\d{4}\.png$/);
  const picture = readFileSync(await pictureDownload.path());
  assert.equal(picture.subarray(1, 4).toString(), 'PNG');
  assert.ok(picture.length > 50_000, `Bild nur ${picture.length} Bytes, vermutlich leer`);
  if (process.env.E2E_PICTURE) await pictureDownload.saveAs(process.env.E2E_PICTURE);
  step(`Bild von der Stadt: ${Math.round(picture.length / 1024)} KB`);

  // Neu laden: Der Stand wurde beim Verlassen von selbst gesichert.
  await page.evaluate(() => (window.kleiki.engine.sim.totalFunds = 12_345));
  await page.reload();
  await page.waitForSelector('#resume:not([disabled])');
  assert.equal(await text(page, 'resume'), 'Weiterspielen: meine stadt');
  assert.match(await text(page, 'resume-detail'), /12\.345\s\$/);
  assert.equal(await text(page, 'start'), 'Neu anfangen');
  await page.click('#resume');
  await page.waitForFunction(() => window.kleiki?.stage.info().calls > 0, null, WAIT);
  assert.equal(await text(page, 'city-name'), 'meine stadt');
  assert.ok(Math.abs((await funds(page)) - 12_345) < 500);
  step('Nach dem Neuladen: „Weiterspielen“ bringt die Stadt zurück');

  // Als App: Manifest, Symbole und Spielen ohne Netz
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  assert.equal(manifest.name, 'Kleiki-Town');
  for (const icon of manifest.icons) assert.equal(await page.evaluate(async (src) => (await fetch(src)).status, icon.src), 200, icon.src);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('#resume:not([disabled])');
  await page.click('#resume');
  await page.waitForFunction(() => window.kleiki?.stage.info().calls > 0, null, WAIT);
  assert.equal(await text(page, 'city-name'), 'meine stadt');
  await page.context().setOffline(false);
  step('Als App installierbar und ohne Netz spielbar');
  await page.context().close();

  // Handy mit Fingern. Playwright kann nur tippen, Gesten gehen über das DevTools-Protokoll.
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await start(phone);
  const boxes = await phone.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    hud: document.querySelector('.hud .stats').getBoundingClientRect().bottom,
    buttons: Math.max(...[...document.querySelectorAll('.hud .row button')].map((b) => b.getBoundingClientRect().right)),
    tools: document.querySelector('#tools').getBoundingClientRect(),
    footer: document.querySelector('footer').getBoundingClientRect().top,
  }));
  assert.ok(boxes.width <= 390, `Seite ist ${boxes.width} breit`);
  assert.ok(boxes.hud < 160, `Leiste reicht bis ${boxes.hud}`);
  assert.ok(boxes.buttons <= 390, `Knöpfe reichen bis ${boxes.buttons}`);
  assert.ok(boxes.tools.left >= 0 && boxes.tools.right <= 390 && boxes.tools.bottom <= boxes.footer, JSON.stringify(boxes));
  step(`Handy: nichts ragt über den Rand, Leiste ${Math.round(boxes.hud)} px hoch`);

  const side = await phone.locator('.viewtools').boundingBox();
  assert.ok(side.x + side.width <= 390 && side.y >= boxes.hud, JSON.stringify(side));
  await phone.tap('#layers-button');
  const menu = await phone.locator('#layers').boundingBox();
  assert.ok(menu.x >= 0 && menu.x + menu.width <= side.x, JSON.stringify(menu));
  await phone.tap('#layers-button');
  step('Handy: die Knöpfe am Rand und ihr Menü passen auf den Bildschirm');

  await phone.tap('#menu-save');
  await phone.tap('[data-slot="2"] [data-action="save"]');
  const saveBox = await phone.locator('#saves').boundingBox();
  const widest = await phone.evaluate(() => Math.max(...[...document.querySelectorAll('#saves button')].map((b) => b.getBoundingClientRect().right)));
  assert.ok(saveBox.x >= 0 && saveBox.x + saveBox.width <= 390 && widest <= saveBox.x + saveBox.width, `${JSON.stringify(saveBox)} ${widest}`);
  if (process.env.E2E_PICTURE) await phone.screenshot({ path: process.env.E2E_PICTURE.replace('.png', '-handy.png') });
  await phone.tap('#saves form button');
  step('Handy: Speichern-Fenster passt auf den Bildschirm');

  const cdp = await phone.context().newCDPSession(phone);
  async function gesture(from, to) {
    const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await send('touchStart', from);
    for (let i = 1; i <= 4; i++) {
      await send('touchMove', from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / 4, y + ((to[n][1] - y) * i) / 4]));
    }
    await send('touchEnd', []);
  }

  before = await camera(phone);
  await gesture([[200, 400]], [[280, 520]]);
  await cameraUntil(phone, (c) => moved(c, before) > 1, 'Ein Finger');
  step('Ein Finger verschiebt');

  await phone.waitForTimeout(3000);
  before = await camera(phone);
  await gesture([[160, 420], [230, 420]], [[60, 420], [330, 420]]);
  await cameraUntil(phone, (c) => c.distance < before.distance * 0.8, 'Zwei Finger spreizen');
  step('Zwei Finger zoomen');

  before = await camera(phone);
  await gesture([[100, 420], [180, 420]], [[220, 420], [300, 420]]);
  await cameraUntil(phone, (c) => Math.abs(c.angle - before.angle) > 0.1, 'Zwei Finger schieben');
  step('Zwei Finger drehen');

  // Bauen mit dem Finger
  await buildingSite(phone);
  await phone.tap('[data-tool="res"]');
  await phone.touchscreen.tap(...(await onTile(phone, 60, 50)));
  assert.equal(await funds(phone), 19_900);
  step('Handy: Tippen baut ein Wohngebiet');

  await phone.tap('[data-tool="road"]');
  before = await camera(phone);
  const [from, to] = [await onTile(phone, 58, 53), await onTile(phone, 62, 53)];
  await gesture([from], [to]);
  await phone.waitForFunction(() => window.kleiki.engine.sim.totalFunds === 19_850, null, WAIT);
  assert.ok(moved(await camera(phone), before) < 0.01, 'Kamera hat sich beim Bauen bewegt');
  step('Handy: ein Finger zieht eine Straße');

  await gesture([[160, 400], [230, 400]], [[160, 520], [230, 520]]);
  await cameraUntil(phone, (c) => moved(c, before) > 0.5, 'Zwei Finger beim Bauen');
  assert.equal(await funds(phone), 19_850);
  step('Handy: zwei Finger verschieben, ohne zu bauen');

  await phone.tap('[data-tool=""]');
  await phone.waitForTimeout(3000);
  before = await camera(phone);
  await gesture([[200, 400]], [[260, 480]]);
  await cameraUntil(phone, (c) => moved(c, before) > 0.5, 'Ein Finger nach Ansicht');
  assert.equal(await funds(phone), 19_850);
  step('Handy: „Ansicht“ gibt den Finger der Kamera zurück');

  await phone.tap('#menu-report');
  const report = await phone.locator('#report').boundingBox();
  assert.ok(report.x >= 0 && report.x + report.width <= 390, JSON.stringify(report));
  assert.deepEqual(await cutOff(phone), []);
  await phone.tap('#report form button');
  step('Handy: Bericht passt auf den Bildschirm');

  // --- Aquarium: erst eine eigene Stadt, dann der KI zusehen ---
  const tank = await open({ viewport: { width: 800, height: 500 } });
  await start(tank);
  const saves = () => tank.evaluate(() => Object.fromEntries(
    ['auto', '1'].map((slot) => [slot, JSON.parse(localStorage.getItem(`kleiki-town.save.${slot}`))?.name ?? null])));
  const leaving = () => tank.evaluate(() => dispatchEvent(new Event('pagehide'))); // speichert sofort
  const zones = () => tank.evaluate(() => window.kleiki.engine.map().filter((word) => word & 0x400).length);
  await buildingSite(tank);
  await tank.click('[data-tool="res"]');
  await tank.mouse.click(...(await onTile(tank, 60, 50)));
  await tank.keyboard.press('Escape');
  await leaving();
  const own = (await saves()).auto;
  assert.ok(own, 'eigene Stadt nicht gespeichert');

  await tank.click('#menu-aquarium');
  await tank.waitForSelector('#aquarium:not([hidden])');
  assert.equal(await tank.locator('.hud').isVisible(), false);
  assert.equal(await tank.locator('footer').isVisible(), false);
  await tank.waitForFunction(() => window.kleiki.engine.map().filter((word) => word & 0x400).length >= 3, null, WAIT);
  const angle = (await camera(tank)).angle;
  await cameraUntil(tank, (c) => Math.abs(c.angle - angle) > 0.05, 'Kameraflug');
  // Zeitraffer, damit im Test eine Stadt entsteht
  await tank.evaluate(() => {
    for (let i = 0; i < 200; i++) {
      window.kleiki.engine.tick(24);
      window.kleiki.aquarium.advance(24, 0.05);
    }
  });
  const built = await zones();
  assert.ok(built > 40, `nur ${built} Gebäude`);
  assert.match(await tank.locator('#aquarium-stats').textContent(), /Jahr \d{4} · [\d.]+ Einwohner/);
  await leaving();
  assert.deepEqual(await saves(), { auto: own, 1: null });
  step(`Aquarium: die KI baut (${built} Gebäude), die Kamera kreist, nichts wird überschrieben`);

  await tank.click('#aquarium');
  await tank.waitForSelector('#aquarium', { state: 'hidden' });
  assert.equal(await tank.locator('.hud').isVisible(), true);
  const standing = await zones();
  const city = await text(tank, 'city-name');
  await tank.waitForTimeout(4000);
  assert.ok((await zones()) <= standing + 1, 'die KI baut weiter'); // höchstens ein Krankenhaus
  await tank.click('[data-speed="0"]');
  await tank.click('#menu-aquarium');
  assert.equal(await tank.locator('#aquarium-name').textContent(), city);
  await tank.keyboard.press('Escape');
  await tank.waitForSelector('#aquarium', { state: 'hidden' });
  step('Aquarium: Tippen gibt die Leisten zurück, mit 🐠 baut die KI an derselben Stadt weiter');

  await tank.click('#menu-budget');
  await tank.locator('#budget input[type="range"]').first().fill('9');
  await tank.click('#budget form button');
  await leaving();
  assert.deepEqual(await saves(), { auto: city, 1: own });
  step('Aquarium-Stadt übernommen: Die eigene Stadt zieht auf Speicherplatz 1 um');

  // --- Berater (Antwort nachgemacht, Groq wird beim Testen nicht gefragt) ---
  let sent = null;
  let status = 200;
  await tank.context().route('**/api/berater', (route) => {
    sent = route.request().postDataJSON();
    const body = status === 200 ? { text: 'Die Stadt wächst.\n1. Mehr Parks.\n2. Steuern senken.\n3. Polizei bauen.' } : { error: 'wait', seconds: 120 };
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await tank.click('#menu-advisor');
  assert.equal(sent, null, 'schon beim Öffnen gesendet');
  await tank.click('#advisor-ask');
  await tank.waitForFunction(() => document.getElementById('advisor-answer').textContent.includes('Mehr Parks'), null, WAIT);
  assert.ok(sent.population > 0 && sent.tax === 9, JSON.stringify(sent));
  assert.ok(Object.entries(sent).every(([key, value]) => key === 'problems' || typeof value === 'number'), JSON.stringify(sent));
  status = 429;
  await tank.click('#advisor-ask');
  await tank.waitForFunction(() => document.getElementById('advisor-answer').textContent.includes('2 Minuten'), null, WAIT);
  await tank.click('#advisor form button');
  step('Berater: sendet erst auf Knopfdruck und nur Zahlen, zeigt Tipps und die Bremse');
  // Die absichtlich abgewiesene Anfrage meldet der Browser selbst.
  problems.splice(0, problems.length, ...problems.filter((p) => !p.includes('429')));

  await phone.tap('#menu-settings');
  const settings = await phone.locator('#settings').boundingBox();
  assert.ok(settings.x >= 0 && settings.x + settings.width <= 390, JSON.stringify(settings));
  await phone.tap('#settings form button');

  await phone.tap('#menu-advisor');
  const dialog = await phone.locator('#advisor').boundingBox();
  assert.ok(dialog.x >= 0 && dialog.x + dialog.width <= 390, JSON.stringify(dialog));
  await phone.tap('#advisor form button');
  await phone.tap('#menu-aquarium');
  await phone.waitForSelector('#aquarium:not([hidden])');
  await phone.tap('#aquarium');
  await phone.waitForSelector('#aquarium', { state: 'hidden' });
  step('Handy: Berater passt auf den Bildschirm, Aquarium startet und endet mit Tippen');

  // --- Einstellungen: neue und klassische Gebäude ---
  // Mit Schatten zählt ein Bild doppelt: neu etwa 3 bis 6 Millionen Dreiecke, klassisch 0,6 bis 1,2.
  const houses = await open({ viewport: { width: 640, height: 400 }, newHouses: true });
  await start(houses);
  const manyTriangles = () => houses.waitForFunction(() => window.kleiki.stage.info().triangles > 2_500_000, null, WAIT);
  const fewTriangles = () => houses.waitForFunction(() => window.kleiki.stage.info().triangles < 1_500_000, null, WAIT);
  const stored = () => houses.evaluate(() => localStorage.getItem('kleiki-town.houses'));
  await manyTriangles();
  assert.equal(await stored(), null, 'ohne eigene Wahl wird nichts gespeichert');
  await houses.click('#menu-settings');
  assert.equal(await houses.getAttribute('[data-houses="new"]', 'aria-pressed'), 'true');
  await houses.click('[data-houses="classic"]');
  await fewTriangles();
  assert.equal(await stored(), 'classic');
  await houses.click('#settings form button');
  step('Einstellungen: neue Gebäude sind Standard, „Klassisch“ baut die Stadt sofort um');

  await houses.reload();
  await houses.waitForSelector('#start:not([disabled])');
  await start(houses);
  await fewTriangles();
  await houses.click('#menu-settings');
  assert.equal(await houses.getAttribute('[data-houses="classic"]', 'aria-pressed'), 'true');
  await houses.click('[data-houses="new"]');
  await manyTriangles();
  assert.equal(await stored(), null);
  step('Einstellungen: Die Wahl bleibt nach dem Neuladen, zurück auf „Neu“ wird nichts mehr gespeichert');
  await houses.context().close();

  // --- Einstellungen: Grafik-Effekte und Musik ---
  // Kleines Bild: Mit Effekten braucht der Browser ohne Grafikkarte sehr lange.
  const extras = await open({ viewport: { width: 420, height: 320 } });
  let tracks = 0;
  extras.on('request', (request) => request.url().includes('/music/') && tracks++);
  await start(extras);
  const options = ['shadows', 'miniature', 'glow', 'music'];
  const effects = (on) => extras.waitForFunction((want) => window.kleiki.stage.info().effects === want, on, WAIT);
  const playing = (on) => extras.waitForFunction((want) => window.kleiki.music.playing === want, on, WAIT);
  const chosen = () => extras.evaluate(() => JSON.parse(localStorage.getItem('kleiki-town.options')));
  await effects(false);
  await extras.click('#menu-settings');
  for (const id of options) assert.equal(await extras.isChecked(`[data-option="${id}"]`), false, `${id} ist von selbst an`);
  assert.equal(tracks, 0, 'Musik wird erst auf Wunsch geladen');
  for (const id of options) await extras.check(`[data-option="${id}"]`);
  await effects(true);
  await playing(true);
  assert.deepEqual(await chosen(), options);
  // Mit Effekten wird wirklich noch die Stadt gezeichnet.
  await extras.waitForFunction(() => window.kleiki.stage.info().triangles > 500_000, null, WAIT);
  await extras.click('#settings form button');
  await extras.click('#sound');
  await playing(false);
  await extras.click('#sound');
  await playing(true);
  step('Effekte und Musik: von Haus aus aus, per Schalter an, Lautsprecher schaltet die Musik stumm');

  await extras.reload();
  await extras.waitForSelector('#start:not([disabled])');
  await start(extras);
  await effects(true);
  await playing(true);
  await extras.click('#menu-settings');
  // Alle auf einmal ausschalten, sonst wartet jeder Klick auf ein Bild mit Effekten.
  await extras.evaluate(() => document.querySelectorAll('[data-option]:checked').forEach((box) => box.click()));
  await effects(false);
  await playing(false);
  assert.equal(await chosen(), null);
  step('Effekte und Musik: bleiben nach dem Neuladen an, ausgeschaltet wird nichts mehr gespeichert');
  await extras.context().close();

  // --- Neu 1: Blitz über Gebäuden ohne Strom, Neu 2: Info-Lupe ---
  const look = await open({ viewport: { width: 800, height: 500 } });
  await start(look);
  await buildingSite(look);
  const unpowered = () => look.evaluate(() => window.kleiki.life.info().unpowered);
  await look.waitForTimeout(1500);
  const darkBefore = await unpowered();
  await look.click('[data-tool="res"]');
  await look.mouse.click(...(await onTile(look, 60, 50)));
  await look.waitForFunction((n) => window.kleiki.life.info().unpowered === n + 1, darkBefore, WAIT);
  step('Ein Gebiet ohne Strom bekommt einen Blitz');

  await look.click('[data-tool="info"]');
  assert.match(await text(look, 'info-title'), /Tippe/);
  await look.mouse.click(...(await onTile(look, 61, 51)));
  await look.waitForFunction(() => document.getElementById('info-title').textContent === 'Wohngebiet (noch leer)', null, WAIT);
  assert.match(await text(look, 'info-rows'), /StromNein.*Straße/);
  await look.evaluate(() => (document.getElementById('debug').hidden = true));
  await look.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/info.png` : undefined, timeout: 90_000 });
  // Ziehen verschiebt wie gewohnt und fragt nichts ab.
  const lookedAt = await camera(look);
  // Links neben der Karte und dem Rückgängig-Knopf anfassen.
  await look.mouse.move(120, 270);
  await look.mouse.down();
  await look.mouse.move(240, 320, { steps: 5 });
  await look.mouse.up();
  await cameraUntil(look, (now) => moved(lookedAt, now) > 2, 'Ziehen mit „Info“');
  assert.equal(await text(look, 'info-title'), 'Wohngebiet (noch leer)');
  await look.keyboard.press('Escape');
  assert.ok(await look.isHidden('#info'));
  step('Info-Lupe: Werte eines Gebiets, Ziehen bewegt weiter die Kamera, Esc schließt');
  await look.context().close();

  // --- Neu 3: Erste Schritte ---
  const learner = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await learner.click('#learn');
  await learner.waitForFunction(() => window.kleiki?.stage.info().calls > 0, null, WAIT);
  await learner.waitForFunction(() => document.getElementById('guide-title').textContent === 'Baue ein Kraftwerk', null, WAIT);
  assert.equal(await learner.getAttribute('#tools button.wanted', 'data-tool'), 'coal');
  assert.equal(await funds(learner), 20_000);
  await learner.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/anleitung.png` : undefined, timeout: 90_000 });
  // Ein Kraftwerk in die Bildmitte, dann kommt die nächste Aufgabe.
  await learner.tap('[data-tool="coal"]');
  await learner.touchscreen.tap(195, 500);
  await learner.waitForFunction(() => document.getElementById('guide-title').textContent === 'Baue ein Wohngebiet', null, WAIT);
  assert.equal(await learner.getAttribute('#tools button.wanted', 'data-tool'), 'res');
  await learner.tap('#guide-close');
  assert.ok(await learner.isHidden('#guide'));
  assert.equal(await learner.$$eval('#tools button.wanted', (all) => all.length), 0);
  step('Erste Schritte: neue Karte, Aufgabe für Aufgabe, lässt sich beenden');
  await learner.context().close();

  // --- Neu 4: Rückgängig ---
  const undoing = await open({ viewport: { width: 844, height: 390 } });
  await start(undoing);
  await buildingSite(undoing);
  assert.ok(await undoing.isHidden('#undo'));
  await undoing.click('[data-tool="road"]');
  const [ax, ay] = await onTile(undoing, 57, 50);
  const [bx, by] = await onTile(undoing, 62, 50);
  await undoing.mouse.move(ax, ay);
  await undoing.mouse.down();
  await undoing.mouse.move(bx, by, { steps: 4 });
  await undoing.mouse.up();
  await undoing.waitForSelector('#undo:not([hidden])');
  assert.equal(await text(undoing, 'undo'), '↩️ Rückgängig: Straße');
  assert.equal(await funds(undoing), 19_940);
  await undoing.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/rueckgaengig.png` : undefined, timeout: 90_000 });
  await undoing.click('#undo');
  assert.equal(await funds(undoing), 20_000);
  assert.equal(await tileAt(undoing, 60, 50), 0);
  await undoing.waitForSelector('#undo', { state: 'hidden' });
  await undoing.mouse.click(ax, ay);
  await undoing.waitForSelector('#undo:not([hidden])');
  await undoing.keyboard.press('Control+z');
  assert.equal(await funds(undoing), 20_000);
  step('Rückgängig: per Knopf und mit Strg+Z, Felder und Geld sind wieder da');
  await undoing.context().close();

  // --- Neu 5: Übersichtskarte ---
  for (const [name, width, height] of [['gross', 1100, 800], ['quer', 844, 390], ['hoch', 390, 844]]) {
    const mapped = await open({ viewport: { width, height } });
    await start(mapped);
    await mapped.click('[data-speed="0"]');
    assert.ok(await mapped.isHidden('#minimap'));
    await mapped.click('#menu-map');
    await mapped.waitForSelector('#minimap:not([hidden])');
    await mapped.waitForTimeout(2000);
    await mapped.evaluate(() => (document.getElementById('debug').hidden = true));
    await mapped.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/karte-${name}.png` : undefined, timeout: 90_000 });
    // Ein Klick rechts unten springt dorthin.
    const rect = await mapped.locator('#minimap-canvas').boundingBox();
    await mapped.mouse.click(rect.x + rect.width * 0.8, rect.y + rect.height * 0.75);
    await cameraUntil(mapped, (now) => Math.abs(now.x - 36) < 3 && Math.abs(now.z - 25) < 3, `Übersichtskarte (${name})`);
    const outside = await mapped.$$eval('#minimap, .viewtools > button', (all) => all.filter((e) => {
      const b = e.getBoundingClientRect();
      const dock = document.querySelector('#tools').getBoundingClientRect();
      return b.right > innerWidth || b.left < 0 || b.bottom > dock.top;
    }).map((e) => e.id));
    assert.deepEqual(outside, [], `${name}: ragt hinaus oder hinter die Werkzeuge`);
    await mapped.click('#minimap-close');
    assert.ok(await mapped.isHidden('#minimap'));
    await mapped.context().close();
  }
  step('Übersichtskarte: öffnet, springt beim Antippen, passt auf alle Bildschirme');

  // --- Neu 6: Erfolge und Ziele ---
  const winner = await open({ viewport: { width: 800, height: 500 } });
  await start(winner);
  const openGoals = async () => {
    await winner.click('#menu-goals');
    await winner.waitForSelector('#goals[open]');
  };
  const close = () => winner.click('#goals form button');
  await openGoals();
  // Die Beispielstadt zählt nicht.
  assert.match(await text(winner, 'goal-count'), /^0 von/);
  assert.ok(await winner.isVisible('#goal-note'));
  await close();
  await winner.click('#menu-city');
  await winner.click('#new-map');
  await buildingSite(winner);
  await winner.click('[data-tool="coal"]');
  await winner.mouse.click(...(await onTile(winner, 60, 50)));
  await winner.waitForSelector('#notices li.good:has-text("Es werde Licht")');
  await openGoals();
  assert.match(await text(winner, 'goal-count'), /^1 von/);
  assert.match(await text(winner, 'goal-next'), /Nächstes Ziel: Die Ersten sind da/);
  assert.equal(await winner.$$eval('#goal-list li.done', (all) => all.length), 1);
  await winner.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/erfolge.png` : undefined, timeout: 90_000 });
  await close();
  // Der Vermerk „selbst gegründet“ bleibt im Spielstand.
  await winner.click('#menu-save');
  await winner.click('[data-slot="1"] [data-action="save"]');
  assert.equal(await winner.evaluate(() => JSON.parse(localStorage.getItem('kleiki-town.save.1')).own), true);
  await winner.click('#saves form button');
  await winner.reload();
  await winner.click('#resume');
  await winner.waitForFunction(() => window.kleiki?.stage.info().calls > 0, null, WAIT);
  await openGoals();
  assert.match(await text(winner, 'goal-count'), /^1 von/);
  assert.equal(await winner.isVisible('#goal-note'), false);
  await winner.click('#goal-reset');
  await winner.click('#goal-reset');
  assert.match(await text(winner, 'goal-count'), /^0 von/);
  assert.equal(await winner.evaluate(() => localStorage.getItem('kleiki-town.achievements')), null);
  await close();
  step('Erfolge: zählen nur in eigenen Städten, bleiben gespeichert, lassen sich löschen');
  await winner.context().close();

  // Kleine Handys: Jeder Knopf am Rand lässt sich antippen, auch mit offener Anleitung.
  for (const [name, width, height] of [['hoch', 375, 667], ['quer', 667, 375], ['winzig', 568, 320], ['breit', 844, 390], ['flach', 1280, 650]]) {
    const small = await open({ viewport: { width, height }, hasTouch: true, isMobile: true });
    await small.click('#learn');
    await small.waitForFunction(() => window.kleiki?.stage.info().calls > 0, null, WAIT);
    await small.waitForSelector('#guide:not([hidden]) #guide-title:not(:empty)');
    await small.evaluate(() => (document.getElementById('debug').hidden = true));
    const covered = await small.$$eval('.viewtools > button, #guide-close', (all) => all.filter((e) => {
      const b = e.getBoundingClientRect();
      return !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    }).map((e) => e.id));
    assert.deepEqual(covered, [], `${name}: verdeckt oder außerhalb`);
    await small.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/klein-${name}.png` : undefined, timeout: 90_000 });
    await small.context().close();
  }
  step('Kleine Bildschirme: alle Knöpfe am Rand sind erreichbar');

  // --- Sprechblasen über Gebäuden ---
  const bubble = await open({ viewport: { width: 800, height: 500 } });
  await start(bubble);
  await buildingSite(bubble);
  await bubble.click('[data-speed="0"]');
  await bubble.click('[data-tool="res"]');
  await bubble.mouse.click(...(await onTile(bubble, 60, 50)));
  await bubble.click('[data-tool="road"]');
  await bubble.mouse.click(...(await onTile(bubble, 66, 50)));
  // Mit Bauwerkzeug bleibt die Blase aus, auch wenn die Maus ruht.
  await bubble.mouse.move(...(await onTile(bubble, 60, 50)));
  await bubble.waitForTimeout(900);
  assert.ok(await bubble.isHidden('#tip'));
  await bubble.click('[data-tool=""]');
  await bubble.mouse.move(...(await onTile(bubble, 61, 51)));
  await bubble.waitForSelector('#tip:not([hidden])', { timeout: 60_000 });
  assert.equal(await text(bubble, 'tip-title'), 'Wohngebiet (noch leer)');
  assert.match(await text(bubble, 'tip-rows'), /StromNein/);
  assert.match(await text(bubble, 'tip-hint'), /Stromleitung/);
  const box = await bubble.locator('#tip').boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 800 && box.y + box.height <= 500, 'Blase im Fenster');
  await bubble.evaluate(() => (document.getElementById('debug').hidden = true));
  await bubble.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/blase.png` : undefined, timeout: 90_000 });
  // Eine Straße zeigt ihre Auslastung als Balken.
  await bubble.mouse.move(...(await onTile(bubble, 66, 50)));
  await bubble.waitForFunction(() => document.getElementById('tip-title').textContent === 'Straße', null, WAIT);
  assert.match(await text(bubble, 'tip-bars'), /Auslastung/);
  // Ein Kraftwerk zeigt, wie stark das Netz belastet ist.
  await bubble.click('[data-tool="coal"]');
  await bubble.mouse.click(...(await onTile(bubble, 52, 48)));
  await bubble.click('[data-tool=""]');
  await bubble.evaluate(() => window.kleiki.engine.tick(300));
  await bubble.mouse.move(...(await onTile(bubble, 52, 48)));
  await bubble.waitForFunction(() => document.getElementById('tip-title').textContent === 'Kohlekraftwerk', null, WAIT);
  await bubble.waitForFunction(() => /Stromnetz/.test(document.getElementById('tip-bars').textContent), null, WAIT);
  await bubble.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/blase-kraftwerk.png` : undefined, timeout: 90_000 });
  // Freies Land hat nichts zu erklären.
  await bubble.mouse.move(...(await onTile(bubble, 75, 62)));
  await bubble.waitForSelector('#tip', { state: 'hidden', timeout: 60_000 });
  // Beim Ziehen und mit einem Werkzeug verschwindet sie.
  await bubble.mouse.move(...(await onTile(bubble, 61, 51)));
  await bubble.waitForSelector('#tip:not([hidden])', { timeout: 60_000 });
  await bubble.click('[data-tool="info"]');
  assert.ok(await bubble.isHidden('#tip'));
  await bubble.context().close();

  const tapped = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await start(tapped);
  await buildingSite(tapped);
  await tapped.click('[data-speed="0"]');
  await tapped.click('[data-tool="res"]');
  await tapped.touchscreen.tap(...(await onTile(tapped, 60, 50)));
  await tapped.click('[data-tool=""]');
  await tapped.touchscreen.tap(...(await onTile(tapped, 61, 51)));
  await tapped.waitForSelector('#tip:not([hidden])', { timeout: 60_000 });
  assert.equal(await text(tapped, 'tip-title'), 'Wohngebiet (noch leer)');
  const touchBox = await tapped.locator('#tip').boundingBox();
  assert.ok(touchBox.x >= 0 && touchBox.y >= 0 && touchBox.x + touchBox.width <= 844 && touchBox.y + touchBox.height <= 390, 'Blase im Fenster');
  await tapped.touchscreen.tap(...(await onTile(tapped, 75, 62)));
  await tapped.waitForSelector('#tip', { state: 'hidden', timeout: 60_000 });
  await tapped.context().close();
  step('Sprechblase: Maus ruht, Tipp am Handy, nur ohne Werkzeug, Straße mit Balken, freies Land ohne');

  // --- Cheat: Doppelklick auf das „o“ in „Town“ ---
  for (const touch of [false, true]) {
    const cheater = await open({ viewport: { width: 844, height: 390 }, hasTouch: touch, isMobile: touch });
    await start(cheater);
    await cheater.click('[data-speed="0"]');
    const hit = () => (touch ? cheater.tap('#cheat') : cheater.click('#cheat'));
    const before = await funds(cheater);
    // Einmal oder zweimal mit Pause dazwischen zählt nicht.
    await hit();
    await cheater.waitForTimeout(900);
    await hit();
    await cheater.waitForTimeout(900);
    assert.equal(await funds(cheater), before);
    if (touch) {
      // Zwei Tipps ohne Warten dazwischen: Der Browser ohne Grafikkarte ließe sonst Sekunden vergehen.
      const box = await cheater.locator('#cheat').boundingBox();
      const finger = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
      const session = await cheater.context().newCDPSession(cheater);
      const sent = [];
      for (let i = 0; i < 2; i++) {
        sent.push(session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: finger }));
        sent.push(session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }));
      }
      await Promise.all(sent);
    } else await cheater.dblclick('#cheat');
    await cheater.waitForFunction((n) => window.kleiki.engine.sim.totalFunds === n + 10_000, before, WAIT);
    await cheater.waitForSelector('#notices li:has-text("10.000 $ geschenkt")');
    await cheater.context().close();
  }
  step('Cheat: Doppelklick oder Doppeltippen auf das „o“ bringt 10.000 $');

  assert.deepEqual(problems, []);
  step('Keine Konsolenfehler und keine CSP-Verstöße');
} finally {
  await browser.close();
}
