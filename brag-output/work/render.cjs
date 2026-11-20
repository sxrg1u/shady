// Rendert comp.html Bild für Bild. node render.cjs stills 1.2,4.0 | node render.cjs all
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
(async () => {
  const [mode, list] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('Fehler:', e.message));
  await page.goto('file://' + path.join(__dirname, 'comp.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all(['800 40px Unbounded', '700 40px "Atkinson Hyperlegible"', '700 40px "JetBrains Mono"'].map(f => document.fonts.load(f))));
  const ok = await page.evaluate(() => document.fonts.check('800 40px Unbounded'));
  if (!ok) throw new Error('Unbounded nicht geladen');
  const times = mode === 'all' ? Array.from({ length: 600 }, (_, i) => i / 30) : list.split(',').map(Number);
  const dir = path.join(__dirname, mode === 'all' ? 'frames' : 'stills'); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < times.length; i++) {
    await page.evaluate(t => window.render(t), times[i]);
    const name = mode === 'all' ? String(i).padStart(4, '0') + '.png' : `t${times[i].toFixed(2)}.png`;
    await page.screenshot({ path: path.join(dir, name), type: 'png' });
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
