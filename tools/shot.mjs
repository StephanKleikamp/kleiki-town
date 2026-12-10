// Einzelbilder der Karte: node tools/shot.mjs <url> <ordner> [json-liste]
// Beispiel: node tools/shot.mjs http://127.0.0.1:8099/ /tmp/bilder '[{"name":"nah","city":"kyoto","distance":18}]'
import { createRequire } from 'node:module';

const require = createRequire('/root/tools/browser-check/package.json');
const { chromium } = require('playwright');

const [url, out, list] = process.argv.slice(2);
const shots = JSON.parse(list || '[{"name":"start"}]');

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const [width, height] = (process.env.SIZE || '1280x720').split('x').map(Number);
const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text()));
page.on('pageerror', (e) => console.log(e.message));
await page.goto(`${url}?debug`);
await page.click('#start', { timeout: 30_000 });
await page.waitForFunction(() => window.kleiki, null, { polling: 200, timeout: 60_000 });

for (const shot of shots) {
  if (shot.city) await page.selectOption('#city', shot.city);
  await page.waitForTimeout(500);
  await page.evaluate(({ distance, turn = 0, tilt = 48, at, debug }) => {
    const { stage } = window.kleiki;
    const { camera, controls } = stage;
    if (at) controls.target.set(at[0], 0, at[1]);
    if (distance) {
      const p = (tilt * Math.PI) / 180;
      const a = (turn * Math.PI) / 180;
      const t = controls.target;
      camera.position.set(t.x + Math.sin(a) * Math.sin(p) * distance, Math.cos(p) * distance, t.z + Math.cos(a) * Math.sin(p) * distance);
      controls.update();
    }
    document.getElementById('hint').hidden = true;
    document.getElementById('debug').hidden = !debug;
  }, shot);
  await page.waitForTimeout(shot.wait ?? 3000);
  await page.screenshot({ path: `${out}/${shot.name}.png`, timeout: 120_000 });
  console.log(shot.name, JSON.stringify(await page.evaluate(() => window.kleiki.stage.info())));
}
await browser.close();
