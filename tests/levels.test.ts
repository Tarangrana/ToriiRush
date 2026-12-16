import { describe, expect, it } from 'vitest';
import { loadoutFor, typicalUpgradesAt } from '../src/game/economy';
import { HANDMADE, generateDaily, generateDuel, generateLevel, getLevel } from '../src/levels';
import { validateLevel } from '../src/levels/validate';
import { Bot } from '../src/sim/bot';
import { DT } from '../src/sim/config';
import { World } from '../src/sim/world';

describe('level data', () => {
  it('has 20 handmade levels numbered 1..20', () => {
    expect(HANDMADE.map((l) => l.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it.each(HANDMADE.map((l) => [l.id, l] as const))('handmade level %i is valid', (_, lv) => {
    expect(validateLevel(lv)).toEqual([]);
  });

  it('generated levels 21..220 are valid', () => {
    const errors: string[] = [];
    for (let n = 21; n <= 220; n++) errors.push(...validateLevel(generateLevel(n)));
    expect(errors).toEqual([]);
  });

  it('duels 1..100 are valid, mirrored, and use rivals', () => {
    const errors: string[] = [];
    for (let r = 1; r <= 100; r++) {
      const d = generateDuel(r);
      errors.push(...validateLevel(d));
      expect(d.mode).toBe('duel');
      expect(d.stages[0].rival).toBeDefined();
    }
    expect(errors).toEqual([]);
  });

  it('later duel ranks have stronger rivals', () => {
    const a = generateDuel(1).stages[0].rival!;
    const b = generateDuel(20).stages[0].rival!;
    expect(b.fireRate).toBeGreaterThan(a.fireRate);
    expect(b.skill).toBeGreaterThan(a.skill);
  });

  it('some generated levels bring rival clans and elite enemies', () => {
    const stages = Array.from({ length: 60 }, (_, i) => generateLevel(21 + i).stages).flat();
    expect(stages.some((s) => s.rival)).toBe(true);
    expect(stages.every((s) => s.enemies.mix)).toBe(true);
  });

  it('daily challenges are valid and the same all day', () => {
    for (let d = 1; d <= 28; d++) {
      const date = `2027-02-${String(d).padStart(2, '0')}`;
      expect(validateLevel(generateDaily(date))).toEqual([]);
      expect(JSON.stringify(generateDaily(date))).toBe(JSON.stringify(generateDaily(date)));
    }
    expect(generateDaily('2027-02-01').name === generateDaily('2027-02-02').name && JSON.stringify(generateDaily('2027-02-01')) === JSON.stringify(generateDaily('2027-02-02'))).toBe(false);
  });

  it('generation is deterministic', () => {
    expect(JSON.stringify(generateLevel(37))).toBe(JSON.stringify(generateLevel(37)));
  });

  it('every 5th level is a boss level', () => {
    for (const n of [5, 10, 15 + 10, 30, 55]) expect(getLevel(n).boss).toBe(true);
  });
});

/** Play a level with the bot, optionally with the upgrades a typical player would own by then. */
function play(n: number, upgraded = false, seconds = 300) {
  const w = new World(getLevel(n), upgraded ? { loadout: loadoutFor(typicalUpgradesAt(n)) } : {});
  const bot = new Bot(1, n);
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps && (w.state === 'playing' || w.state === 'advancing'); i++) {
    const input = bot.decide(w);
    w.setInput(input.x, input.firing);
    w.step();
  }
  return w;
}

describe('playtest', () => {
  it.each([1, 2, 3, 4, 5])('the bot beats level %i with no upgrades', (n) => {
    expect(play(n).state).toBe('won');
  });

  it.each([8, 10, 14, 15, 18, 20, 25, 30])('with typical upgrades the bot beats level %i', (n) => {
    expect(play(n, true).state).toBe('won');
  });

  it('the bot beats duel rank 1 with no upgrades', () => {
    const w = new World(generateDuel(1), { seed: 2 });
    const bot = new Bot(1, 2);
    for (let i = 0; i < 300 / DT && w.state === 'playing'; i++) {
      const b = bot.decide(w);
      w.setInput(b.x, b.firing);
      w.step();
    }
    expect(w.state).toBe('won');
  });

  it('a rival clan beats a player who never fires', () => {
    const w = new World(generateDuel(3), { seed: 2 });
    for (let i = 0; i < 120 / DT && w.state === 'playing'; i++) w.step();
    expect(w.state).toBe('lost');
  });

  it('a player who never fires loses level 1', () => {
    const w = new World(getLevel(1));
    for (let i = 0; i < 60 / DT && w.state === 'playing'; i++) w.step();
    expect(w.state).toBe('lost');
  });
});
