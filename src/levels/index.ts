import type { LevelDef } from '../sim/types';
import { generateLevel } from './generator';
import { HANDMADE } from './handmade';

export { HANDMADE } from './handmade';
export { generateDaily, generateLevel } from './generator';
export { generateDuel } from './duel';

/** Level 1..20 are handmade; every level after that is generated from its number. */
export function getLevel(n: number): LevelDef {
  const id = Math.max(1, Math.floor(n));
  return id <= HANDMADE.length ? HANDMADE[id - 1] : generateLevel(id);
}
