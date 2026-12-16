// Sim performance check: the autopilot plays crowded levels and we time every step.
// Usage: npm run bench -- [level ...]   (defaults to a few of the most crowded levels)
import { loadoutFor, typicalUpgradesAt } from '../src/game/economy';
import { generateDuel, getLevel } from '../src/levels';
import { Bot } from '../src/sim/bot';
import { DT } from '../src/sim/config';
import { World } from '../src/sim/world';

const picks = process.argv.slice(2);
const runs = picks.length ? picks : ['20', '37', '42', '50', 'd9', 'd16'];
console.log('level  steps  peak units  avg ms/step  p99 ms  max ms  (budget at 60 Hz: 16.7 ms per frame)');
for (const p of runs) {
  const duel = p.startsWith('d');
  const n = Number(duel ? p.slice(1) : p);
  const lv = duel ? generateDuel(n) : getLevel(n);
  const w = new World(lv, { seed: 7, loadout: loadoutFor(typicalUpgradesAt(duel ? n * 2 : n)) });
  const bot = new Bot(1, 1);
  const times: number[] = [];
  let peak = 0;
  for (let i = 0; i < 120 / DT && (w.state === 'playing' || w.state === 'advancing'); i++) {
    const input = bot.decide(w);
    w.setInput(input.x, input.firing);
    const t0 = performance.now();
    w.step();
    times.push(performance.now() - t0);
    w.events.length = 0;
    peak = Math.max(peak, w.units.length);
  }
  times.sort((a, b) => a - b);
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const p99 = times[Math.floor(times.length * 0.99)];
  console.log(
    `${p.padEnd(7)}${String(times.length).padEnd(7)}${String(peak).padEnd(12)}${avg.toFixed(3).padEnd(13)}${p99.toFixed(3).padEnd(8)}${times[times.length - 1].toFixed(2)}`,
  );
}
