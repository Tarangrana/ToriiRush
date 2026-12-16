import { describe, expect, it } from 'vitest';
import { Playback, Recorder } from '../src/game/replay';
import { generateDuel, getLevel } from '../src/levels';
import { Bot } from '../src/sim/bot';
import { BASE_LOADOUT, DT } from '../src/sim/config';
import { Elem, type LevelDef } from '../src/sim/types';
import { World } from '../src/sim/world';

/** Play a level with the bot (plus one ink stroke), recording every step; then replay it. */
function roundTrip(lv: LevelDef, mods = {}) {
  const seed = 12345;
  const live = new World(lv, { seed, loadout: BASE_LOADOUT, mods });
  const rec = new Recorder('test', seed, BASE_LOADOUT, mods);
  const bot = new Bot(1, 4);
  for (let i = 0; i < 40 / DT && (live.state === 'playing' || live.state === 'advancing'); i++) {
    const b = bot.decide(live);
    live.setInput(b.x, b.firing);
    if (i === 120) {
      const pts = [0, 4, 1.5, 9, 2.5, 15];
      rec.stroke(pts);
      live.paint(pts);
    }
    rec.step(live);
    live.step();
  }
  const recording = rec.finish(live.time, live.state === 'won');
  const copy = JSON.parse(JSON.stringify(recording));
  const ghost = new World(lv, { seed: copy.seed, loadout: copy.loadout, mods: copy.mods });
  const play = new Playback(copy);
  while (!play.done) play.step(ghost);
  return { live, ghost };
}

const signature = (w: World) => ({
  state: w.state,
  time: Math.round(w.time * 1000),
  hp: w.fortresses.map((f) => f.hp),
  units: w.units.length,
  hearts: w.hearts,
  kills: w.stats.oniKills + w.stats.eliteKills,
});

describe('replays', () => {
  it('a recorded campaign level replays exactly', () => {
    const { live, ghost } = roundTrip(getLevel(9));
    expect(signature(ghost)).toEqual(signature(live));
  });

  it('a recorded duel (rival AI, shrines, strokes) replays exactly', () => {
    const { live, ghost } = roundTrip(generateDuel(3));
    expect(signature(ghost)).toEqual(signature(live));
  });

  it('a boss fight with blessings replays exactly', () => {
    const { live, ghost } = roundTrip(getLevel(10), { startElem: Elem.Thunder | Elem.Ice, mulBonus: 1 });
    expect(signature(ghost)).toEqual(signature(live));
  });

  it('recordings are compact', () => {
    const lv = getLevel(3);
    const w = new World(lv, { seed: 1 });
    const rec = new Recorder('L3', 1, BASE_LOADOUT);
    for (let i = 0; i < 3600; i++) {
      w.setInput(Math.sin(i / 40) * 3, i % 100 < 80);
      rec.step(w);
      w.step();
    }
    expect(JSON.stringify(rec.finish(60, true)).length).toBeLessThan(12_000);
  });
});
