// Browser smoke test on a phone-sized screen: menu, Dojo purchases, Armory, Settings, a full level
// played with simulated touch, the results screen, pause/resume. Fails on any console error.
// Usage: node scripts/e2e.mjs [url] [outDir]   (start `npm run dev` or `npm run preview` first)
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

// Use the project's Playwright if installed (npm i -D playwright), otherwise a global one.
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
}

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'screenshots';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

const checks = [];
const check = (name, ok, detail = '') => {
  checks.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) errors.push(`check failed: ${name}`);
};
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('torii-rush-save-v1') ?? 'null'));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

// 1. Fresh start
await page.goto(url, { waitUntil: 'load' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#menu:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(2000);
await shot('01-menu');
check('menu shows level 1', (await page.textContent('.level-chip')).includes('Level 1'));

// 2. Give the save some coins, then use the Dojo and the Armory
await page.evaluate(() => {
  localStorage.setItem('torii-rush-save-v1', JSON.stringify({ version: 1, level: 1, coins: 5000 }));
});
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#menu:not([hidden])');
await page.click('[data-a="shop"]');
await page.waitForSelector('#shop:not([hidden])');
await page.click('[data-a="buy"][data-id="rate"]');
await page.click('[data-a="buy"][data-id="rate"]');
await page.click('[data-a="buy"][data-id="twin"]');
await shot('02-dojo');
let s = await save();
check('Dojo purchases saved', s?.upgrades?.rate === 2 && s?.upgrades?.twin === 1, `rate ${s?.upgrades?.rate}, twin ${s?.upgrades?.twin}, coins ${s?.coins}`);
check('coins spent', s?.coins === 5000 - 160 - 255 - 200, `coins ${s?.coins}`);
await page.click('#shop [data-a="close"]');
check('menu dot: something to buy in the Armory', (await page.$('#menu [data-a="armory"] .dot')) !== null);
await page.click('[data-a="armory"]');
await page.waitForSelector('#armory:not([hidden])');
await page.waitForTimeout(1200);
await shot('03a-armory');
check('armory: every hero card has a picture', (await page.$$eval('#armory .arm-card img', (a) => a.filter((i) => i.naturalWidth > 0).length)) === 12);
const buy = async (tab, id) => {
  await page.click(`[data-a="tab"][data-k="${tab}"]`);
  await page.click(`.arm-card[data-id="${id}"]`);
  await page.click('#armory [data-a="act"]');
  await page.waitForTimeout(250);
};
await buy('hero', 'kunoichi');
await buy('launcher', 'crimson');
await buy('sash', 'lime');
await page.waitForTimeout(600);
await shot('03b-armory-bought');
s = await save();
check('armory: bought and equipped', s?.hero === 'kunoichi' && s?.launcher === 'crimson' && s?.band === 'lime' && s?.ownedHeroes.includes('kunoichi'), `${s?.hero} ${s?.launcher} ${s?.band}`);
check('armory: coins spent', s?.coins === 4385 - 500 - 400 - 250, `coins ${s?.coins}`);
await page.click('[data-a="tab"][data-k="hero"]');
await page.click('.arm-card[data-id="shogun"]');
check('armory: a locked hero shows its goal, not a button', (await page.$('#armory [data-a="act"]')) === null && (await page.textContent('#armory .arm-goal')).includes('Rival Duel'));
const dais = await (await page.$('#armory .arm-stage')).boundingBox();
await page.mouse.move(dais.x + dais.width / 2, dais.y + dais.height / 2);
await page.mouse.down();
await page.mouse.move(dais.x + dais.width / 2 + 120, dais.y + dais.height / 2, { steps: 6 });
await page.mouse.up();
await page.click('#armory [data-a="close"]');
await page.waitForSelector('#menu:not([hidden])');
await page.click('[data-a="settings"]');
await page.waitForSelector('#settings:not([hidden])');
await page.click('#settings [data-a="music"]');
await shot('04-settings');
s = await save();
check('music setting saved', s?.settings?.music === false);
await page.click('#settings [data-a="close"]');

// 3. Play level 1 with touch: hold and sweep
await page.click('[data-a="play"]');
await page.waitForTimeout(600);
await shot('05-intro');
await page.waitForTimeout(1800);
const box = await (await page.$('#game')).boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height * 0.7;
await page.mouse.move(cx, cy);
await page.mouse.down();
let resultShown = false;
for (let t = 0; t < 120 && !resultShown; t++) {
  await page.mouse.move(cx + Math.sin(t / 3) * 40, cy, { steps: 3 });
  await page.waitForTimeout(400);
  if (t === 10) await shot('06-play');
  resultShown = await page.isVisible('#result:not([hidden])');
}
await page.mouse.up();
if (!resultShown) await page.waitForSelector('#result:not([hidden])', { timeout: 60000 });
await page.waitForTimeout(700);
await shot('07-result');
check('level 1 won', (await page.textContent('.ribbon')).includes('Victory'));
await page.click('[data-a="claim"]');
await page.waitForTimeout(900);
s = await save();
check('progress saved after claim', s?.level === 2 && s?.stats?.wins === 1, `level ${s?.level}`);
await shot('08-claimed');

// 4. Next level, pause, resume, quit
await page.click('[data-a="next"]');
await page.waitForTimeout(2800);
await page.click('#pause-btn');
await page.waitForSelector('#pause:not([hidden])');
await shot('09-pause');
await page.click('#pause [data-a="resume"]');
await page.waitForTimeout(500);
check('resumed', await page.isHidden('#pause'));
await page.click('#pause-btn');
await page.click('#pause [data-a="quit"]');
await page.waitForSelector('#menu:not([hidden])');
check('back at menu on level 2', (await page.textContent('.level-chip')).includes('Level 2'));

// 5. Rival duel from the menu
await page.click('[data-a="duel"]');
await page.waitForTimeout(2600);
check('duel HUD shows rank 1', (await page.textContent('#hud-level')).includes('Duel · Rank 1'));
check('duel has 10 hearts', (await page.$$('#hud-hearts svg')).length === 10);
await page.mouse.move(cx, cy);
await page.mouse.down();
for (let t = 0; t < 8; t++) {
  await page.mouse.move(cx + Math.sin(t / 2) * 50, cy, { steps: 3 });
  await page.waitForTimeout(400);
}
await shot('10-duel');
const rivalState = await page.evaluate(() => {
  const w = window.__game?.world;
  return w ? { active: w.rival.active, enemies: w.enemyCount } : null;
});
check('rival clan is firing', !!rivalState?.active && rivalState.enemies > 0, JSON.stringify(rivalState));
await page.mouse.up();
await page.click('#pause-btn');
await page.click('#pause [data-a="quit"]');
await page.waitForSelector('#menu:not([hidden])');
check('back at menu after duel, still rank 1', /· 1\b/.test(await page.textContent('[data-a="duel"]')));

// 6. Journey map: replaying a beaten level from it doesn't move progress backwards or forwards
await page.click('[data-a="journey"]');
await page.waitForSelector('.lv-grid');
await shot('11-journey');
check('journey: level 1 beaten, level 2 is next', (await page.getAttribute('.lv[data-n="1"]', 'class')).includes('done') && (await page.getAttribute('.lv[data-n="2"]', 'class')).includes('now'));
check('journey: level 3 locked', await page.isDisabled('.lv[data-n="3"]'));
await page.click('.lv[data-n="1"]');
await page.waitForTimeout(2600);
check('journey replays level 1', (await page.textContent('#hud-level')).includes('Level 1'));

// 7. Ink brush: arm it, paint a path, the ninjas get a stroke to follow and the ink drops
await page.click('#brush-btn');
await page.mouse.move(cx - 60, cy - 120);
await page.mouse.down();
for (let i = 0; i <= 10; i++) await page.mouse.move(cx - 60 + i * 12, cy - 120 - i * 25, { steps: 2 });
await page.mouse.up();
await page.waitForTimeout(300);
const ink = await page.evaluate(() => {
  const w = window.__game?.world;
  return w ? { strokes: w.strokes.length, ink: Math.round(w.ink) } : null;
});
await shot('12-brush');
check('brush painted a stroke', !!ink && ink.strokes > 0 && ink.ink < 100, JSON.stringify(ink));
await page.click('#pause-btn');
await page.click('#pause [data-a="quit"]');
await page.waitForSelector('#menu:not([hidden])');
s = await save();
check('replay kept progress at level 2', s?.level === 2, `level ${s?.level}`);

// 8. Daily challenge
await page.click('[data-a="daily"]');
await page.waitForTimeout(2600);
check('daily HUD', (await page.textContent('#hud-level')).includes('Daily'));
await shot('13-daily');
await page.click('#pause-btn');
await page.click('#pause [data-a="quit"]');
await page.waitForSelector('#menu:not([hidden])');

// 9. Pilgrimage: open a run, pick the first battle, retreat (which ends the run)
await page.click('[data-a="pilgrimage"]');
await page.waitForSelector('.map-node.can');
await shot('14-pilgrimage-map');
s = await save();
check('pilgrimage run saved', !!s?.run && s.run.status === 'active', s?.run?.status);
await page.click('.map-node.can', { force: true });
await page.waitForTimeout(2600);
check('pilgrimage battle HUD', (await page.textContent('#hud-level')).includes('Trial'));
await page.click('#pause-btn');
await page.click('#pause [data-a="quit"]');
await page.waitForSelector('[data-a="done"]');
await shot('15-run-end');
await page.click('[data-a="done"]');
await page.waitForSelector('#menu:not([hidden])');
s = await save();
check('retreat ended the run', s?.run === null && s?.stats?.runs >= 1, `runs ${s?.stats?.runs}`);

console.log(checks.join('\n'));
console.log(errors.length ? `\nERRORS:\n${errors.join('\n')}` : '\nno console errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
