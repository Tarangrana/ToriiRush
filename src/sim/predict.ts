import type { GateState } from './types';
import type { World } from './world';

/** Where a gate will be `ahead` seconds from now (sliding gates move; others stay put). */
export function predictGateX(w: World, g: GateState, ahead: number): number {
  const m = g.def.move;
  if (!m) return g.x;
  return g.baseX + m.range * Math.sin(g.phase + m.speed * w.moverMult * ahead);
}
