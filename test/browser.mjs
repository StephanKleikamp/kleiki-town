// Browser-Test: node test/browser.mjs <url>
// Braucht Playwright aus /root/tools/browser-check. WebGL läuft ohne Grafikkarte
// über SwiftShader und ist deshalb sehr langsam, die Wartezeiten sind großzügig.
import assert from 'node:assert/strict';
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

async function open(options) {
  const context = await browser.newContext({ ...options, httpCredentials });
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
const text = (page, id) => page.textContent(`#${id}`);

try {
  const page = await open({ viewport: { width: 800, height: 500 } });
  const title = await page.textContent('#title');
  assert.match(title, /Micropolis is a registered trademark of Micropolis Corporation \(Micropolis GmbH\)/);
  assert.match(title, /Veränderte Fassung/);
  // Die Marke von Electronic Arts darf in der Oberfläche nicht vorkommen.
  assert.doesNotMatch(await page.content(), new RegExp(['sim', 'city'].join(''), 'i'));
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

  await page.selectOption('#city', 'kyoto');
  await page.waitForFunction((d) => document.getElementById('date').textContent !== d, paused, WAIT);
  step(`Stadtwechsel nach Kyoto, ${await text(page, 'date')}`);

  await page.click('#about-open');
  assert.match(await page.textContent('#about'), /Micropolis is a registered trademark/);
  for (const href of await page.locator('#about a[href^="/lizenzen/"]').evaluateAll((a) => a.map((x) => x.href))) {
    const response = await page.request.get(href);
    assert.equal(response.status(), 200, href);
  }
  await page.click('#about button');
  await page.waitForFunction(() => !document.getElementById('about').open, null, WAIT);
  step('„Über“ mit Hinweis und Lizenztexten, lässt sich schließen');
  await page.context().close();

  // Handy mit Fingern. Playwright kann nur tippen, Gesten gehen über das DevTools-Protokoll.
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await start(phone);
  const boxes = await phone.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    hud: document.querySelector('.hud').getBoundingClientRect().bottom,
  }));
  assert.ok(boxes.width <= 390, `Seite ist ${boxes.width} breit`);
  assert.ok(boxes.hud < 160, `Leiste reicht bis ${boxes.hud}`);
  step(`Handy: nichts ragt über den Rand, Leiste ${Math.round(boxes.hud)} px hoch`);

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

  assert.deepEqual(problems, []);
  step('Keine Konsolenfehler und keine CSP-Verstöße');
} finally {
  await browser.close();
}
