import { FIELD } from '../sim/config';
import type { GateDef, StageDef } from '../sim/types';

/** Fraction of time a (possibly moving) gate covers lane x. */
function coverage(g: GateDef, x: number): number {
  if (!g.move) return Math.abs(x - g.x) <= g.w / 2 ? 1 : 0;
  const samples = 48;
  let hit = 0;
  for (let i = 0; i < samples; i++) {
    const gx = g.x + g.move.range * Math.sin((i / samples) * Math.PI * 2);
    if (Math.abs(x - gx) <= g.w / 2) hit++;
  }
  return hit / samples;
}

export interface LaneStats {
  /** Expected multiplier of the best straight lane. */
  best: number;
  bestX: number;
  /** Mean multiplier across all lanes. */
  mean: number;
  /** Total stash on +N gates minus curses, in the best lane. */
  flat: number;
}

/**
 * Rough "how strong is this stage" estimate: follow a straight lane from the launcher and
 * multiply through every ×N gate it crosses. Used by the generator to size fortress HP.
 */
export function laneStats(stage: StageDef): LaneStats {
  const gates = [...stage.gates].sort((a, b) => a.z - b.z);
  let best = 0;
  let bestX = 0;
  let sum = 0;
  let count = 0;
  let flatBest = 0;
  const max = FIELD.halfWidth - 0.6;
  for (let x = -max; x <= max + 1e-6; x += 0.1) {
    let m = 1;
    let flat = 0;
    for (const g of gates) {
      const p = coverage(g, x);
      if (p === 0) continue;
      if (g.op === 'mul') m *= 1 + p * (g.v - 1);
      else if (g.op === 'elem') m *= 1 + p * 0.3;
      else if (g.op === 'add') flat += p * g.v * m;
      else flat -= p * g.v;
    }
    for (const o of stage.obstacles) {
      if (o.type === 'wall' && Math.abs(x - o.x) < o.w / 2) m *= 0.85;
      else if (o.type === 'spinner' && Math.abs(x - o.x) < o.len) m *= 0.75;
      else if (o.type === 'saw' && Math.abs(x - o.x) < o.move.range + o.radius) m *= 0.85;
    }
    sum += m;
    count++;
    if (m > best) {
      best = m;
      bestX = x;
      flatBest = flat;
    }
  }
  return { best, bestX, mean: sum / count, flat: flatBest };
}
