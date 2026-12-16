import { STATS } from './config';
import { Kind, Team, type RivalDef } from './types';
import { predictGateX } from './predict';
import type { World } from './world';

export interface RivalInput {
  x: number;
  firing: boolean;
}

const BIN = 0.5;
const BINS = 20; // covers x from −5 to 5

/**
 * The rival clan's launcher AI. It plays the same game from the other end: it aims its oni
 * through the gates that multiply them most, steers away from the player's crowd so its oni
 * survive the trip, and swings over to defend when ninjas close in on its fortress.
 * `skill` (0..1) sets reaction time, aim error and how often it pauses.
 * Deterministic: it only reads the world and the world clock.
 */
export class RivalBrain {
  private next = 0;
  private aim = 0;
  private readonly crowd = new Float32Array(BINS);

  constructor(
    private readonly def: RivalDef,
    private readonly seed: number,
  ) {}

  decide(w: World): RivalInput {
    const s = this.def.skill;
    if (w.time >= this.next) {
      this.next = w.time + 0.2 + (1 - s) * 0.6;
      this.aim = this.think(w);
    }
    const wobble = Math.sin(w.time * 2.3 + this.seed) * (0.3 + (1 - s));
    const pause = Math.sin(w.time * 0.55 + this.seed * 1.7) > 0.72 + s * 0.3;
    return { x: this.aim + wobble, firing: !pause };
  }

  private think(w: World): number {
    const R = w.rival;
    const f = w.fortress;
    const s = this.def.skill;
    const muzzleZ = R.z - 1.1;
    const lineZ = w.lineZ;

    // Where is the player's crowd? Bin ninjas between the two lines by x.
    const crowd = this.crowd;
    crowd.fill(0);
    let threatX = 0;
    let threat = 0;
    for (const u of w.units) {
      if (!u.alive || u.team !== Team.Player) continue;
      const b = Math.max(0, Math.min(BINS - 1, Math.floor((u.x + 5) / BIN)));
      crowd[b] += u.kind === Kind.Grandmaster ? 5 : 1;
      // Ninjas near the wall are a threat; weigh closer ones (and the Grandmaster) more.
      const d = f.z - u.z;
      if (d > 0 && d < 9) {
        const weight = (u.kind === Kind.Grandmaster ? 8 : 1) / (1 + d * 0.5);
        threat += weight;
        threatX += u.x * weight;
      }
    }
    if (threat > 2.5 - s) return threatX / threat;

    // Attack: score each lane by the gates ahead of its oni, predicting sliding gates.
    const speed = STATS[Kind.Oni].speed;
    let bestX = 0;
    let best = -Infinity;
    for (let x = -R.maxX; x <= R.maxX + 1e-6; x += 0.25) {
      let score = 1;
      for (const g of w.gates) {
        if (!g.twoWay || g.broken || g.z >= muzzleZ || g.z <= lineZ) continue;
        const gx = predictGateX(w, g, (muzzleZ - g.z) / speed);
        if (Math.abs(x - gx) > g.w / 2 - 0.2) continue;
        if (g.op === 'mul') score *= g.v;
        else if (g.op === 'add') score += g.remaining / 12;
        else if (g.op === 'sub') score *= 0.25;
      }
      for (const o of w.obstacles) {
        if (o.z > muzzleZ || o.z < lineZ) continue;
        if (o.type === 'spinner' && Math.abs(x - o.x) < o.len + 0.3) score *= 0.55;
        else if (o.type === 'saw' && Math.abs(x - o.x) < 1.2) score *= 0.75;
        else if (o.type === 'wall' && Math.abs(x - o.x) < o.w / 2 + 0.2) score *= 0.7;
      }
      for (const sh of w.shrines) {
        if (sh.owner === -1 && sh.stage === w.stage && sh.z < muzzleZ && Math.abs(x - sh.x) < 1.1) score *= 1 + 0.5 * s;
      }
      // Skilled rivals avoid firing straight into the player's stream.
      let density = 0;
      const b = Math.floor((x + 5) / BIN);
      for (let k = b - 1; k <= b + 1; k++) if (k >= 0 && k < BINS) density += crowd[k];
      score /= 1 + density * 0.2 * s;
      score *= 1 - Math.abs(x) * 0.02;
      if (score > best) {
        best = score;
        bestX = x;
      }
    }
    return bestX + Math.sin(w.time * 1.1 + this.seed) * (1 - s) * 1.8;
  }
}

