import type { LevelDef } from '../sim/types';

/**
 * Target length of a level in seconds for a skilled player with the upgrades a typical player
 * owns by then. The balance bot tunes fortress HP toward this; the par time for the third star
 * adds some slack for human reaction time.
 */
export function targetTime(level: LevelDef): number {
  if (level.mode === 'duel') return 55;
  if (level.mode === 'daily') return 50;
  const n = level.id;
  const t = n <= 20 ? 14 + n * 2.4 : Math.min(70, 52 + (n - 20) * 0.25);
  return level.boss ? t * 1.15 : t;
}

/** Finish under this many seconds for the time star. */
export function parTime(level: LevelDef): number {
  return Math.round(targetTime(level) * 1.2);
}

export interface StarResult {
  won: boolean;
  flawless: boolean;
  fast: boolean;
  count: number;
}

export function starsFor(level: LevelDef, won: boolean, heartsLost: number, seconds: number): StarResult {
  const flawless = won && heartsLost === 0;
  const fast = won && seconds <= parTime(level);
  return { won, flawless, fast, count: (won ? 1 : 0) + (flawless ? 1 : 0) + (fast ? 1 : 0) };
}
