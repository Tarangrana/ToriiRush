// Endless levels (21 and up), built from a seed so level N is always the same level.
import { Rng, seedFrom } from '../core/rng';
import { BASE_LOADOUT } from '../sim/config';
import { THEMES, type BossKind, type ElementName, type EnemyMix, type GateDef, type LevelDef, type ObstacleDef, type ShrineDef, type ShrineKind, type StageDef, type Theme } from '../sim/types';
import { laneStats } from './analysis';
import { add, boss, curse, enemies, gatehouse, mul, rival, saw, seal, slide, spinner, wall, wave } from './builders';

/** Calibrated with the playtest bot: share of the ideal lane throughput a decent player achieves. */
export const GEN_TUNING = {
  firstLevel: 21,
  // Damage-per-second model fitted to bot playtests: dps ≈ rate × (lane × dpsPerLane + dpsBase), capped.
  dpsPerLane: 0.5,
  dpsBase: 6,
  dpsCap: 350,
  /** Shot rate (with twin shots) a player is expected to have by the late game. */
  maxRate: 16,
  /** Everything above was fitted before seals, shrines and blessings; the bot now deals about this much more. */
  dpsScale: 0.92,
  /** Each seal gate on the road (up to two) adds this share of damage: burning, chaining, shattering. */
  sealBonus: 0.15,
  /** A shrine to capture adds this share. */
  shrineBonus: 0.1,
  /** Rival stages: their troops ride the gates too, which slows you about as much as it feeds them. */
  rivalHpScale: 1.0,
};

export interface Row {
  gates: GateDef[];
  obstacles: ObstacleDef[];
}

const WORDS_A = ['Ash', 'Cedar', 'Plum', 'Moon', 'Fox', 'Crane', 'Mist', 'Ember', 'Jade', 'Thunder', 'Willow', 'Iron', 'Lotus', 'Tiger', 'Silent', 'Hidden', 'Falling', 'Golden', 'Storm', 'Paper'];
const WORDS_B = ['Pass', 'Gate', 'Shrine', 'Bridge', 'Garden', 'Valley', 'Stair', 'Hollow', 'Ridge', 'Road', 'Temple', 'Falls', 'Grove', 'Steps', 'Crossing'];
const BOSS_B = ['Keep', 'Castle', 'Citadel', 'Stronghold'];

const r1 = (v: number) => Math.round(v * 10) / 10;

export function pairRow(rng: Rng, z: number, d: number): Row {
  const w = rng.pick([3.2, 3.4]);
  const x = 4.5 - w / 2 - 0.05;
  const bigAdd = 10 + Math.round(rng.range(0, 10 + d * 6) / 5) * 5;
  const options: GateDef[][] = [
    [mul(-x, z, 2, w), mul(x, z, 2, w)],
    [mul(-x, z, 2, w), mul(x, z, 3, w)],
    [mul(-x, z, 2, w), add(x, z, bigAdd, w)],
    [mul(-x, z, 3, w), curse(x, z, 8 + Math.round(d * 4), w)],
    [add(-x, z, bigAdd, w), curse(x, z, 10 + Math.round(d * 5), w)],
    [mul(-x, z, 4, w), curse(x, z, 12 + Math.round(d * 6), w)],
  ];
  const weights = [3, 3, 2, 2 + d, 1 + d, d];
  const gates = rng.weighted(options, weights).map((g) => ({ ...g }));
  if (rng.chance(0.5)) for (const g of gates) g.x = -g.x;
  return { gates, obstacles: [] };
}

export function tripleRow(rng: Rng, z: number, d: number): Row {
  const w = 2.6;
  const x = 3.05;
  const options: GateDef[][] = [
    [mul(-x, z, 2, w), curse(0, z, 10 + Math.round(d * 5), 2.8), mul(x, z, 2, w)],
    [add(-x, z, 15, w), mul(0, z, 3, 2.8), add(x, z, 15, w)],
    [curse(-x, z, 12 + Math.round(d * 6), w), mul(0, z, 4, 2.8), curse(x, z, 12 + Math.round(d * 6), w)],
    [mul(-x, z, 2, w), mul(0, z, 2, 2.8), mul(x, z, 3, w)],
  ];
  return { gates: rng.weighted(options, [3, 2, 1 + d, 2]), obstacles: [] };
}

export function moverRow(rng: Rng, z: number, d: number): Row {
  const v = rng.weighted([3, 4, 5], [4, 2 + d, d]);
  const w = v >= 5 ? 2.2 : rng.pick([2.4, 2.6, 2.8]);
  const range = r1(4.5 - w / 2 - rng.range(0, 0.4));
  const speed = r1(rng.range(1.0, 1.3 + d * 0.5));
  return { gates: [mul(0, z, v, w, slide(range, speed, r1(rng.range(0, 6.28))))], obstacles: [] };
}

export function wideRow(rng: Rng, z: number, d: number): Row {
  const w = r1(rng.range(4.6, 6));
  const g = rng.chance(0.6) ? mul(0, z, 2, w) : add(0, z, 20 + Math.round(d * 12) * 5, w);
  return { gates: [g], obstacles: [] };
}

export function funnelRow(rng: Rng, z: number, d: number): Row {
  const gap = r1(rng.range(2.4, 3.2));
  const ww = r1(4.5 - gap / 2);
  const wx = r1(gap / 2 + ww / 2);
  const v = rng.weighted([3, 4], [3, 1 + d]);
  return {
    gates: [mul(0, z, v, gap)],
    obstacles: [wall(-wx, z, ww, 1), wall(wx, z, ww, 1)],
  };
}

const ELEMENTS: ElementName[] = ['fire', 'ice', 'wind', 'thunder'];

/** "More ninjas or better ninjas": an element seal beside a multiplier. */
export function sealPairRow(rng: Rng, z: number, d: number): Row {
  const w = 3.3;
  const x = 4.5 - w / 2 - 0.05;
  const el = rng.pick(ELEMENTS);
  const other = rng.chance(0.6) ? mul(0, z, rng.weighted([2, 3], [3, 1 + d]), w) : add(0, z, 15 + Math.round(d * 6) * 5, w);
  const side = rng.chance(0.5) ? 1 : -1;
  return { gates: [seal(side * x, z, el, w), { ...other, x: -side * x }], obstacles: [] };
}

/** A wide seal everyone can take: pick which element to stack on top. */
export function sealWideRow(rng: Rng, z: number): Row {
  return { gates: [seal(0, z, rng.pick(ELEMENTS), r1(rng.range(4.4, 5.6)))], obstacles: [] };
}

export function hazard(rng: Rng, z: number, d: number): ObstacleDef[] {
  const kind = rng.weighted(['spinner', 'twin', 'saw'], [3, 1 + d, 2]);
  const spin = r1(rng.range(2, 2.4 + d * 0.6)) * (rng.chance(0.5) ? 1 : -1);
  if (kind === 'spinner') return [spinner(r1(rng.range(-1.5, 1.5)), z, r1(rng.range(1.3, 1.8)), spin)];
  if (kind === 'twin') return [spinner(-2.3, z, 1.3, spin), spinner(2.3, z, 1.3, -spin)];
  return [saw(0, z, 3.3, r1(rng.range(1.3, 1.6 + d * 0.5)), 0.6, r1(rng.range(0, 6.28)))];
}

function buildStage(rng: Rng, tier: number, stageIndex: number, bossStage: boolean, seconds: number, bossKind: BossKind = 'giant'): StageDef {
  const d = Math.min(1, tier / 40); // 0..1 difficulty
  const length = Math.round(rng.range(31, 37)) + (bossStage ? 4 : 0);
  const gates: GateDef[] = [];
  const obstacles: ObstacleDef[] = [];

  let z = r1(rng.range(7.5, 9));
  const lastRow = length - 6;
  let prevHazard = false;
  while (z <= lastRow) {
    const row = rng.weighted(
      [pairRow, tripleRow, moverRow, wideRow, funnelRow, sealPairRow, (r: Rng, zz: number) => sealWideRow(r, zz)],
      [4, 2 + d * 2, 3, 1.5, 1 + d, 2 + d, 1],
    )(rng, z, d);
    gates.push(...row.gates);
    obstacles.push(...row.obstacles);
    const gapZ = r1(rng.range(7.5, 9.5));
    const mid = r1(z + gapZ / 2);
    if (!prevHazard && mid < lastRow && rng.chance(Math.min(0.65, 0.25 + tier * 0.015))) {
      obstacles.push(...hazard(rng, mid, d));
      prevHazard = true;
    } else {
      prevHazard = false;
    }
    z = r1(z + gapZ);
  }

  // Sometimes a shrine off to one side: worth a detour from the best gates.
  const shrines: ShrineDef[] = [];
  if (tier >= 2 && rng.chance(Math.min(0.5, 0.25 + tier * 0.01))) {
    const sh = placeShrine(rng, length, gates, obstacles);
    if (sh) shrines.push(sh);
  }

  // Enemy pressure: oni per second, rising with the tier.
  // Past tier 48 it keeps creeping up so the endless mode never fully plateaus.
  const pressure = Math.min(16, 4 + tier * 0.25) + Math.max(0, tier - 48) * 0.05;
  const interval = r1(rng.range(0.8, 1.2));
  const stageDef: StageDef = {
    length,
    fortress: gatehouse(100),
    gates,
    obstacles,
    shrines,
    enemies: enemies({
      interval,
      batch: Math.max(2, Math.round(pressure * interval)),
      startDelay: stageIndex === 0 ? 2.5 : 1.5,
      bruteEvery: r1(Math.max(5, 9 - tier * 0.05)),
      bruteHp: Math.min(70, Math.round(26 + tier * 0.6)),
      waves: [],
    }),
  };
  const waves = rng.int(1, 2);
  for (let i = 0; i < waves; i++) {
    stageDef.enemies.waves.push(wave(Math.round(rng.range(8, 22)), Math.min(45, Math.round(18 + tier * 0.6))));
  }
  const mix = enemyMix(tier);
  stageDef.enemies.mix = mix;
  if (tier >= 4 && rng.chance(0.35)) {
    stageDef.enemies.waves.push(wave(Math.round(rng.range(6, 16)), Math.min(6, 1 + Math.floor(tier / 10)), 'archer'));
  }

  // Some stages bring a rival clan launcher: fewer free spawns, but its oni ride the gates too.
  const hasRival = rng.chance(Math.min(0.45, 0.25 + tier * 0.004));
  if (hasRival) {
    stageDef.rival = rival(
      r1(Math.min(9, 4 + tier * 0.08)),
      r1(Math.min(0.9, 0.55 + tier * 0.008) * 100) / 100,
      Math.max(18, Math.round(30 - tier * 0.2)),
      Math.min(80, Math.round(20 + tier)),
      mix,
    );
    stageDef.enemies.interval = r1(stageDef.enemies.interval * 1.8);
    stageDef.enemies.batch = Math.max(1, Math.round(stageDef.enemies.batch * 0.6));
    stageDef.enemies.waves = stageDef.enemies.waves.slice(0, 1);
    delete stageDef.enemies.bruteEvery;
  }

  // Fortress HP: expected damage per second × the fight time this stage should take.
  const lanes = laneStats(stageDef);
  const rate = Math.min(GEN_TUNING.maxRate, BASE_LOADOUT.fireRate + 4 + tier * 0.15);
  const seals = Math.min(2, gates.filter((g) => g.op === 'elem').length);
  const extras = GEN_TUNING.dpsScale * (1 + seals * GEN_TUNING.sealBonus + (shrines.length > 0 ? GEN_TUNING.shrineBonus : 0));
  // Huge multiplier lanes stop paying off past the cap: the crowd thins out on the way.
  const dps = Math.min(GEN_TUNING.dpsCap, rate * (lanes.best * GEN_TUNING.dpsPerLane + GEN_TUNING.dpsBase) * extras);
  const travel = length / 6.5 + 0.3;
  const fight = Math.max(6, seconds - travel);
  const lateGame = 1 + Math.max(0, tier - 40) * 0.01;
  const hp = Math.max(250, dps * fight * lateGame);
  const rounded = Math.round((hp * (hasRival ? GEN_TUNING.rivalHpScale : 1)) / 10) * 10;
  const width = hasRival ? 5.4 : undefined;
  // The giant's slams thin the crowd in its second phase, so it needs a little less HP to last as long.
  const bossHp = Math.round((rounded * (bossKind === 'giant' ? 0.85 : 1)) / 10) * 10;
  stageDef.fortress = bossStage ? boss(bossHp, bossKind) : gatehouse(rounded, width);
  if (bossStage) stageDef.enemies.rush = Math.min(40, 16 + Math.round(tier * 0.4));
  return stageDef;
}

export function generateLevel(n: number): LevelDef {
  const rng = new Rng(seedFrom(`torii-rush-level-${n}`));
  const tier = Math.max(1, n - GEN_TUNING.firstLevel + 1);
  const isBoss = n % 5 === 0;
  const stageCount = isBoss ? (n % 10 === 0 ? 3 : 2) : rng.weighted([1, 2, 3], [5, 3.5, 1.5 + tier * 0.05]);
  const levelSeconds = Math.min(70, 52 + tier * 0.25) * (isBoss ? 1.15 : 1);

  const stages: StageDef[] = [];
  for (let i = 0; i < stageCount; i++) {
    const last = i === stageCount - 1;
    // Later stages hold a bit more of the time budget.
    const share = stageCount === 1 ? 1 : (0.8 + i * 0.4) / (stageCount * (0.8 + ((stageCount - 1) * 0.4) / 2));
    stages.push(buildStage(rng, tier, i, isBoss && last, levelSeconds * share, BOSS_ROTATION[Math.floor(n / 5) % 3]));
  }

  const theme: Theme = isBoss ? rng.pick<Theme>(['night', 'dusk']) : THEMES[n % THEMES.length];
  const name = `${rng.pick(WORDS_A)} ${isBoss ? rng.pick(BOSS_B) : rng.pick(WORDS_B)}`;
  return { id: n, name, theme, boss: isBoss, stages };
}

const BOSS_ROTATION: BossKind[] = ['giant', 'dragon', 'lord'];

export const SHRINE_KINDS: ShrineKind[] = ['drum', 'lantern', 'sage', 'mirror'];

/** A shrine at the road's edge, clear of gates and obstacles. */
export function placeShrine(rng: Rng, length: number, gates: GateDef[], obstacles: ObstacleDef[], x?: number): ShrineDef | null {
  const sx = x ?? (rng.chance(0.5) ? 3.4 : -3.4);
  for (let tries = 0; tries < 8; tries++) {
    const z = r1(rng.range(9, length - 8));
    const clear = gates.every((g) => Math.abs(g.z - z) > 1.8) && obstacles.every((o) => Math.abs(o.z - z) > 2);
    if (clear) return { x: sx, z, kind: rng.pick(SHRINE_KINDS) };
  }
  return null;
}

/** Which enemies the trickle sends at a given tier: elites become more common over time. */
export function enemyMix(tier: number): EnemyMix {
  return {
    oni: 5,
    runner: Math.min(2, 0.6 + tier * 0.05),
    shield: Math.min(2, 0.5 + tier * 0.04),
    bomber: Math.min(1.5, 0.2 + tier * 0.04),
    archer: Math.min(1, tier * 0.025),
  };
}

export type TrialKind = 'battle' | 'elite' | 'boss';

/**
 * A one-stage battle for a Pilgrimage node. `key` makes it unique and repeatable; elites always
 * bring a rival clan and tougher troops; bosses end the run.
 */
export function generateTrial(key: string, tier: number, kind: TrialKind, bossKind: BossKind, id: number): LevelDef {
  const rng = new Rng(seedFrom(`torii-rush-trial-${key}`));
  const t = Math.max(1, tier + (kind === 'elite' ? 4 : kind === 'boss' ? 6 : 0));
  const seconds = kind === 'boss' ? 46 : kind === 'elite' ? 36 : 30;
  const st = buildStage(rng, t, 0, kind === 'boss', seconds, bossKind);
  if (kind === 'elite') {
    st.enemies.mix = { oni: 3, runner: 1.5, shield: 1.5, bomber: 1, archer: 0.8 };
    if (!st.rival) {
      st.rival = rival(r1(Math.min(9, 4.5 + t * 0.08)), Math.min(0.9, 0.6 + t * 0.008), 24, 20 + t, st.enemies.mix);
      st.fortress = gatehouse(Math.round((st.fortress.hp * GEN_TUNING.rivalHpScale) / 10) * 10, 5.4);
      st.enemies.interval = r1(st.enemies.interval * 1.8);
      st.enemies.batch = Math.max(1, Math.round(st.enemies.batch * 0.6));
      delete st.enemies.bruteEvery;
    }
  }
  const theme: Theme = kind === 'boss' ? 'night' : rng.pick(THEMES);
  const name = kind === 'boss' ? `${rng.pick(WORDS_A)} ${rng.pick(BOSS_B)}` : `${rng.pick(WORDS_A)} ${rng.pick(WORDS_B)}`;
  return { id, name, theme, boss: kind === 'boss', mode: 'pilgrimage', hearts: 5, stages: [st] };
}

/**
 * The daily challenge for a local calendar date ("2026-12-16"): the same level for everyone,
 * mid-game difficulty, sometimes with a boss at the end.
 */
export function generateDaily(date: string): LevelDef {
  const rng = new Rng(seedFrom(`torii-rush-daily-${date}`));
  const tier = 10 + rng.int(0, 8);
  const stageCount = rng.weighted([1, 2], [2, 3]);
  const withBoss = rng.chance(0.3);
  const stages: StageDef[] = [];
  for (let i = 0; i < stageCount; i++) {
    const last = i === stageCount - 1;
    stages.push(buildStage(rng, tier, i, withBoss && last, 50 / stageCount, BOSS_ROTATION[rng.int(0, 2)]));
  }
  const day = Number(date.replace(/-/g, '')) % 1000;
  return { id: 9000 + day, name: `${rng.pick(WORDS_A)} ${rng.pick(WORDS_B)}`, theme: rng.pick(THEMES), mode: 'daily', boss: withBoss, hearts: 3, stages };
}
