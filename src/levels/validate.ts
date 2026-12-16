import { FIELD } from '../sim/config';
import type { LevelDef } from '../sim/types';

const EPS = 1e-6;

/** Returns a list of problems with a level. Empty means valid. */
export function validateLevel(level: LevelDef): string[] {
  const errors: string[] = [];
  const where = (s: number, what: string) => `level ${level.id} stage ${s + 1}: ${what}`;
  const hw = FIELD.halfWidth;

  if (level.stages.length < 1 || level.stages.length > 3) errors.push(`level ${level.id}: needs 1 to 3 stages`);
  const gateCount = level.stages.reduce((n, s) => n + s.gates.length, 0);
  if (gateCount > 31) errors.push(`level ${level.id}: ${gateCount} gates (max 31)`);

  level.stages.forEach((s, si) => {
    if (s.length < 20 || s.length > 60) errors.push(where(si, `length ${s.length} out of range`));
    if (!(s.fortress.hp > 0)) errors.push(where(si, 'fortress needs HP'));
    if (s.fortress.width < 3 || s.fortress.width > 7.2) errors.push(where(si, 'fortress width out of range'));
    if (s.enemies.interval !== 0 && s.enemies.interval < 0.4) errors.push(where(si, 'enemy interval too short'));
    if (s.rival) {
      const r = s.rival;
      if (!(r.skill >= 0 && r.skill <= 1)) errors.push(where(si, 'rival skill must be 0..1'));
      if (!(r.fireRate > 0 && r.fireRate <= 20)) errors.push(where(si, 'rival fire rate out of range'));
      if (r.meterMax < 5 || r.warlordHp < 1) errors.push(where(si, 'rival warlord settings out of range'));
      if (s.fortress.width < 4) errors.push(where(si, 'rival stages need a fortress at least 4 wide'));
    }

    s.gates.forEach((g, gi) => {
      const reach = Math.abs(g.x) + g.w / 2 + (g.move?.range ?? 0);
      if (reach > hw + EPS) errors.push(where(si, `gate ${gi} sticks out of the road (${reach.toFixed(2)})`));
      if (g.z < 4 || g.z > s.length - 3) errors.push(where(si, `gate ${gi} z=${g.z} too close to launcher or fortress`));
      if (!Number.isInteger(g.v) || g.v < 1) errors.push(where(si, `gate ${gi} value must be a positive integer`));
      if (g.op === 'mul' && g.v < 2) errors.push(where(si, `gate ${gi} ×${g.v} does nothing`));
      if (g.w < 1.2) errors.push(where(si, `gate ${gi} too narrow`));
      if (g.op === 'elem' && !g.elem) errors.push(where(si, `seal gate ${gi} needs an element`));
    });

    for (const sh of s.shrines ?? []) {
      if (Math.abs(sh.x) > hw - 0.4) errors.push(where(si, 'shrine off the road'));
      if (sh.z < 5 || sh.z > s.length - 5) errors.push(where(si, `shrine at z=${sh.z} too close to launcher or fortress`));
    }

    // Static gates in the same row must not overlap.
    const fixed = s.gates.filter((g) => !g.move);
    for (let a = 0; a < fixed.length; a++) {
      for (let b = a + 1; b < fixed.length; b++) {
        const A = fixed[a];
        const B = fixed[b];
        if (Math.abs(A.z - B.z) > 0.6) continue;
        const overlap = A.w / 2 + B.w / 2 - Math.abs(A.x - B.x);
        if (overlap > 0.05) errors.push(where(si, `gates at z=${A.z} overlap by ${overlap.toFixed(2)}`));
      }
    }

    // Walls in one row must leave a gap units can pass through.
    const rows = new Map<number, number>();
    for (const o of s.obstacles) {
      if (o.type === 'wall') {
        const key = Math.round(o.z);
        rows.set(key, (rows.get(key) ?? 0) + o.w);
        if (Math.abs(o.x) - o.w / 2 > hw) errors.push(where(si, 'wall off the road'));
      } else if (o.type === 'spinner') {
        if (Math.abs(o.x) > hw) errors.push(where(si, 'spinner off the road'));
      } else if (Math.abs(o.x) + o.move.range > hw + EPS) {
        errors.push(where(si, 'saw slides off the road'));
      }
      if (o.z < 3 || o.z > s.length - 2) errors.push(where(si, `obstacle at z=${o.z} too close to launcher or fortress`));
    }
    for (const [z, w] of rows) if (w > hw * 2 - 1.2) errors.push(where(si, `walls at z≈${z} block the road`));
  });
  return errors;
}
