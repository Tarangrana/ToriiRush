import { describe, expect, it } from 'vitest';
import { enemies, gatehouse, mul, seal, spinner, stage, wave } from '../src/levels/builders';
import { DT, RULES, STATS } from '../src/sim/config';
import { Elem, Kind, Team, type LevelDef, type SimEvent, type StageDef } from '../src/sim/types';
import { World } from '../src/sim/world';

function level(s: Partial<StageDef>): LevelDef {
  return {
    id: 997,
    pressure: 1,
    name: 'elements',
    theme: 'spring',
    stages: [stage({ length: 30, fortress: gatehouse(10_000), gates: [], enemies: enemies({ interval: 0, startDelay: 0 }), ...s })],
  };
}

function run(w: World, seconds: number, events: SimEvent[] = []) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.step();
    events.push(...w.events);
    w.events.length = 0;
  }
  return events;
}

function fire(w: World, n: number, x = 0) {
  w.setInput(x, true);
  const start = w.stats.fired;
  for (let g = 0; g < 10_000 && w.stats.fired - start < n; g++) w.step();
  w.setInput(x, false);
}

const ninjas = (w: World) => w.units.filter((u) => u.alive && u.team === Team.Player);
const foes = (w: World) => w.units.filter((u) => u.alive && u.team === Team.Enemy);

describe('elemental seals', () => {
  it('give passing ninjas their element, and clones inherit it', () => {
    const w = new World(level({ gates: [seal(0, 8, 'fire', 6), mul(0, 14, 3, 6)] }));
    fire(w, 2);
    run(w, 2.5);
    const ns = ninjas(w);
    expect(ns.length).toBe(6);
    expect(ns.every((u) => u.elem & Elem.Fire)).toBe(true);
  });

  it('elements stack', () => {
    const w = new World(level({ gates: [seal(0, 8, 'fire', 6), seal(0, 14, 'wind', 6)] }));
    fire(w, 1);
    run(w, 2.5);
    expect(ninjas(w)[0].elem).toBe(Elem.Fire | Elem.Wind);
  });

  it('wind ninjas run faster and leap over blades', () => {
    const w = new World(level({ length: 55, gates: [seal(0, 5, 'wind', 6)], obstacles: [spinner(0, 12, 3, 3)] }));
    fire(w, 10);
    run(w, 3);
    expect(ninjas(w).length).toBe(10);
    expect(ninjas(w)[0].speed).toBeCloseTo(STATS[Kind.Ninja].speed * RULES.windSpeed, 5);
  });

  it('fire splashes onto nearby enemies', () => {
    const plain = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 12, 'oni')] }) }), { seed: 4 });
    const fiery = new World(level({ gates: [seal(0, 6, 'fire', 9)], enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 12, 'oni')] }) }), { seed: 4 });
    run(plain, 1.5);
    run(fiery, 1.5);
    fire(plain, 3);
    const ev = [] as SimEvent[];
    fire(fiery, 3);
    run(plain, 4);
    run(fiery, 4, ev);
    expect(ev.some((e) => e.t === 'splash')).toBe(true);
    expect(fiery.stats.oniKills).toBeGreaterThan(plain.stats.oniKills);
  });

  it('ice freezes enemies, and frozen enemies shatter without fighting back', () => {
    const w = new World(level({ gates: [seal(0, 6, 'ice', 9)], enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 6, 'oni')] }) }), { seed: 2 });
    run(w, 2);
    const ev = [] as SimEvent[];
    fire(w, 4);
    run(w, 4, ev);
    expect(ev.some((e) => e.t === 'freeze')).toBe(true);
    // Four ninjas beat six oni: frozen ones die without trading.
    expect(w.stats.oniKills).toBeGreaterThan(4);
  });

  it('thunder chains to more enemies', () => {
    const w = new World(level({ gates: [seal(0, 6, 'thunder', 9)], enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 10, 'oni')] }) }), { seed: 3 });
    run(w, 1.5);
    const ev = [] as SimEvent[];
    fire(w, 2);
    run(w, 4, ev);
    const chain = ev.find((e) => e.t === 'chain');
    expect(chain).toBeDefined();
    expect(w.stats.oniKills).toBeGreaterThan(2);
  });

  it('elemental ninjas hit fortresses harder', () => {
    const w = new World(level({ gates: [seal(0, 6, 'fire', 9)] }));
    fire(w, 3);
    run(w, 6);
    expect(w.fortress.maxHp - w.fortress.hp).toBe(6);
  });

  it('enemies ignore seals, even on two-way rival stages', () => {
    const w = new World(level({
      gates: [seal(0, 15, 'fire', 9)],
      rival: { fireRate: 0.0001, skill: 1, meterMax: 999, warlordHp: 10 },
      enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 2, 'oni')] }),
    }));
    run(w, 7);
    expect(foes(w).every((u) => u.elem === 0)).toBe(true);
  });
});
