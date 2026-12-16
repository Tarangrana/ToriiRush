import { describe, expect, it } from 'vitest';
import { BLESSINGS, modsFrom } from '../src/game/blessings';
import {
  ROWS,
  addBlessing,
  battleDone,
  blessingChoices,
  buy,
  enter,
  levelFor,
  maxHearts,
  mysteryFor,
  newRun,
  reachable,
  runMods,
  runReward,
  shopItems,
} from '../src/game/pilgrimage';
import { validateLevel } from '../src/levels/validate';
import { Elem } from '../src/sim/types';

describe('pilgrimage map', () => {
  it('has 8 rows, a boss at the end, and every node reachable', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const run = newRun(seed, 0, 10);
      expect(run.rows.length).toBe(ROWS);
      expect(run.rows[ROWS - 1].map((n) => n.kind)).toEqual(['boss']);
      for (let r = 1; r < ROWS; r++) {
        for (const n of run.rows[r]) expect(run.rows[r - 1].some((p) => p.next.includes(n.id))).toBe(true);
      }
      for (const n of run.rows[0]) expect(n.kind).toBe('battle');
    }
  });

  it('only lets you step to connected nodes', () => {
    const run = newRun(7, 0, 10);
    expect(reachable(run).length).toBe(run.rows[0].length);
    const first = run.rows[0][0];
    expect(enter(run, first.id)).toBe(true);
    expect(reachable(run).map((n) => n.id).sort()).toEqual([...first.next].sort());
    expect(enter(run, run.rows[2][0].id)).toBe(false);
  });

  it('battle, elite and boss nodes make valid levels', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const run = newRun(seed, seed % 3, 20);
      for (const row of run.rows) {
        for (const n of row) {
          if (n.kind !== 'battle' && n.kind !== 'elite' && n.kind !== 'boss') continue;
          const lv = levelFor(run, n);
          expect(validateLevel(lv)).toEqual([]);
          if (n.kind === 'elite') expect(lv.stages[0].rival).toBeDefined();
          if (n.kind === 'boss') expect(lv.stages[0].fortress.boss).toBeDefined();
        }
      }
    }
  });
});

describe('blessings', () => {
  it('fold into sim modifiers, and souls combine', () => {
    const m = modsFrom(['twin-seals', 'twin-seals', 'ember-soul', 'gale-soul', 'grand-focus']);
    expect(m.mulBonus).toBe(2);
    expect(m.startElem).toBe(Elem.Fire | Elem.Wind);
    expect(m.meterCap).toBe(25);
  });

  it('choices are three different blessings, never a non-stacking one you own', () => {
    const run = newRun(3, 0, 10);
    addBlessing(run, 'ember-soul');
    for (let i = 0; i < 30; i++) {
      const picks = blessingChoices(run, `t${i}`, true);
      expect(picks.length).toBe(3);
      expect(new Set(picks.map((b) => b.id)).size).toBe(3);
      expect(picks.some((b) => b.id === 'ember-soul')).toBe(false);
    }
  });

  it('Stone Wall raises max hearts and heals', () => {
    const run = newRun(3, 0, 10);
    run.hearts = 2;
    addBlessing(run, 'stone-wall');
    expect(maxHearts(run)).toBe(7);
    expect(run.hearts).toBe(4);
  });

  it('every blessing has a name, description and colour', () => {
    for (const b of BLESSINGS) {
      expect(b.name.length).toBeGreaterThan(2);
      expect(b.desc.length).toBeGreaterThan(5);
      expect(b.color).toMatch(/^#/);
    }
  });
});

describe('run flow', () => {
  it('hearts carry over between battles, a loss ends the run', () => {
    const run = newRun(5, 0, 10);
    const n = run.rows[0][0];
    enter(run, n.id);
    battleDone(run, n, true, 3, 40);
    expect(run.hearts).toBe(3);
    expect(run.coins).toBe(40);
    const next = reachable(run)[0];
    enter(run, next.id);
    battleDone(run, next, false, 0, 10);
    expect(run.status).toBe('lost');
    expect(runReward(run)).toBeGreaterThan(0);
  });

  it('beating the boss wins the run and pays more', () => {
    const run = newRun(5, 0, 10);
    const boss = run.rows[ROWS - 1][0];
    battleDone(run, boss, true, 2, 100);
    expect(run.status).toBe('won');
    const lost = newRun(5, 0, 10);
    battleDone(lost, lost.rows[0][0], false, 0, 100);
    expect(runReward(run)).toBeGreaterThan(runReward(lost));
  });

  it('shops sell blessings and healing for run coins', () => {
    const run = newRun(9, 0, 10);
    const node = { id: '3-0', row: 3, col: 0, of: 1, kind: 'shop' as const, next: [] };
    const items = shopItems(run, node);
    expect(items.length).toBe(4);
    run.coins = 200;
    expect(buy(run, items[0])).toBe(true);
    expect(run.blessings.length).toBe(1);
    run.hearts = 1;
    expect(buy(run, items[3])).toBe(true);
    expect(run.hearts).toBe(3);
  });

  it('mystery events change the run', () => {
    const run = newRun(11, 0, 10);
    const node = { id: '2-1', row: 2, col: 1, of: 2, kind: 'mystery' as const, next: [] };
    const ev = mysteryFor(run, node);
    expect(ev.options.length).toBe(2);
    const before = JSON.stringify(run);
    ev.options[0].apply(run);
    expect(JSON.stringify(run)).not.toBe(before);
  });

  it('runs survive a save round-trip', () => {
    const run = newRun(13, 1, 10);
    enter(run, run.rows[0][0].id);
    addBlessing(run, 'frost-soul');
    const copy = JSON.parse(JSON.stringify(run));
    expect(reachable(copy).map((n) => n.id)).toEqual(reachable(run).map((n) => n.id));
    expect(runMods(copy).startElem).toBe(Elem.Ice);
  });
});
