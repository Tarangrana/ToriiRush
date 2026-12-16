// Takes the README screenshots (docs/screenshots/*.png) from a running build of the game.
// Usage:
//   npm run build && npx vite preview --port 4173
//   npm run readme-shots -- http://localhost:4173/ docs/screenshots
// Timings are for a slow software renderer; on a real GPU a banner may be up instead: adjust.
// Needs Playwright (npm i -D playwright, then npx playwright install chromium).
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
}

const [base = 'http://localhost:4173/', out = 'docs/screenshots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

// A mid-campaign player: tips already seen, High graphics, sound off.
const FOES = 'giant dragon lord fire ice wind thunder drum mirror sage lantern brush rival runner shield bomber archer'.split(' ');
const stars = Object.fromEntries(Array.from({ length: 23 }, (_, i) => [`L${i + 1}`, i % 4 === 2 ? 2 : 3]));
function saveFor(hero, launcher, band) {
  return {
    version: 1, level: 24, duelRank: 6, seenFoes: FOES, stars, run: null, daily: {}, coins: 12840,
    upgrades: { rate: 4, twin: 4, might: 5, focus: 4, fortune: 4 },
    hero, launcher, band,
    ownedHeroes: ['shadow', 'kunoichi', 'ronin', 'snow', 'frog'],
    ownedLaunchers: ['jade', 'crimson', 'taiko', 'koi', 'gold'],
    ownedBands: ['cyan', 'lime', 'gold', 'pink'],
    settings: { sfx: false, music: false, haptics: false, quality: 'high' },
    stats: { wins: 23, losses: 4, launched: 52000, oni: 31000, duelWins: 5, runs: 2, runsWon: 1 },
  };
}

// [file, query, hero, launcher, sash, seconds to wait, extra steps]
const SHOTS = [
  ['menu', '', 'shadow', 'jade', 'cyan', 5],
  ['gates', '?level=16&bot=1', 'shadow', 'jade', 'cyan', 15],
  ['victory', '?level=3&bot=1', 'shadow', 'jade', 'cyan', 20],
  ['boss', '?level=10&bot=1', 'ronin', 'crimson', 'gold', 22],
  ['winter', '?level=18&bot=1', 'snow', 'tortoise', 'cyan', 18],
  ['duel', '?duel=5&bot=1', 'kunoichi', 'koi', 'pink', 22],
  ['armory-heroes', '', 'shadow', 'jade', 'cyan', 3, async (p) => {
    await p.click('[data-a="armory"]');
    await p.waitForSelector('#armory:not([hidden])');
    await p.click('#armory .arm-card[data-id="celestial"]');
  }],
  ['armory-launchers', '', 'shadow', 'jade', 'cyan', 3, async (p) => {
    await p.click('[data-a="armory"]');
    await p.waitForSelector('#armory:not([hidden])');
    await p.click('#armory [data-a="tab"][data-k="launcher"]');
    await p.click('#armory .arm-card[data-id="phoenix"]');
  }],
  ['pilgrimage', '', 'shadow', 'jade', 'cyan', 2, async (p) => {
    await p.click('[data-a="pilgrimage"]');
  }],
];

// ONLY=gates,duel retakes just those.
const only = process.env.ONLY?.split(',');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
for (const [file, query, hero, launcher, band, seconds, steps] of SHOTS) {
  if (only && !only.includes(file)) continue;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript((save) => localStorage.setItem('torii-rush-save-v1', JSON.stringify(save)), saveFor(hero, launcher, band));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${file}: ${e}`));
  await page.goto(`${base}${query}`, { waitUntil: 'load' });
  if (!query) await page.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
  if (steps) await steps(page);
  await page.waitForTimeout(seconds * 1000);
  await page.screenshot({ path: `${out}/${file}.png` });
  const info = await page.evaluate(() => {
    const w = window.__game?.world;
    return w ? `${w.state}, stage ${w.stage + 1}, fortress ${Math.round(w.fortress.hp)}, units ${w.units.length}` : '';
  });
  console.log(`${out}/${file}.png ${info}`);
  await ctx.close();
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no errors');
