import { STARTER, sanitizeArmory } from './armory';
import { NO_UPGRADES, type Upgrades } from './economy';
import type { Run } from './pilgrimage';

export type QualitySetting = 'auto' | 'high' | 'low';

export interface SaveData {
  version: 1;
  /** Next level to play. */
  level: number;
  /** Next Rival Duel rank to play. */
  duelRank: number;
  /** Enemy types the player has been introduced to. */
  seenFoes: string[];
  /** Best stars per level: keys "L12" (campaign) and "D3" (duel rank). */
  stars: Record<string, number>;
  /** The Pilgrimage in progress, if any. */
  run: Run | null;
  /** Daily challenge results by local date. */
  daily: Record<string, { best: number; stars: number }>;
  coins: number;
  upgrades: Upgrades;
  /** Armory: equipped hero, launcher and sash (the sash id is stored as `band` since 1.0). */
  hero: string;
  launcher: string;
  band: string;
  ownedHeroes: string[];
  ownedLaunchers: string[];
  ownedBands: string[];
  settings: { sfx: boolean; music: boolean; haptics: boolean; quality: QualitySetting };
  stats: { wins: number; losses: number; launched: number; oni: number; duelWins: number; runs: number; runsWon: number };
}

const KEY = 'torii-rush-save-v1';

export function defaultSave(): SaveData {
  return {
    version: 1,
    level: 1,
    duelRank: 1,
    seenFoes: [],
    stars: {},
    run: null,
    daily: {},
    coins: 0,
    upgrades: { ...NO_UPGRADES },
    hero: STARTER.hero,
    launcher: STARTER.launcher,
    band: STARTER.sash,
    ownedHeroes: [STARTER.hero],
    ownedLaunchers: [STARTER.launcher],
    ownedBands: [STARTER.sash],
    settings: { sfx: true, music: true, haptics: true, quality: 'auto' },
    stats: { wins: 0, losses: 0, launched: 0, oni: 0, duelWins: 0, runs: 0, runsWon: 0 },
  };
}

/** Load saved progress, filling in anything missing. Never throws. */
export function loadSave(): SaveData {
  const base = defaultSave();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const d = JSON.parse(raw) as Partial<SaveData>;
    const save: SaveData = {
      ...base,
      ...d,
      version: 1,
      level: Math.max(1, Math.floor(Number(d.level) || 1)),
      duelRank: Math.max(1, Math.floor(Number(d.duelRank) || 1)),
      seenFoes: Array.isArray(d.seenFoes) ? d.seenFoes.filter((x): x is string => typeof x === 'string') : [],
      stars: d.stars && typeof d.stars === 'object' ? { ...d.stars } : {},
      daily: d.daily && typeof d.daily === 'object' ? { ...d.daily } : {},
      run: d.run && typeof d.run === 'object' && d.run.version === 1 && d.run.status === 'active' ? d.run : null,
      coins: Math.max(0, Math.floor(Number(d.coins) || 0)),
      upgrades: { ...base.upgrades, ...d.upgrades },
      settings: { ...base.settings, ...d.settings },
      stats: { ...base.stats, ...d.stats },
      ownedHeroes: Array.isArray(d.ownedHeroes) ? d.ownedHeroes : base.ownedHeroes,
      ownedLaunchers: Array.isArray(d.ownedLaunchers) ? d.ownedLaunchers : base.ownedLaunchers,
      ownedBands: Array.isArray(d.ownedBands) ? d.ownedBands : base.ownedBands,
    };
    sanitizeArmory(save);
    return save;
  } catch {
    return base;
  }
}

export function writeSave(d: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // Storage can be unavailable (private mode, sandboxed frames). Progress then lasts for this visit.
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
