// Screenshot any levels with the autopilot playing.
// Usage: node scripts/shots.mjs <baseUrl> <outDir> <level[:seconds]> ...
//   e.g. node scripts/shots.mjs http://127.0.0.1:5173/ screenshots 1:6 5:12 10:15
//   A spec starting with d plays a Rival Duel rank instead: d3:20
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
}

const [base = 'http://127.0.0.1:5173/', out = 'screenshots', ...specs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const size = process.env.SIZE ?? '390x844';
const [width, height] = size.split('x').map(Number);
const errors = [];
for (const spec of specs.length ? specs : ['1:8']) {
  const [level, seconds = '10'] = spec.split(':');
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`L${level}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`L${level}: ${m.text()}`));
  const query = level.startsWith('d') ? `duel=${level.slice(1)}` : `level=${level}`;
  await page.goto(`${base}?${query}&bot=1`, { waitUntil: 'load' });
  await page.waitForTimeout(Number(seconds) * 1000);
  const file = `${out}/level-${level}-${seconds}s-${size}.png`;
  await page.screenshot({ path: file });
  const info = await page.evaluate(() => {
    const w = window.__game?.world;
    return w ? `${w.state} stage ${w.stage + 1}/${w.level.stages.length} hp ${w.fortress.hp} units ${w.units.length}` : 'no world';
  });
  console.log(file, '—', info);
  await page.close();
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no errors');
