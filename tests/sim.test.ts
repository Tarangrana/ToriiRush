import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { add, curse, enemies, gatehouse, mul, spinner, stage, wall } from '../src/levels/builders';
import { DT, FIELD, RULES } from '../src/sim/config';
import { Kind, Team, type LevelDef, type StageDef } from '../src/sim/types';
import { World } from '../src/sim/world';

const quiet = enemies({ interval: 0, startDelay: 999 });

function level(...stages: Partial<StageDef>[]): LevelDef {
  return {
    id: 999,
    pressure: 1,
    name: 'test',
    theme: 'spring',
    stages: stages.map((s) => stage({ length: 30, fortress: gatehouse(10_000), gates: [], enemies: quiet, ...s })),
  };
}

function run(w: World, seconds: number) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) w.step();
}

/** Fire exactly `n` shots from x, then stop. */
function fire(w: World, n: number, x = 0) {
  w.setInput(x, true);
  const start = w.stats.fired;
  let guard = 0;
  while (w.stats.fired - start < n && guard++ < 10_000) w.step();
  w.setInput(x, false);
}

const players = (w: World) => w.units.filter((u) => u.alive && u.team === Team.Player);
const enemiesOf = (w: World) => w.units.filter((u) => u.alive && u.team === Team.Enemy);

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('stays in range', () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThanOrEqual(5);
    }
  });
});

describe('launcher', () => {
  it('fires at the loadout rate', () => {
    const w = new World(level({}), { loadout: { fireRate: 6 } });
    w.setInput(0, true);
    run(w, 2);
    expect(w.stats.fired).toBeGreaterThanOrEqual(11);
    expect(w.stats.fired).toBeLessThanOrEqual(13);
  });

  it('stays on the rail', () => {
    const w = new World(level({}));
    w.setInput(100, false);
    run(w, 2);
    expect(w.launcher.x).toBeCloseTo(FIELD.halfWidth - FIELD.launcherMargin, 5);
  });

  it('launches a Grandmaster when the meter fills', () => {
    const w = new World(level({}), { loadout: { meterMax: 5 } });
    fire(w, 5);
    expect(w.stats.grandmasters).toBe(1);
    expect(w.units.some((u) => u.kind === Kind.Grandmaster)).toBe(true);
    expect(w.meter).toBe(0);
  });
});

describe('gates', () => {
  it('×3 turns one ninja into three', () => {
    const w = new World(level({ gates: [mul(0, 10, 3, 4)] }));
    fire(w, 1);
    run(w, 3);
    expect(players(w).length).toBe(3);
  });

  it('chained gates multiply, and clones never re-trigger a gate', () => {
    const w = new World(level({ gates: [mul(0, 8, 2, 6), mul(0, 14, 3, 6)] }));
    fire(w, 1);
    run(w, 3.5);
    expect(players(w).length).toBe(6);
  });

  it('+N hands out exactly N ninjas, then is spent', () => {
    const w = new World(level({ gates: [add(0, 10, 10, 5)] }));
    fire(w, 6);
    run(w, 2.5);
    expect(players(w).length).toBe(6 + 10);
    expect(w.gates[0].broken).toBe(true);
    expect(w.gates[0].remaining).toBe(0);
  });

  it('a cursed gate swallows N ninjas, then breaks', () => {
    const w = new World(level({ gates: [curse(0, 10, 4, 5)] }));
    fire(w, 7);
    run(w, 2.5);
    expect(players(w).length).toBe(3);
    expect(w.gates[0].broken).toBe(true);
  });

  it('ignores units that miss the gate opening', () => {
    const w = new World(level({ gates: [mul(3, 10, 3, 2)] }));
    fire(w, 3, -3);
    run(w, 3);
    expect(players(w).length).toBe(3);
  });

  it('respects the player cap', () => {
    const w = new World(level({ gates: [mul(0, 8, 5, 8), mul(0, 12, 5, 8), mul(0, 16, 5, 8)] }), { playerCap: 50 });
    fire(w, 10);
    run(w, 3);
    expect(w.playerCount).toBeLessThanOrEqual(50 * 1.15);
  });
});

describe('combat', () => {
  it('ninja and oni trade 1:1', () => {
    const w = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [{ t: 0, count: 5, kind: 'oni' }] }) }));
    run(w, 0.1);
    expect(enemiesOf(w).length).toBe(5);
    fire(w, 5);
    run(w, 6);
    expect(enemiesOf(w).length).toBe(0);
    expect(players(w).length).toBe(0);
    expect(w.stats.oniKills).toBe(5);
  });

  it('a brute soaks up 12 ninjas', () => {
    const w = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [{ t: 0, count: 1, kind: 'brute' }] }) }));
    run(w, 0.1);
    fire(w, 11);
    run(w, 5);
    expect(enemiesOf(w).length).toBe(1);
    fire(w, 3);
    run(w, 5);
    expect(enemiesOf(w).length).toBe(0);
    expect(w.stats.bruteKills).toBe(1);
  });

  it('enemies that reach the line cost hearts, and losing all hearts loses the level', () => {
    const w = new World(level({ length: 20, enemies: enemies({ interval: 0, startDelay: 0, waves: [{ t: 0, count: 1, kind: 'brute' }, { t: 1, count: 1, kind: 'oni' }] }) }));
    run(w, 15);
    expect(w.hearts).toBe(0);
    expect(w.stats.heartsLost).toBe(RULES.hearts);
    expect(w.state).toBe('lost');
  });
});

describe('fortress and stages', () => {
  it('takes one damage per ninja and the level is won when it falls', () => {
    const w = new World(level({ fortress: gatehouse(5) }));
    fire(w, 4);
    run(w, 6);
    expect(w.fortress.hp).toBe(1);
    expect(w.state).toBe('playing');
    fire(w, 1);
    run(w, 6);
    expect(w.state).toBe('won');
  });

  it('advances to the next stage and clears leftover enemies', () => {
    const w = new World(
      level(
        // Narrow fortress so the oni spawn out of reach of shots fired along the edge.
        { fortress: gatehouse(3, 3), enemies: enemies({ interval: 0, startDelay: 1, waves: [{ t: 3, count: 4, kind: 'oni' }] }) },
        { fortress: gatehouse(3) },
      ),
    );
    run(w, 3.2);
    expect(enemiesOf(w).length).toBe(4);
    // Slide to the edge first, then fire so the shots slip past the oni.
    w.setInput(3.8, false);
    run(w, 0.5);
    fire(w, 3, 3.8);
    let guard = 0;
    while (w.state === 'playing' && guard++ < 1000) w.step();
    expect(w.state).toBe('advancing');
    expect(enemiesOf(w).length).toBe(0);
    run(w, RULES.advanceTime + 0.1);
    expect(w.state).toBe('playing');
    expect(w.stage).toBe(1);
    expect(w.launcher.z).toBeCloseTo(w.stageStarts[1], 5);
  });

  it('the Grandmaster hits the fortress for double its HP', () => {
    const w = new World(level({ fortress: gatehouse(1000) }), { loadout: { meterMax: 1, grandmasterHp: 30 } });
    fire(w, 1);
    run(w, 12);
    expect(w.fortress.hp).toBe(1000 - 60);
  });
});

describe('last stand', () => {
  it('at 25% HP a fortress sends a final wave and speeds up its gates', () => {
    const w = new World(level({ fortress: gatehouse(120), gates: [mul(0, 10, 3, 6, { range: 1, speed: 1, phase: 0 })] }), { loadout: { fireRate: 20 } });
    const events: string[] = [];
    fire(w, 60);
    for (let i = 0; i < 600 && !w.fortress.lastStand; i++) {
      w.step();
      events.push(...w.events.map((e) => e.t));
      w.events.length = 0;
    }
    expect(w.fortress.lastStand).toBe(true);
    expect(events).toContain('lastStand');
    expect(w.moverMult).toBeGreaterThan(1);
    // The final wave (10 + HP/150 oni) spawns at the wall, where the crowd is already fighting.
    const alive = w.units.filter((u) => u.alive && u.team === Team.Enemy).length;
    expect(alive + w.stats.oniKills).toBeGreaterThanOrEqual(10);
  });
});

describe('obstacles', () => {
  it('a spinner destroys ninjas that touch it', () => {
    const w = new World(level({ obstacles: [spinner(0, 10, 2.5, 3)] }));
    fire(w, 10);
    run(w, 5);
    expect(players(w).length).toBeLessThan(10);
  });

  it('ninjas flow around a wall', () => {
    const w = new World(level({ fortress: gatehouse(10), obstacles: [wall(0, 10, 3, 1)] }));
    fire(w, 10);
    run(w, 10);
    expect(w.state).toBe('won');
  });
});

describe('determinism', () => {
  it('same seed and inputs give the same result', () => {
    const lv = level({
      fortress: gatehouse(300),
      gates: [mul(-2, 10, 2, 3), mul(2, 10, 3, 3)],
      enemies: enemies({ interval: 1, waves: [{ t: 5, count: 10, kind: 'oni' }] }),
    });
    const sig = () => {
      const w = new World(lv, { seed: 5 });
      for (let i = 0; i < 1200; i++) {
        w.setInput(Math.sin(i / 50) * 3, i % 200 < 150);
        w.step();
      }
      return [w.units.length, w.fortress.hp, w.stats.oniKills, w.hearts, Math.round(w.units.reduce((s, u) => s + u.x * 1000 + u.z, 0))];
    };
    expect(sig()).toEqual(sig());
  });
});
