import { describe, expect, it } from 'vitest';
import { enemies, gatehouse, stage } from '../src/levels/builders';
import { DT, RULES } from '../src/sim/config';
import { Team, type LevelDef } from '../src/sim/types';
import { World } from '../src/sim/world';

const lv: LevelDef = {
  id: 994,
  pressure: 1,
  name: 'ink',
  theme: 'spring',
  stages: [stage({ length: 40, fortress: gatehouse(10_000), gates: [], enemies: enemies({ interval: 0, startDelay: 0 }) })],
};
const run = (w: World, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) w.step();
};

describe('ink brush', () => {
  it('a stroke costs ink by its length', () => {
    const w = new World(lv);
    const s = w.paint([0, 5, 0, 10]);
    expect(s).not.toBeNull();
    expect(w.ink).toBeCloseTo(RULES.inkMax - 5 * RULES.inkCost, 5);
  });

  it('a stroke longer than the ink allows is cut short', () => {
    const w = new World(lv);
    w.ink = 30;
    const s = w.paint([0, 5, 0, 30])!;
    const len = Math.hypot(s.pts[s.pts.length - 2] - s.pts[0], s.pts[s.pts.length - 1] - s.pts[1]);
    expect(len).toBeCloseTo(30 / RULES.inkCost, 1);
    expect(w.ink).toBeCloseTo(0, 5);
  });

  it('tiny strokes are ignored', () => {
    const w = new World(lv);
    expect(w.paint([0, 5, 0.2, 5.3])).toBeNull();
    expect(w.ink).toBe(RULES.inkMax);
  });

  it('ninjas that touch a stroke follow it', () => {
    const w = new World(lv);
    w.paint([0, 3, 0, 8, 3.5, 14, 3.5, 22]);
    w.setInput(0, true);
    run(w, 0.5);
    w.setInput(0, false);
    run(w, 2.6);
    const ninjas = w.units.filter((u) => u.team === Team.Player && u.alive);
    expect(ninjas.length).toBeGreaterThan(1);
    const avgX = ninjas.reduce((a, u) => a + u.x, 0) / ninjas.length;
    expect(avgX).toBeGreaterThan(2.5);
  });

  it('strokes fade after a while, and ink refills', () => {
    const w = new World(lv);
    w.paint([0, 3, 0, 12]);
    run(w, RULES.strokeLife + 0.1);
    expect(w.strokes.length).toBe(0);
    expect(w.ink).toBe(RULES.inkMax);
  });

  it('at most three strokes stay on the road', () => {
    const w = new World(lv);
    for (let i = 0; i < 4; i++) {
      w.ink = RULES.inkMax;
      w.paint([-3 + i * 2, 3, -3 + i * 2, 6]);
    }
    expect(w.strokes.length).toBe(RULES.maxStrokes);
  });
});
