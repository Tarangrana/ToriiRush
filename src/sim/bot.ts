import { FIELD, STATS } from './config';
import { Kind, Team } from './types';
import { predictGateX } from './predict';
import type { World } from './world';

export interface BotInput {
  x: number;
  firing: boolean;
}

/**
 * A simple autopilot. Used by the balance playtest, the tests, and the menu's background demo.
 * It aims for the lane with the best gates ahead, and swings over to defend when oni get close.
 * `skill` 0..1 adds hesitation and aim error.
 */
export class Bot {
  private nextThink = 0;
  private aimX = 0;
  private sweep = 0;

  constructor(private readonly skill = 1, private readonly seed = 1) {}

  decide(w: World): BotInput {
    if (w.time >= this.nextThink) {
      this.nextThink = w.time + 0.15 + (1 - this.skill) * 0.3;
      this.aimX = this.think(w);
    }
    this.sweep += 0.016;
    const wobble = Math.sin(this.sweep * 3.1 + this.seed) * (0.25 + (1 - this.skill) * 0.9);
    const max = FIELD.halfWidth - FIELD.launcherMargin;
    const x = Math.max(-max, Math.min(max, this.aimX + wobble));
    const hesitate = this.skill < 1 && Math.sin(w.time * 0.7 + this.seed * 3) > 0.6 + this.skill * 0.4;
    return { x, firing: !hesitate };
  }

  private think(w: World): number {
    // 0. Dodge: get the launcher out of a boss slam's lane.
    const max = FIELD.halfWidth - FIELD.launcherMargin;
    for (const h of w.hazards) {
      if (h.kind !== 'slam' || h.warn <= 0) continue;
      const L = w.launcher.x;
      if (L > h.x0 - 1 && L < h.x1 + 1) {
        const left = h.x0 - 1.3;
        const right = h.x1 + 1.3;
        if (left < -max) return right;
        if (right > max) return left;
        return Math.abs(L - left) < Math.abs(L - right) ? left : right;
      }
    }

    // 1. Defend: the oni closest to the line, if it's getting close.
    const lineZ = w.lineZ;
    let threat: { x: number; d: number } | null = null;
    for (const u of w.units) {
      if (!u.alive || u.team !== Team.Enemy) continue;
      if (u.kind === Kind.Archer) continue; // archers hold back; the crowd deals with them
      const d = u.z - lineZ;
      const danger = u.kind === Kind.Brute || u.kind === Kind.Runner ? 11 : u.kind === Kind.Bomber ? 9 : 7;
      if (d < danger && (!threat || d < threat.d)) threat = { x: u.x, d };
    }
    if (threat) return threat.x;

    // 2. Attack: score lanes by the gates ahead, predicting where moving gates will be.
    const muzzleZ = w.launcher.z + FIELD.muzzleOffset;
    const speed = STATS[Kind.Ninja].speed;
    const fortressZ = w.fortress.z;
    const ahead = w.gates.filter((g) => !g.broken && g.z > muzzleZ && g.z < fortressZ);
    let bestX = 0;
    let best = -Infinity;
    for (let x = -max; x <= max + 1e-6; x += 0.25) {
      let score = 1;
      for (const g of ahead) {
        const gx = predictGateX(w, g, (g.z - muzzleZ) / speed);
        if (Math.abs(x - gx) > g.w / 2 - 0.2) continue;
        if (g.op === 'mul') score *= g.v;
        else if (g.op === 'add') score += g.remaining / 12;
        else if (g.op === 'sub') score *= 0.25;
        else score *= 1.4; // an element seal
      }
      for (const o of w.obstacles) {
        if (o.z < muzzleZ || o.z > fortressZ) continue;
        if (o.type === 'spinner' && Math.abs(x - o.x) < o.len + 0.3) score *= 0.55;
        else if (o.type === 'saw' && Math.abs(x - o.x) < 1.2) score *= 0.75;
        else if (o.type === 'wall' && Math.abs(x - o.x) < o.w / 2 + 0.2) score *= 0.7;
      }
      // Open shrines along the lane are worth taking.
      for (const sh of w.shrines) {
        if (sh.owner === -1 && sh.stage === w.stage && sh.z > muzzleZ && Math.abs(x - sh.x) < 1.1) score *= 1.5;
      }
      // Mild preference for the middle so the crowd reaches the fortress.
      score *= 1 - Math.abs(x) * 0.02;
      if (score > best) {
        best = score;
        bestX = x;
      }
    }
    const err = (1 - this.skill) * 1.2;
    return bestX + (err ? (Math.sin(w.time * 1.7 + this.seed) * err) : 0);
  }
}

