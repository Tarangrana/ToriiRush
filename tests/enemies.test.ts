import { describe, expect, it } from 'vitest';
import { curse, enemies, gatehouse, mul, stage, wave } from '../src/levels/builders';
import { DT, RULES } from '../src/sim/config';
import { Kind, Team, type LevelDef, type RivalDef, type SimEvent, type StageDef } from '../src/sim/types';
import { World } from '../src/sim/world';

const quiet = enemies({ interval: 0, startDelay: 0 });

function level(s: Partial<StageDef>, extra: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 998,
    pressure: 1,
    name: 'test',
    theme: 'spring',
    stages: [stage({ length: 30, fortress: gatehouse(10_000), gates: [], enemies: quiet, ...s })],
    ...extra,
  };
}

/** Step the world, collecting events. */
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

const foes = (w: World, kind?: number) => w.units.filter((u) => u.alive && u.team === Team.Enemy && (kind === undefined || u.kind === kind));

describe('new enemy types', () => {
  it('kitsune runners reach the line much sooner than oni', () => {
    const runners = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'runner')] }) }));
    const oni = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'oni')] }) }));
    run(runners, 7.5);
    run(oni, 7.5);
    expect(runners.hearts).toBe(RULES.hearts - 1);
    expect(oni.hearts).toBe(RULES.hearts);
  });

  it('a shield oni takes four ninjas', () => {
    const w = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'shield')] }) }));
    run(w, 0.1);
    fire(w, 3);
    run(w, 5);
    expect(foes(w, Kind.Shield).length).toBe(1);
    fire(w, 2);
    run(w, 5);
    expect(foes(w, Kind.Shield).length).toBe(0);
    expect(w.stats.eliteKills).toBe(1);
  });

  it('tengu archers stop at range and shoot ninjas', () => {
    const w = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'archer')] }) }));
    run(w, 4);
    const archer = foes(w, Kind.Archer)[0];
    expect(archer).toBeDefined();
    expect(Math.abs(archer.vz)).toBeLessThan(0.2);
    expect(archer.z).toBeLessThan(29);
    // Fire along the far edge so the ninjas pass at range rather than charging it.
    w.setInput(3.9, false);
    run(w, 0.4);
    const events = [] as SimEvent[];
    fire(w, 8, 3.9);
    run(w, 3, events);
    expect(events.some((e) => e.t === 'arrow')).toBe(true);
    expect(w.stats.ambushed).toBeGreaterThan(0);
  });

  it('a tanuki bomber blows up the ninjas around it', () => {
    const w = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'bomber')] }) }), { loadout: { fireRate: 30 } });
    run(w, 1);
    const events = [] as SimEvent[];
    fire(w, 14);
    run(w, 4, events);
    const blast = events.find((e) => e.t === 'blast');
    expect(blast).toBeDefined();
    expect(w.stats.ambushed).toBeGreaterThan(0);
  });

  it('levels can set their own number of hearts', () => {
    const w = new World(level({}, { hearts: 10 }));
    expect(w.hearts).toBe(10);
    expect(w.maxHearts).toBe(10);
  });

  it('the trickle follows the stage mix', () => {
    const w = new World(level({ enemies: enemies({ interval: 0.2, startDelay: 0, mix: { runner: 1 } }) }));
    run(w, 1.5);
    const kinds = new Set(foes(w).map((u) => u.kind));
    expect([...kinds]).toEqual([Kind.Runner]);
  });
});

const rivalDef = (over: Partial<RivalDef> = {}): RivalDef => ({ fireRate: 3, skill: 1, meterMax: 999, warlordHp: 20, ...over });

describe('rival clan', () => {
  it('fires oni from the fortress wall', () => {
    const w = new World(level({ rival: rivalDef(), enemies: enemies({ interval: 0, startDelay: 0.5 }) }));
    expect(w.rival.active).toBe(true);
    const events = run(w, 3);
    expect(events.filter((e) => e.t === 'rivalFire').length).toBeGreaterThanOrEqual(6);
    expect(foes(w, Kind.Oni).length).toBeGreaterThan(0);
  });

  it('sends a warlord when its meter fills', () => {
    const w = new World(level({ rival: rivalDef({ meterMax: 4, warlordHp: 33 }), enemies: enemies({ interval: 0, startDelay: 0 }) }));
    const events = run(w, 2);
    expect(events.some((e) => e.t === 'warlord')).toBe(true);
    const warlord = foes(w, Kind.Brute)[0];
    expect(warlord.maxHp).toBe(33);
  });

  it('its oni get multiplied by gates on rival stages, and only there', () => {
    const wide = [mul(0, 15, 3, 9)];
    const rivalStage = new World(level({ gates: wide, rival: rivalDef({ fireRate: 0.0001 }), enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'oni')] }) }));
    const plainStage = new World(level({ gates: wide, enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'oni')] }) }));
    const ev = run(rivalStage, 6);
    run(plainStage, 6);
    expect(ev.some((e) => e.t === 'gate' && e.team === Team.Enemy)).toBe(true);
    expect(foes(rivalStage).length).toBeGreaterThanOrEqual(3);
    expect(foes(plainStage).length).toBe(1);
  });

  it('cursed gates swallow rival oni too', () => {
    const w = new World(level({ gates: [curse(0, 15, 2, 9)], rival: rivalDef({ fireRate: 0.0001 }), enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 3, 'oni')] }) }));
    run(w, 7);
    expect(w.gates[0].broken).toBe(true);
  });

  it('aims for the best gate', () => {
    const w = new World(level({ gates: [mul(2.6, 15, 5, 2)], rival: rivalDef(), enemies: enemies({ interval: 0, startDelay: 0 }) }));
    const xs: number[] = [];
    for (let i = 0; i < 6; i++) {
      run(w, 0.5);
      xs.push(w.rival.x);
    }
    const avg = xs.slice(2).reduce((a, b) => a + b, 0) / 4;
    expect(avg).toBeGreaterThan(1.5);
  });

  it('swings over to defend when ninjas reach its wall', () => {
    const w = new World(level({ gates: [mul(2.6, 15, 5, 2)], rival: rivalDef({ fireRate: 1 }), enemies: enemies({ interval: 0, startDelay: 0 }) }));
    w.setInput(-3.9, false);
    run(w, 0.5);
    fire(w, 25, -3.9);
    run(w, 1.6);
    expect(w.rival.targetX).toBeLessThan(0);
  });

  it('stops when its fortress falls', () => {
    const w = new World(level({ fortress: gatehouse(3), rival: rivalDef({ fireRate: 0.5 }), enemies: enemies({ interval: 0, startDelay: 5 }) }));
    fire(w, 12);
    run(w, 6);
    expect(w.state).toBe('won');
    expect(w.rival.active).toBe(false);
  });
});
