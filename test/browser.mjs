// Browser-Test: node test/browser.mjs <url>
// Braucht Playwright aus /root/tools/browser-check.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire('/root/tools/browser-check/package.json');
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8099/';

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(e.message));
page.on('requestfailed', (r) => problems.push(`fehlgeschlagen: ${r.url()}`));

const text = (id) => page.textContent(`#${id}`);
const step = (name) => console.log(`✔ ${name}`);

try {
  await page.goto(url);
  await page.waitForSelector('#start:not([disabled])', { timeout: 20_000 });
  const title = await page.textContent('#title');
  assert.match(title, /Micropolis is a registered trademark of Micropolis Corporation \(Micropolis GmbH\)/);
  assert.match(title, /Veränderte Fassung/);
  // Die Marke von Electronic Arts darf in der Oberfläche nicht vorkommen.
  assert.doesNotMatch(await page.content(), new RegExp(['sim', 'city'].join(''), 'i'));
  step('Titelbild mit Pflicht-Hinweis, Engine geladen');

  await page.click('#start');
  await page.click('[data-speed="256"]');
  const date = await text('date');
  const funds = await text('funds');
  const population = await text('population');
  await page.waitForTimeout(8000);
  assert.notEqual(await text('date'), date);
  assert.notEqual(await text('funds'), funds);
  assert.notEqual(await text('population'), population);
  step(`Simulation läuft: ${date} -> ${await text('date')}, ${await text('funds')}, ${await text('population')} Einwohner`);

  assert.ok(await page.locator('#events li').count() > 0);
  assert.match(await text('demand'), /^[+-]?\d{1,3} % \/ [+-]?\d{1,3} % \/ [+-]?\d{1,3} %$/);
  step(`Rückmeldungen kommen an, Nachfrage ${await text('demand')}`);

  await page.click('[data-speed="0"]');
  await page.waitForTimeout(300);
  const paused = await text('date');
  await page.waitForTimeout(1500);
  assert.equal(await text('date'), paused);
  step('Pause hält die Zeit an');

  await page.selectOption('#city', 'kyoto');
  await page.waitForTimeout(300);
  assert.notEqual(await text('date'), paused);
  step('Stadtwechsel');

  await page.click('#about-open');
  assert.match(await page.textContent('#about'), /Micropolis is a registered trademark/);
  for (const href of await page.locator('#about a[href^="/lizenzen/"]').evaluateAll((a) => a.map((x) => x.href))) {
    const response = await page.request.get(href);
    assert.equal(response.status(), 200, href);
  }
  step('„Über“ mit Hinweis und Lizenztexten');

  assert.deepEqual(problems, []);
  step('Keine Konsolenfehler');
} finally {
  await browser.close();
}
