import { Kind, type Loadout } from './types';

/** Fixed simulation step. The game loop steps the world in these increments. */
export const DT = 1 / 60;

export const FIELD = {
  halfWidth: 4.5,
  /** How close to the edge the launcher may go. */
  launcherMargin: 0.55,
  /** Launcher slide speed in units per second. */
  launcherSpeed: 20,
  /** Fortress depth along z. */
  fortressDepth: 3,
  /** Gap behind a fortress before the next stage's launcher spot. */
  stageGap: 2,
  /** Enemies that cross launcher.z + this cost hearts. */
  lineOffset: 0.6,
  /** Where fired units appear, ahead of the launcher. */
  muzzleOffset: 1.1,
};

export interface UnitStats {
  team: 0 | 1;
  hp: number;
  speed: number;
  radius: number;
  /** Hearts lost when this unit breaches the line (enemies). */
  breach: number;
}

export const STATS: Record<Kind, UnitStats> = {
  [Kind.Ninja]: { team: 0, hp: 1, speed: 6.5, radius: 0.22, breach: 0 },
  [Kind.Grandmaster]: { team: 0, hp: 30, speed: 3.8, radius: 0.65, breach: 0 },
  [Kind.Oni]: { team: 1, hp: 1, speed: 2.8, radius: 0.24, breach: 1 },
  [Kind.Brute]: { team: 1, hp: 12, speed: 2.0, radius: 0.55, breach: 2 },
  [Kind.Runner]: { team: 1, hp: 1, speed: 4.6, radius: 0.22, breach: 1 },
  [Kind.Shield]: { team: 1, hp: 4, speed: 2.1, radius: 0.32, breach: 1 },
  [Kind.Archer]: { team: 1, hp: 2, speed: 2.4, radius: 0.26, breach: 1 },
  [Kind.Bomber]: { team: 1, hp: 1, speed: 2.5, radius: 0.28, breach: 2 },
};

export const RULES = {
  hearts: 3,
  /** Player units steer at enemies this close. */
  aggroRadius: 2.4,
  /** Enemies steer at player units this close. */
  enemyAggroRadius: 2.0,
  /** Within this distance of the fortress, player units aim for its face. */
  fortressSteer: 6,
  /** Enemies drift toward the launcher once this close to the line. */
  enemyHoming: 9,
  /** How quickly units turn toward their desired velocity (per second). */
  steer: 9,
  /** Same-team push-apart strength (0..1 of overlap per step). */
  separation: 0.35,
  /** The Grandmaster counts as this many ninjas at gates. */
  grandmasterGateWeight: 5,
  /** Ninjas a +N gate hands to each ninja passing through (and to the Grandmaster). */
  addBurst: 4,
  addBurstBig: 20,
  /** Grandmaster damage multiplier against fortresses. */
  grandmasterFortressMult: 2,
  /** Damage blades and saws do to big units, per hit. */
  obstacleDamage: 3,
  /** Seconds a big unit is immune after an obstacle hit. */
  obstacleCooldown: 0.5,
  /** Max live enemies; spawns beyond this are skipped. */
  enemyCap: 320,
  /** A fortress's last stand (double trickle, faster obstacles) lasts this long. */
  lastStandTime: 12,
  /** Anti-stalemate: once the fortress has gone this long without a hit... */
  stallGrace: 15,
  /** ...enemy spawns (trickle and rival) slow by this share per further second. */
  stallEase: 0.08,
  /** Seconds the launcher takes to roll to the next stage. */
  advanceTime: 1.6,
  /** Default cap on live player units. The game lowers it on slow devices. */
  playerCap: 600,

  /** Tengu archers: how far they shoot, how often, how fast arrows fly. */
  archerRange: 9,
  archerReload: 1.4,
  arrowSpeed: 15,
  /** Archers stop this far (min..max) after spawning, then hold and shoot. */
  archerStand: [3.5, 6] as const,
  /** Tanuki bombs: blast radius, and damage to the Grandmaster. */
  blastRadius: 1.5,
  blastBigDamage: 8,

  /** Elements: fire splash radius (bigger with wind), ice freeze radius and time,
   *  wind speed bonus, thunder chain length and reach. */
  fireRadius: 0.9,
  firestormRadius: 1.5,
  iceRadius: 1.0,
  freezeTime: 1.5,
  windSpeed: 1.25,
  chainTargets: 3,
  chainReach: 2.5,

  /** Shrines: capture radius and meter speed per unit per second; boosts they give. */
  shrineRadius: 1.3,
  shrineRate: 0.05,
  drumTime: 8,
  drumMult: 1.6,
  mirrorShots: 30,

  /** Bosses: seconds between attacks (phase 1 / phase 2), warning times, sizes. */
  bossInterval: 4.8,
  bossInterval2: 4.2,
  slamWarn: 1.2,
  slamHalfWidth: 1.3,
  /** How hard ninjas veer sideways out of a lane that's about to be slammed (0 = not at all). */
  slamScatter: 0.18,
  sweepWarn: 1.0,
  sweepTime: 2.0,
  sweepHalfWidth: 1.1,
  wallWarn: 0.6,
  wallTime: 5,
  shuffleWarn: 1.0,
  stunTime: 1.6,
  /** Damage boss attacks do to the Grandmaster instead of killing it outright. */
  bossBigDamage: 12,

  /** Ink brush: meter size, refill per second, cost per unit of stroke length, stroke
   *  lifetime, how close a ninja must be to catch a stroke, most strokes at once. */
  inkMax: 100,
  inkRegen: 10,
  inkCost: 6,
  strokeLife: 6,
  strokeRadius: 0.7,
  maxStrokes: 3,

  /** Rival launcher slide speed, as a share of the player's. */
  rivalSlide: 0.6,
  /** Brutes going through a two-way ×N gate count as this many oni. */
  bruteGateWeight: 3,
};

export const BASE_LOADOUT: Loadout = {
  fireRate: 6,
  twinChance: 0,
  grandmasterHp: STATS[Kind.Grandmaster].hp,
  meterMax: 40,
};

/**
 * Enemy pressure (v1.1): how much harder than the level's own numbers a battle plays. 1 is the
 * v1.0 game. Pressure shortens the enemy trickle and the brute timer and grows waves and rushes.
 * It ramps through the hand-made levels so the first ones stay gentle; generated levels (21+)
 * already ramp their own enemy rates by tier, so they get a flat bump. The rival's fire rate is
 * left alone: its troops ride the gates and multiply, so a faster rival snowballs.
 * Mutable so the balance tools can try other values.
 */
export const DIFFICULTY = {
  /** Campaign levels up to this one play at 1. */
  rampFrom: 3,
  perLevel: 0.03,
  max: 1.35,
  /** Generated campaign levels (21 and up). */
  generatedFrom: 21,
  generated: 1.2,
  /** Rival Duel: per rank. */
  duelBase: 1.05,
  duelPerRank: 0.02,
  daily: 1.2,
  pilgrimage: 1.15,
};

export function pressureFor(level: { id: number; mode?: string; pressure?: number }): number {
  const D = DIFFICULTY;
  if (level.pressure !== undefined) return level.pressure;
  switch (level.mode) {
    case 'duel':
      return Math.min(D.max, D.duelBase + D.duelPerRank * Math.max(0, level.id - 1001));
    case 'daily':
      return D.daily;
    case 'pilgrimage':
      return D.pilgrimage;
    default:
      if (level.id >= D.generatedFrom) return D.generated;
      return Math.min(D.max, 1 + D.perLevel * Math.max(0, level.id - D.rampFrom));
  }
}
