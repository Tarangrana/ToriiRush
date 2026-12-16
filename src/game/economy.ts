import { BASE_LOADOUT } from '../sim/config';
import { ALL_ITEMS } from './catalog';
import { INCOME } from './incomeData';
import type { Loadout } from '../sim/types';

export type UpgradeId = 'rate' | 'twin' | 'might' | 'focus' | 'fortune';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** What one level of the upgrade does. */
  per: string;
  max: number;
  baseCost: number;
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'rate', name: 'Rapid launch', per: '+0.6 ninjas per second', max: 10, baseCost: 160 },
  { id: 'twin', name: 'Twin shot', per: '+6% chance to launch two', max: 10, baseCost: 200 },
  { id: 'might', name: 'Grandmaster might', per: '+8 Grandmaster HP', max: 10, baseCost: 120 },
  { id: 'focus', name: 'Focus', per: 'Grandmaster 3 shots sooner', max: 8, baseCost: 180 },
  { id: 'fortune', name: 'Fortune', per: '+5% coins', max: 10, baseCost: 240 },
];

export type Upgrades = Record<UpgradeId, number>;

export const NO_UPGRADES: Upgrades = { rate: 0, twin: 0, might: 0, focus: 0, fortune: 0 };

export function upgradeCost(def: UpgradeDef, level: number): number {
  return Math.round((def.baseCost * 1.6 ** level) / 5) * 5;
}

export function loadoutFor(u: Upgrades): Loadout {
  return {
    fireRate: BASE_LOADOUT.fireRate + 0.6 * u.rate,
    twinChance: 0.06 * u.twin,
    grandmasterHp: BASE_LOADOUT.grandmasterHp + 8 * u.might,
    meterMax: BASE_LOADOUT.meterMax - 3 * u.focus,
  };
}

export function coinBonus(u: Upgrades): number {
  return 1 + 0.05 * u.fortune;
}

/** Coins for clearing a level, before kills, Fortune and the lucky lantern. */
export function levelReward(level: number): number {
  return 30 + 10 * level;
}

/** Coins for winning a Rival Duel. */
export function duelReward(rank: number): number {
  return 100 + 30 * rank;
}

/**
 * Bounty per kill. Late levels throw thousands of oni at you, so a whole coin each made coins
 * explode (everything bought by level 27): it takes four oni for a coin now.
 */
export const BOUNTY = { oni: 0.25, elite: 0.5, brute: 1.25 } as const;

/** Coins earned during play from kills: oni, brutes, elites (runners, shields, archers, bombers). */
export function killCoins(oni: number, brutes: number, elites = 0): number {
  return Math.floor(oni * BOUNTY.oni + brutes * BOUNTY.brute + elites * BOUNTY.elite);
}

export const LANTERN_SLOTS = [2, 3, 5, 3, 2] as const;

/** Coins for the first daily-challenge win of each day. */
export const DAILY_REWARD = 300;

// ---------------------------------------------------------------------------
// Income model: what a typical player earns, and what they can afford when.

/** Expected lucky-lantern multiplier. Slots are 2·3·5·3·2; a casual tap averages about 2.5. */
export const LANTERN_EXPECTED = 2.5;
/** The "collector" puts this share of every reward into the Armory, the rest into upgrades. */
export const COSMETIC_SHARE = 0.3;
/** Coins for each star earned for the first time. */
export const STAR_COINS = 20;

function incomeRow(level: number): readonly [number, number, number] {
  if (level >= 1 && level <= INCOME.length) return INCOME[level - 1];
  // Past the table: extend the trend of its last ten levels.
  const tail = INCOME.slice(-10);
  const first = tail[0][0];
  const last = tail[tail.length - 1][0];
  const slope = (last - first) / (tail.length - 1);
  const stars = tail.reduce((a, r) => a + r[1], 0) / tail.length;
  return [Math.max(last, last + slope * (level - INCOME.length)), stars, 1];
}

/** Kill coins a typical player earns on a winning attempt at a campaign level (measured by the bot). */
export function expectedKillCoins(level: number): number {
  return incomeRow(level)[0];
}

/** Coins a typical player takes home for clearing campaign level n for the first time. */
export function expectedLevelIncome(level: number, u: Upgrades): number {
  const [kills, stars] = incomeRow(level);
  return ((levelReward(level) + kills) * coinBonus(u) + stars * STAR_COINS) * LANTERN_EXPECTED;
}

export interface PricedItem {
  id: string;
  kind: string;
  unlock: { kind: string; cost?: number };
}

/** Key for an item in `affordAt`: ids repeat across kinds (a Gold sash and a Gold Dragon). */
export const itemKey = (i: { kind: string; id: string }) => `${i.kind}:${i.id}`;

export interface EconomyRun {
  levels: { level: number; earned: number; totalEarned: number; upgrades: Upgrades }[];
  /** Level after which every upgrade is maxed, or null if never within the run. */
  maxedAt: number | null;
  /** For coin items, by `itemKey`: the level after which the collector could buy it. */
  affordAt: Record<string, number>;
}

function cheapestUpgrade(u: Upgrades): UpgradeDef | null {
  let pick: UpgradeDef | null = null;
  for (const def of UPGRADES) {
    if (u[def.id] >= def.max) continue;
    if (!pick || upgradeCost(def, u[def.id]) < upgradeCost(pick, u[pick.id])) pick = def;
  }
  return pick;
}

/**
 * Play through the campaign on paper. After every level the reward is split: `cosmeticShare` goes
 * into an Armory wallet (buying the cheapest coin item it can), the rest buys the cheapest
 * upgrade. When one side has nothing left to buy, its coins flow to the other.
 */
export function simulateEconomy(opts: { levels: number; cosmeticShare: number; items: readonly PricedItem[] }): EconomyRun {
  const u: Upgrades = { ...NO_UPGRADES };
  const wish = opts.items
    .filter((i) => i.unlock.kind === 'coins')
    .map((i) => ({ id: itemKey(i), cost: i.unlock.cost ?? 0 }))
    .sort((a, b) => a.cost - b.cost);
  let upWallet = 0;
  let itemWallet = 0;
  let total = 0;
  let maxedAt: number | null = null;
  const affordAt: Record<string, number> = {};
  const levels: EconomyRun['levels'] = [];
  for (let level = 1; level <= opts.levels; level++) {
    const earned = expectedLevelIncome(level, u);
    total += earned;
    const upgradesLeft = cheapestUpgrade(u) !== null;
    const itemsLeft = wish.length > 0;
    const share = !upgradesLeft ? 1 : !itemsLeft ? 0 : opts.cosmeticShare;
    itemWallet += earned * share;
    upWallet += earned * (1 - share);
    for (let pick = cheapestUpgrade(u); pick && upgradeCost(pick, u[pick.id]) <= upWallet; pick = cheapestUpgrade(u)) {
      upWallet -= upgradeCost(pick, u[pick.id]);
      u[pick.id]++;
    }
    while (wish.length && wish[0].cost <= itemWallet) {
      const it = wish.shift()!;
      itemWallet -= it.cost;
      affordAt[it.id] = level;
    }
    if (!cheapestUpgrade(u)) {
      if (maxedAt === null) maxedAt = level;
      itemWallet += upWallet;
      upWallet = 0;
    }
    if (!wish.length) {
      upWallet += itemWallet;
      itemWallet = 0;
    }
    levels.push({ level, earned, totalEarned: total, upgrades: { ...u } });
  }
  return { levels, maxedAt, affordAt };
}

let typicalCache: EconomyRun | null = null;
/**
 * Upgrades a typical player owns when starting level n: the collector from `simulateEconomy`,
 * who spends 30% of every reward in the Armory. Used to balance levels.
 */
export function typicalUpgradesAt(n: number): Upgrades {
  typicalCache ??= simulateEconomy({ levels: 400, cosmeticShare: COSMETIC_SHARE, items: ALL_ITEMS });
  if (n <= 1) return { ...NO_UPGRADES };
  const row = typicalCache.levels[Math.min(n - 1, typicalCache.levels.length) - 1];
  return { ...row.upgrades };
}

// ---------------------------------------------------------------------------
// Cosmetics
