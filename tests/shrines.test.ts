import { describe, expect, it } from 'vitest';
import { enemies, gatehouse, mul, stage, wave } from '../src/levels/builders';
import { DT, RULES } from '../src/sim/config';
import { Elem, Kind, Team, type LevelDef, type Mods, type ShrineKind, type SimEvent, type StageDef } from '../src/sim/types';
import { World } from '../src/sim/world';

function level(s: Partial<StageDef>, hearts?: number): LevelDef {
  return {
    id: 996,
    pressure: 1,
    name: 'shrines',
    theme: 'spring',
    hearts,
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
function hold(w: World, seconds: number, x = 0, events: SimEvent[] = []) {
  w.setInput(x, true);
  run(w, seconds, events);
  w.setInput(x, false);
  return events;
}
const shrineAt = (kind: ShrineKind) => ({ shrines: [{ x: 0, z: 12, kind }] });

describe('shrines', () => {
  it('a steady stream of ninjas captures a shrine', () => {
    const w = new World(level(shrineAt('drum')), { loadout: { fireRate: 12 } });
    const ev = hold(w, 8);
    expect(w.shrines[0].owner).toBe(Team.Player);
    expect(ev.some((e) => e.t === 'shrine')).toBe(true);
  });

  it('the war drum speeds up firing for a while', () => {
    const w = new World(level(shrineAt('drum')), { loadout: { fireRate: 12 } });
    hold(w, 8);
    expect(w.boosts.rate).toBeGreaterThan(0);
    const before = w.stats.fired;
    hold(w, 1);
    expect(w.stats.fired - before).toBeGreaterThanOrEqual(Math.floor(12 * RULES.drumMult) - 1);
  });

  it('the spirit lantern restores a heart', () => {
    const w = new World(level({ ...shrineAt('lantern'), enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'runner')] }) }), { loadout: { fireRate: 12 } });
    w.setInput(4, false);
    run(w, 7.5);
    expect(w.hearts).toBe(RULES.hearts - 1);
    hold(w, 8);
    expect(w.hearts).toBe(RULES.hearts);
  });

  it('the sage stone makes the next launch a Grandmaster', () => {
    const w = new World(level(shrineAt('sage')), { loadout: { fireRate: 12 } });
    const ev = hold(w, 8);
    expect(ev.some((e) => e.t === 'grandmaster')).toBe(true);
  });

  it('enemies standing on a shrine take it for their side', () => {
    const w = new World(level({ ...shrineAt('lantern'), enemies: enemies({ interval: 0.3, batch: 3, startDelay: 0 }) }));
    w.fortress.hp = 5000;
    run(w, 20);
    expect(w.shrines[0].owner).toBe(Team.Enemy);
    expect(w.fortress.hp).toBeGreaterThan(5000);
  });
});

describe('blessings (mods)', () => {
  const withMods = (mods: Partial<Mods>, s: Partial<StageDef> = {}) => new World(level(s), { mods, loadout: { fireRate: 6 } });

  it('Twin Seals: ×gates give one extra ninja', () => {
    const w = withMods({ mulBonus: 1 }, { gates: [mul(0, 10, 2, 9)] });
    w.setInput(0, true);
    for (let i = 0; i < 1000 && w.stats.fired < 1; i++) w.step();
    w.setInput(0, false);
    run(w, 2.5);
    expect(w.playerCount).toBe(3);
  });

  it('elemental souls launch ninjas with an element', () => {
    const w = withMods({ startElem: Elem.Ice });
    hold(w, 1);
    expect(w.units.filter((u) => u.kind === Kind.Ninja).every((u) => u.elem === Elem.Ice)).toBe(true);
  });

  it('Stone Wall adds hearts, and runs can start hurt', () => {
    const w = new World(level({}, 3), { mods: { extraHearts: 2 }, startHearts: 2 });
    expect(w.maxHearts).toBe(5);
    expect(w.hearts).toBe(2);
  });

  it('Grand Focus caps the Grandmaster meter', () => {
    const w = withMods({ meterCap: 25 });
    expect(w.meterMax).toBe(25);
  });

  it('Restless Spirits brings fallen ninjas back', () => {
    const w = withMods({ ghostChance: 1 }, { enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 6, 'oni')] }) });
    run(w, 1);
    const ev = hold(w, 1.2);
    run(w, 4, ev);
    expect(ev.some((e) => e.t === 'ghost')).toBe(true);
  });

  it('Badger Ward makes tanuki blasts harmless', () => {
    const w = new World(level({ enemies: enemies({ interval: 0, startDelay: 0, waves: [wave(0, 1, 'bomber')] }) }), { mods: { bombWard: true }, loadout: { fireRate: 30 } });
    run(w, 1);
    hold(w, 0.5);
    const ev = run(w, 4);
    expect(ev.some((e) => e.t === 'blast')).toBe(true);
    expect(w.stats.ambushed).toBe(0);
  });
});
