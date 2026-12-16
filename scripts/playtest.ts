// Headless balance playtest: the bot plays every level and prints how it went.
// Usage: npm run playtest -- [fromLevel] [toLevel] [seeds] [--suggest out.json]
import { writeFileSync } from 'node:fs';
import { NO_UPGRADES, loadoutFor, typicalUpgradesAt } from '../src/game/economy';
import { generateDuel, getLevel } from '../src/levels';
import { laneStats } from '../src/levels/analysis';
import { targetTime } from '../src/levels/par';
import { Bot } from '../src/sim/bot';
import { DT, STATS } from '../src/sim/config';
import { Kind, type Loadout } from '../src/sim/types';
import { World } from '../src/sim/world';

const args = process.argv.slice(2);
const duelIdx = args.indexOf('--duels');
const duels = duelIdx >= 0;
if (duels) args.splice(duelIdx, 1);
const suggestIdx = args.indexOf('--suggest');
const suggestPath = suggestIdx >= 0 ? args.splice(suggestIdx, 2)[1] : null;
const [from = 1, to = 40, seeds = 3] = args.map(Number);

interface StageRun {
  fight: number;
  hp: number;
  lane: number;
}
interface Result {
  won: boolean;
  time: number;
  peak: number;
  heartsLost: number;
  oni: number;
  brutes: number;
  stages: StageRun[];
}

function play(n: number, loadout: Loadout, seed: number, skill: number): Result {
  const lv = duels ? generateDuel(n) : getLevel(n);
  const w = new World(lv, { seed: n * 1000 + seed, loadout });
  const bot = new Bot(skill, seed);
  const limit = Math.round(300 / DT);
  const stages: StageRun[] = [];
  let stageStart = 0;
  for (let i = 0; i < limit && (w.state === 'playing' || w.state === 'advancing'); i++) {
    const input = bot.decide(w);
    w.setInput(input.x, input.firing);
    w.step();
    for (const e of w.events) {
      if (e.t === 'stageStart') stageStart = w.time;
      if (e.t === 'fortressDestroyed') {
        const s = lv.stages[e.stage];
        const travel = s.length / STATS[Kind.Ninja].speed + 0.3;
        stages.push({ fight: Math.max(0.5, w.time - stageStart - travel), hp: s.fortress.hp, lane: laneStats(s).best });
      }
    }
    w.events.length = 0;
  }
  return {
    won: w.state === 'won',
    time: w.time,
    peak: w.stats.peakCrowd,
    heartsLost: w.maxHearts - w.hearts,
    oni: w.stats.oniKills,
    brutes: w.stats.bruteKills,
    stages,
  };
}

const pad = (s: string | number, n: number) => String(s).padEnd(n);
if (duels) {
  // Duel rank r should be beatable with the upgrades of campaign level ~2r.
  console.log(pad('rank', 5) + pad('clan', 20) + pad('fort HP', 9) + pad('rival rate/skill', 18) + pad('base', 6) + pad('casual', 8) + pad('│ upg', 7) + pad('time', 6) + pad('hearts lost', 12) + pad('casual', 7));
  for (let r = from; r <= to; r++) {
    const d = generateDuel(r);
    const rv = d.stages[0].rival!;
    const lo = loadoutFor(typicalUpgradesAt(r * 2));
    const res = (l: Loadout, skill: number) => Array.from({ length: seeds }, (_, i) => play(r, l, i + 1, skill));
    const base = res(loadoutFor(NO_UPGRADES), 1);
    const baseCasual = res(loadoutFor(NO_UPGRADES), 0.6);
    const upg = res(lo, 1);
    const casual = res(lo, 0.6);
    const wins = (x: Result[]) => `${x.filter((y) => y.won).length}/${x.length}`;
    const avg = (x: Result[], f: (y: Result) => number) => x.reduce((a, y) => a + f(y), 0) / x.length;
    console.log(
      pad(r, 5) + pad(d.name, 20) + pad(d.stages[0].fortress.hp, 9) + pad(`${rv.fireRate}/s · ${rv.skill}`, 18) + pad(wins(base), 6) + pad(wins(baseCasual), 8) +
      pad('│ ' + wins(upg), 7) + pad(avg(upg, (y) => y.time).toFixed(0) + 's', 6) + pad(avg(upg, (y) => y.heartsLost).toFixed(1), 12) + pad(wins(casual), 7),
    );
  }
  process.exit(0);
}
console.log(
  pad('lvl', 4) + pad('name', 20) + pad('fort HP', 15) + pad('lane×', 6) + pad('base', 5) + pad('casual', 7) +
  pad('│ upg', 7) + pad('time', 6) + pad('target', 7) + pad('casual', 7) + pad('peak', 5) + pad('dps/(r·lane)', 13) + 'upgrades',
);
const suggestions: Record<number, number[]> = {};
const ratios: number[] = [];
let totalTime = 0;
for (let n = from; n <= to; n++) {
  const lv = getLevel(n);
  const hp = lv.stages.map((s) => s.fortress.hp).join('/');
  const lane = Math.max(...lv.stages.map((s) => laneStats(s).best));
  const ups = typicalUpgradesAt(n);
  const lo = loadoutFor(ups);
  const base: Result[] = [];
  const baseCasual: Result[] = [];
  const upg: Result[] = [];
  const casual: Result[] = [];
  for (let s = 1; s <= seeds; s++) {
    base.push(play(n, loadoutFor(NO_UPGRADES), s, 1));
    baseCasual.push(play(n, loadoutFor(NO_UPGRADES), s, 0.6));
    upg.push(play(n, lo, s, 1));
    casual.push(play(n, lo, s, 0.6));
  }
  const wins = (r: Result[]) => `${r.filter((x) => x.won).length}/${r.length}`;
  const avg = (r: Result[], f: (x: Result) => number) => r.reduce((s, x) => s + f(x), 0) / r.length;
  const t = avg(upg, (x) => x.time);
  totalTime += t;
  const stageRatios = upg.flatMap((r) => r.stages.map((s) => s.hp / s.fight / (lo.fireRate * (1 + lo.twinChance) * s.lane)));
  ratios.push(...stageRatios);
  const target = targetTime(lv);
  // Overhead that doesn't scale with HP: travel to each fortress and rolling between stages.
  const overhead = lv.stages.reduce((s, st) => s + st.length / 6.5 + 0.3, 0) + (lv.stages.length - 1) * 1.6;
  const factor = upg.every((r) => r.won) ? (target - overhead) / Math.max(1, t - overhead) : 0.8;
  suggestions[n] = lv.stages.map((s) => Math.round((s.fortress.hp * Math.min(2.5, Math.max(0.4, factor))) / 10) * 10);
  console.log(
    pad(n, 4) + pad(lv.name.slice(0, 19), 20) + pad(hp, 15) + pad(lane.toFixed(1), 6) + pad(wins(base), 5) + pad(wins(baseCasual), 7) +
    pad('│ ' + wins(upg), 7) + pad(t.toFixed(0) + 's', 6) + pad(target.toFixed(0) + 's', 7) + pad(wins(casual), 7) +
    pad(avg(upg, (x) => x.peak).toFixed(0), 5) +
    pad(stageRatios.length ? (stageRatios.reduce((a, b) => a + b, 0) / stageRatios.length).toFixed(2) : '-', 13) +
    Object.values(ups).join(' '),
  );
}
ratios.sort((a, b) => a - b);
console.log(`\nAverage level length with expected upgrades: ${(totalTime / (to - from + 1)).toFixed(1)}s`);
if (ratios.length) console.log(`dps / (rate × lane): median ${ratios[Math.floor(ratios.length / 2)].toFixed(3)}, p25 ${ratios[Math.floor(ratios.length / 4)].toFixed(3)}, p75 ${ratios[Math.floor((ratios.length * 3) / 4)].toFixed(3)}`);
if (suggestPath) {
  writeFileSync(suggestPath, JSON.stringify(suggestions, null, 1));
  console.log(`Suggested fortress HP written to ${suggestPath}`);
}
