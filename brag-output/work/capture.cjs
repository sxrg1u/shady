// Nimmt echte Spielszenen aus Stay Shady auf (Debug-Modus: fester Zufall, feste Bildrate).
// Ergebnis: work/clips/<name>/0000.png ... (Spiel-Canvas, 960x960, 30 fps)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'clips');
const BASE = 'debug=1&lang=de&flashes=0';

// Bot: bleibt im Schatten, sucht sonst den nächsten schattigen Punkt
const BOT = `window.__bot = () => {
  if (!S || !S.p) return;
  const inPillar = (x, y) => S.pillars.some(r => x > r.x - 10 && x < r.x + r.w + 10 && y > r.y - 10 && y < r.y + r.h + 10);
  const ok = (x, y) => x > 20 && x < 460 && y > 20 && y < 460 && !inPillar(x, y) && lightAt(x, y) < 0.5;
  const t = S.target;
  if (t && ok(t.x, t.y) && ok(t.x + 8, t.y) && ok(t.x - 8, t.y)) return;
  let best = null, bd = 1e9;
  for (let x = 24; x < 460; x += 12) for (let y = 24; y < 460; y += 12) {
    if (!ok(x, y) || !ok(x + 12, y) || !ok(x - 12, y) || !ok(x, y + 12) || !ok(x, y - 12)) continue;
    const d = Math.hypot(x - S.p.x, y - S.p.y);
    if (d < bd) { bd = d; best = { x, y }; }
  }
  if (best) S.target = best;
};`;

const PILLAR_FOLLOW = `const d = dirOf(S.az); S.target = { x: 240 + d.x * 78, y: 240 + d.y * 78 };`;

const CLIPS = [
  { name: 'hook', query: 'screen=menu&frames=5', n: 96, steps: [[`startExtra('pillar', { seed: 72 }); S.grace = 1e9; S.t = 34;`, 20]], each: PILLAR_FOLLOW },
  ...[['garden', 4, 21, 270], ['roof', 5, 22, 270], ['cellar', 5, 27, 310], ['fair', 3, 51, 270],
      ['ship', 3, 52, 570], ['moon', 3, 53, 270], ['city', 3, 56, 270], ['mirror', 3, 58, 270]]
    .map(([m, l, s, f]) => ({ name: 'map-' + m, query: `map=${m}&level=${l}&seed=${s}&frames=${f}`, n: 18, bot: true })),
  { name: 'boss-eater', query: 'level=6&seed=31&boss=eater&frames=230', n: 64, bot: true },
  { name: 'boss-dusk', query: 'map=garden&level=6&seed=32&boss=dusk&frames=200', n: 64, bot: true },
  { name: 'chaos', query: 'level=6&seed=6&event=colorchaos&frames=140', n: 50, bot: true },
  { name: 'royale', query: 'screen=menu&frames=5', n: 50, bot: true, steps: [
    [`P.settings.name = 'Anna'; RNet.me = 0;
      RNet.players = [['Anna', 'schatten', 'none'], ['Ben', 'moos', 'zylinder'], ['Cleo', 'pflaume', 'blume'], ['Dino', 'glut', 'party'], ['Emma', 'geist', 'krone'], ['Finn', 'honig', 'pirat']]
        .map(([name, skin, hat], id) => ({ id, name, skin: SKIN_BY[skin] ? skin : 'schatten', hat: HAT_BY[hat] ? hat : 'none', alive: true }));
      startExtra('royale', { seed: 75, map: 'yard', online: true }); S.xr.n = 8; S.grace = 1e9;`, 200],
    [`S.t = 50; RNet.players.forEach((p, i) => { if (!i) return; const a = i * 1.3; p.x = p.dx = 240 + Math.cos(a) * (70 + i * 18); p.y = p.dy = 240 + Math.sin(a) * (70 + i * 14); });`, 20]] },
];

function serve() {
  const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const s = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    const f = path.join(ROOT, rel);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok(s)));
}
const settle = page => page.waitForFunction(() => window.shadyDebug && window.shadyDebug.done, null, { timeout: 60000 })
  .then(() => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))));

(async () => {
  const only = process.argv[2] ? process.argv[2].split(',') : null;
  const server = await serve(), port = server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 1100 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('Fehler:', e.message));
  for (const c of CLIPS) {
    if (only && !only.includes(c.name)) continue;
    const dir = path.join(OUT, c.name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    await page.goto(`http://127.0.0.1:${port}/index.html?${BASE}&${c.query}`);
    await settle(page);
    await page.evaluate(BOT);
    for (const [code, fr] of c.steps || []) { await page.evaluate(`(() => { ${code} })()`); await page.evaluate(n => window.shadyDebug.advance(n), fr); await settle(page); }
    for (let i = 0; i < c.n; i++) {
      if (c.bot) await page.evaluate('window.__bot()');
      if (c.each) await page.evaluate(`(() => { ${c.each} })()`);
      await page.evaluate(n => window.shadyDebug.advance(n), 2); await settle(page);
      const url = await page.evaluate(() => document.getElementById('game').toDataURL('image/png'));
      fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log('ok', c.name);
  }
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
