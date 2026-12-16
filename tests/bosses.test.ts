import { describe, expect, it } from 'vitest';
import { boss, enemies, mul, stage } from '../src/levels/builders';
import { Bot } from '../src/sim/bot';
import { DT, RULES } from '../src/sim/config';
import { Team, type BossKind, type LevelDef, type SimEvent } from '../src/sim/types';
import { World } from '../src/sim/world';

function bossLevel(kind: BossKind, hp = 5000, gates = [mul(-2.5, 10, 2, 3), mul(2.5, 10, 3, 3), mul(0, 20, 2, 4)]): LevelDef {
  return {
    id: 995,
    pressure: 1,
    name: 'boss',
    theme: 'night',
    boss: true,
    stages: [stage({ length: 34, fortress: boss(hp, kind), gates, enemies: enemies({ interval: 0, startDelay: 0 }) })],
  };
}
function run(w: World, seconds: number, events: SimEvent[] = [], input?: () => void) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    input?.();
    w.step();
    events.push(...w.events);
    w.events.length = 0;
  }
  return events;
}

describe('bosses', () => {
  it('the Oni Giant marks a lane, then slams it', () => {
    const w = new World(bossLevel('giant'));
    w.setInput(0, true);
    const ev = run(w, 6);
    expect(ev.some((e) => e.t === 'bossWarn' && e.kind === 'slam')).toBe(true);
    expect(ev.some((e) => e.t === 'bossStrike' && e.kind === 'slam')).toBe(true);
  });

  it('a slam on the launcher stuns it', () => {
    const w = new World(bossLevel('giant'));
    w.setInput(0, true);
    const ev = run(w, 6);
    expect(ev.some((e) => e.t === 'stun')).toBe(true);
    expect(w.hearts).toBe(RULES.hearts);
  });

  it('dodging the slam avoids the stun (the bot dodges)', () => {
    const w = new World(bossLevel('giant'));
    const bot = new Bot(1, 1);
    const ev = run(w, 10, [], () => {
      const b = bot.decide(w);
      w.setInput(b.x, b.firing);
    });
    expect(ev.some((e) => e.t === 'stun')).toBe(false);
  });

  it('ninjas in a marked lane scatter, so the slam crushes fewer of them', () => {
    const slamKills = (scatter: number) => {
      const old = RULES.slamScatter;
      RULES.slamScatter = scatter;
      try {
        const w = new World(bossLevel('giant'));
        w.setInput(0, true);
        const hit = run(w, 6).find((e) => e.t === 'bossStrike' && e.kind === 'slam');
        return hit && hit.t === 'bossStrike' ? hit.killed : 0;
      } finally {
        RULES.slamScatter = old;
      }
    };
    const still = slamKills(0);
    const scattered = slamKills(RULES.slamScatter);
    expect(still).toBeGreaterThan(5);
    expect(scattered).toBeGreaterThan(0);
    expect(scattered).toBeLessThan(still);
  });

  it('the Storm Dragon sweeps fire across the road and burns ninjas', () => {
    const w = new World(bossLevel('dragon'));
    w.setInput(0, true);
    const ev = run(w, 9);
    expect(ev.some((e) => e.t === 'bossStrike' && e.kind === 'sweep')).toBe(true);
    expect(ev.some((e) => e.t === 'death' && e.cause === 'boss')).toBe(true);
  });

  it('the Castle Lord shuffles the gates', () => {
    const w = new World(bossLevel('lord'));
    const before = w.gates.map((g) => g.baseX).join(',');
    run(w, 6);
    expect(w.gates.map((g) => g.baseX).join(',')).not.toBe(before);
  });

  it('the Castle Lord raises walls that block ninjas', () => {
    const w = new World(bossLevel('lord'));
    const ev = run(w, 10);
    expect(ev.some((e) => e.t === 'bossStrike' && e.kind === 'wall')).toBe(true);
  });

  it('enters phase 2 at half HP and calls for help', () => {
    const w = new World(bossLevel('giant', 400), { loadout: { fireRate: 20 } });
    const bot = new Bot(1, 2);
    const ev = run(w, 30, [], () => {
      const b = bot.decide(w);
      w.setInput(b.x, b.firing);
    });
    expect(ev.some((e) => e.t === 'bossPhase')).toBe(true);
    expect(w.boss === null || w.boss.phase2).toBe(true);
  });

  it('bosses fall like fortresses, and their attacks stop', () => {
    const w = new World(bossLevel('dragon', 120), { loadout: { fireRate: 20 } });
    const bot = new Bot(1, 3);
    run(w, 40, [], () => {
      const b = bot.decide(w);
      w.setInput(b.x, b.firing);
    });
    expect(w.state).toBe('won');
    expect(w.hazards.length).toBe(0);
    expect(w.units.filter((u) => u.team === Team.Enemy && u.alive).length).toBe(0);
  });
});
