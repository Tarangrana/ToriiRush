// Rival Duels: one arena, your launcher at one end, a rival clan's launcher on the wall at the
// other. Gates work both ways, so both sides race to multiply through them. Rank N is always the
// same duel; each rank's rival fires faster, aims better and sends tougher troops.
import { Rng, seedFrom } from '../core/rng';
import { THEMES, type EnemyMix, type GateDef, type LevelDef, type ObstacleDef } from '../sim/types';
import { laneStats } from './analysis';
import { enemies, gatehouse, rival, spinner, stage } from './builders';
import { SHRINE_KINDS, moverRow, pairRow, sealPairRow, tripleRow, wideRow, type Row } from './generator';

export const CLANS = [
  'Red Mask',
  'Iron Horn',
  'Ember Fang',
  'Ash Crow',
  'Bone Drum',
  'Thunder Club',
  'Smoke Lantern',
  'Black Gourd',
  'Crooked Pine',
  'Copper Bell',
  'Howling Mist',
  'Nine Tails',
];

/** Rival strength at a duel rank (1 = first duel). */
export function duelRival(rank: number) {
  const r = Math.max(1, rank);
  const mix: EnemyMix = {
    oni: 6,
    runner: r >= 2 ? Math.min(2, 0.5 + r * 0.08) : 0,
    shield: r >= 4 ? Math.min(2, 0.4 + r * 0.06) : 0,
    bomber: r >= 6 ? Math.min(1.5, 0.3 + r * 0.05) : 0,
    archer: r >= 8 ? Math.min(1, 0.2 + r * 0.03) : 0,
  };
  const T = DUEL_TUNING;
  return rival(
      Math.round(Math.min(T.rateMax, T.rateBase + r * T.ratePerRank) * 10) / 10,
      Math.round(Math.min(0.92, 0.4 + r * 0.022) * 100) / 100,
      Math.max(14, 30 - r),
      14 + r * 2,
      mix,
      T.speedMult,
  );
}

/** Mirror a row of gates across the middle of the arena so both sides meet the same gates first. */
function mirrored(row: Row, length: number): Row {
  return {
    gates: row.gates.map((g) => ({ ...g, z: Math.round((length - g.z) * 10) / 10 })),
    obstacles: row.obstacles.map((o) => ({ ...o, z: Math.round((length - o.z) * 10) / 10 })),
  };
}

export function generateDuel(rank: number): LevelDef {
  const r = Math.max(1, Math.floor(rank));
  const rng = new Rng(seedFrom(`torii-rush-duel-${r}`));
  const d = Math.min(1, (r - 1) / 25);
  const length = 34;

  // Outer rows mirror each other; the middle row is shared. Layouts that can't build a real crowd
  // make slow, flat duels, so re-roll those (it's seeded, so rank N is still always the same duel).
  let gates: GateDef[] = [];
  let obstacles: ObstacleDef[] = [];
  let lane = 0;
  for (let attempt = 0; attempt < 12; attempt++) {
    const outer = rng.weighted([pairRow, tripleRow, wideRow], [4, 2 + d * 2, 1.5])(rng, 9, d);
    const middle = rng.weighted([moverRow, pairRow, tripleRow, sealPairRow], [3, 2, 1 + d, 2])(rng, length / 2, d);
    const far = mirrored(outer, length);
    gates = [...outer.gates, ...middle.gates, ...far.gates];
    obstacles = [...outer.obstacles, ...middle.obstacles, ...far.obstacles];
    lane = laneStats(stage({ length, fortress: gatehouse(1, 7), gates, obstacles, enemies: enemies({ interval: 0 }) })).best;
    // A multiplier corridor straight down the middle is shared: both clans' troops meet in it and
    // cancel out, which makes a long grind. Re-roll those too.
    const centre = gates.filter((g) => Math.abs(g.x) < 0.5 && g.op === 'mul').reduce((m, g) => m * g.v, 1);
    // Early ranks also avoid huge lanes: the rival rides them too, and a fresh player can't hold that.
    if (centre < 9 && lane >= DUEL_TUNING.minLane && lane <= DUEL_TUNING.maxLaneBase + r * DUEL_TUNING.maxLanePerRank) break;
  }
  if (rng.chance(0.25 + d * 0.5)) {
    const x = Math.round(rng.range(-1.5, 1.5) * 10) / 10;
    const spin = Math.round(rng.range(2, 2.8) * 10) / 10;
    obstacles.push(spinner(x, 13, 1.4, spin), spinner(-x, length - 13, 1.4, -spin));
  }
  // Stronger lanes melt walls faster, so they get more HP.
  const T = DUEL_TUNING;
  const laneScale = Math.min(T.laneScaleMax, Math.max(T.laneScaleMin, T.laneScaleBase + lane * T.laneScalePer));
  const hp = Math.round(((T.baseHp + r * T.hpPerRank) * laneScale) / 10) * 10;

  return {
    id: 1000 + r,
    name: `${CLANS[(r - 1) % CLANS.length]} clan`,
    theme: THEMES[(r + 1) % THEMES.length],
    mode: 'duel',
    hearts: 10,
    stages: [
      stage({
        length,
        fortress: gatehouse(hp, 7),
        gates,
        obstacles,
        // Two shrines, mirrored: each side meets "its" shrine first.
        shrines: [
          { x: 3.4, z: 12.5, kind: rng.pick(SHRINE_KINDS) },
          { x: -3.4, z: length - 12.5, kind: rng.pick(SHRINE_KINDS) },
        ],
        // The rival opens fire the moment you do: a duel is a race for the gates.
        enemies: enemies({ interval: 0, startDelay: 0 }),
        rival: duelRival(r),
      }),
    ],
  };
}

/** Fortress HP for duels, tuned with the playtest bot. */
export const DUEL_TUNING = {
  baseHp: 1600,
  hpPerRank: 100,
  /** Re-roll layouts whose best lane multiplies the crowd less than this. */
  minLane: 4,
  maxLaneBase: 4,
  maxLanePerRank: 1.2,
  laneScaleBase: 0.55,
  laneScalePer: 0.06,
  laneScaleMin: 0.7,
  laneScaleMax: 1.4,
  rateBase: 3.4,
  ratePerRank: 0.32,
  rateMax: 15,
  speedMult: 1.8,
};
