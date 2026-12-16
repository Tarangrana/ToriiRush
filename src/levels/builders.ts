// Short helpers so level data stays readable.
import type { BossKind, ElementName, EnemyDef, EnemyMix, FortressDef, GateDef, MoveDef, ObstacleDef, RivalDef, StageDef, WaveDef } from '../sim/types';

export const mul = (x: number, z: number, v: number, w = 2.6, move?: MoveDef): GateDef => ({ x, z, w, op: 'mul', v, move });
export const add = (x: number, z: number, v: number, w = 2.6, move?: MoveDef): GateDef => ({ x, z, w, op: 'add', v, move });
export const curse = (x: number, z: number, v: number, w = 2.6, move?: MoveDef): GateDef => ({ x, z, w, op: 'sub', v, move });

/** Elemental seal gate: every ninja through it takes the element. */
export const seal = (x: number, z: number, elem: ElementName, w = 2.6, move?: MoveDef): GateDef => ({ x, z, w, op: 'elem', v: 1, elem, move });

export const slide = (range: number, speed: number, phase = 0): MoveDef => ({ range, speed, phase });

export const spinner = (x: number, z: number, len = 1.6, speed = 2.2): ObstacleDef => ({ type: 'spinner', x, z, len, speed });
export const saw = (x: number, z: number, range: number, speed: number, radius = 0.6, phase = 0): ObstacleDef => ({
  type: 'saw',
  x,
  z,
  radius,
  move: { range, speed, phase },
});
export const wall = (x: number, z: number, w: number, d = 1): ObstacleDef => ({ type: 'wall', x, z, w, d });

export const wave = (t: number, count: number, kind: WaveDef['kind'] = 'oni'): WaveDef => ({ t, count, kind });

export const gatehouse = (hp: number, width = 4): FortressDef => ({ hp, width, kind: 'gatehouse' });
export const castle = (hp: number, width = 5.2): FortressDef => ({ hp, width, kind: 'castle' });
/** A boss stage: the boss stands where the fortress would. */
export const boss = (hp: number, kind: BossKind, width = 5): FortressDef => ({ hp, width, kind: 'castle', boss: kind });

export function enemies(e: Partial<EnemyDef> & Pick<EnemyDef, 'interval'>): EnemyDef {
  return { batch: 1, startDelay: 2.5, waves: [], ...e };
}

export function stage(s: Omit<StageDef, 'obstacles'> & { obstacles?: ObstacleDef[] }): StageDef {
  return { obstacles: [], ...s };
}

/** A rival clan launcher: shots per second, skill 0..1, shots per warlord, warlord HP, what it fires. */
export const rival = (fireRate: number, skill: number, meterMax: number, warlordHp: number, mix?: EnemyMix, speedMult = 1.8): RivalDef => ({
  fireRate,
  skill,
  meterMax,
  warlordHp,
  mix,
  speedMult,
});
