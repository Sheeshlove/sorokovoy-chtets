// Проходит пролог в настоящем браузере: телефон и компьютер, все четыре исхода. Нужен playwright.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(process.env.PLAYWRIGHT || import.meta.url)('playwright');
const root = new URL('../', import.meta.url), types = { js: 'text/javascript', css: 'text/css', html: 'text/html', json: 'application/json' };
const server = createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
  try { const b = await readFile(new URL(`.${path}`, root)); r.writeHead(200, { 'content-type': types[path.split('.').pop()] || 'text/plain' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`, shots = new URL('shots/', import.meta.url).pathname;
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (options) => {
  const page = await browser.newPage(options);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('#menu .two button', { timeout: 90000 });
  return page;
};
const shot = (page, name) => page.waitForTimeout(700).then(() => page.screenshot({ path: `${shots}${name}.png`, timeout: 90000 }));
const mode = page => page.evaluate(() => game.session.mode);
const click = (page, text) => page.locator('#panel .list button', { hasText: text }).first().click();
/** Нажимает первые варианты, пока игра не вернётся на площадь. */
const toSquare = async page => { for (let i = 0; i < 40 && await mode(page) !== 'explore'; i++) await page.locator('#panel .list button').first().click(); };
const force = (page, d) => page.evaluate(d => { game.session.dice.d20 = () => d; }, d);
export { open, shot, mode, click, toSquare, force, errors, browser, server };

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, desk = { viewport: { width: 1280, height: 760 } };
  const { runs } = await import('./routes.mjs');
  for (const [name, run] of Object.entries(runs)) {
    const page = await open(name.startsWith('phone') ? phone : desk);
    await run(page, { shot: n => shot(page, n), mode: () => mode(page), click: t => click(page, t), toSquare: () => toSquare(page), force: d => force(page, d) });
    console.log(`прошёл: ${name}, исход ${await page.evaluate(() => game.session.outcome || '—')}`);
    await page.close();
  }
  await browser.close();
  server.close();
  if (errors.length) { console.log('Ошибки в браузере:', [...new Set(errors)]); process.exit(1); }
}
