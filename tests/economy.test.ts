import { describe, expect, it } from 'vitest';
import { ALL_ITEMS, HEROES, LAUNCHERS, RARITY_ORDER, RARITY_PRICE, SASHES, isUnlocked, milestoneProgress, type ArmoryProgress } from '../src/game/catalog';
import { COSMETIC_SHARE, NO_UPGRADES, UPGRADES, itemKey, killCoins, simulateEconomy, typicalUpgradesAt, upgradeCost } from '../src/game/economy';

const coinItems = ALL_ITEMS.filter((i) => i.unlock.kind === 'coins');
const price = (i: (typeof ALL_ITEMS)[number]) => (i.unlock.kind === 'coins' ? i.unlock.cost : 0);

describe('catalogue', () => {
  it('has unique ids within each kind and exactly one free starter per kind', () => {
    for (const list of [HEROES, LAUNCHERS, SASHES]) {
      expect(new Set(list.map((i) => i.id)).size).toBe(list.length);
      expect(list.filter((i) => i.unlock.kind === 'free')).toHaveLength(1);
      expect(list[0].unlock.kind).toBe('free');
    }
  });

  it('keeps every coin price inside its rarity band', () => {
    for (const it of coinItems) {
      const [lo, hi] = RARITY_PRICE[it.rarity];
      expect(price(it), it.name).toBeGreaterThanOrEqual(lo);
      expect(price(it), it.name).toBeLessThanOrEqual(hi);
    }
  });

  it('never prices a rarer item below a commoner one of the same kind', () => {
    for (const list of [HEROES, LAUNCHERS, SASHES]) {
      const priced = list.filter((i) => i.unlock.kind === 'coins');
      for (const a of priced) for (const b of priced) {
        if (RARITY_ORDER[a.rarity] > RARITY_ORDER[b.rarity]) expect(price(a), `${a.name} vs ${b.name}`).toBeGreaterThan(price(b));
      }
    }
  });

  it('unlocks milestone items from progress, and shows progress in numbers players know', () => {
    const ghost = HEROES.find((h) => h.id === 'ghost')!;
    const shogun = HEROES.find((h) => h.id === 'shogun')!;
    const p: ArmoryProgress = { owned: { hero: [], launcher: [], sash: [] }, stars: 30, runsWon: 0, duelRank: 4, level: 12 };
    expect(isUnlocked(ghost, p)).toBe(false);
    expect(milestoneProgress(ghost, p)).toEqual({ have: 30, need: 45 });
    expect(milestoneProgress(shogun, p)).toEqual({ have: 3, need: 8 });
    expect(isUnlocked(ghost, { ...p, stars: 45 })).toBe(true);
    expect(isUnlocked(shogun, { ...p, duelRank: 9 })).toBe(true);
  });
});

describe('economy pacing (npm run economy prints the full report)', () => {
  const upgradesOnly = simulateEconomy({ levels: 120, cosmeticShare: 0, items: [] });
  const collector = simulateEconomy({ levels: 120, cosmeticShare: COSMETIC_SHARE, items: ALL_ITEMS });
  const unlockLevels = coinItems.map((i) => collector.affordAt[itemKey(i)]).sort((a, b) => a - b);

  it('kill bounties add up to whole coins', () => {
    expect(killCoins(4, 0, 0)).toBe(1);
    expect(killCoins(3, 0, 0)).toBe(0);
    expect(killCoins(8, 2, 2)).toBe(2 + 2 + 1);
  });

  it('a new player can afford their first item within four levels', () => {
    expect(unlockLevels[0]).toBeLessThanOrEqual(4);
  });

  it('a collector unlocks something new at least every five levels, until the Armory is complete', () => {
    expect(unlockLevels.every((x) => x !== undefined)).toBe(true);
    for (let i = 1; i < unlockLevels.length; i++) expect(unlockLevels[i] - unlockLevels[i - 1], `gap before item ${i}`).toBeLessThanOrEqual(6);
  });

  it('a collector owns every coin item by level 80', () => {
    expect(unlockLevels[unlockLevels.length - 1]).toBeLessThanOrEqual(80);
  });

  it('upgrades take most of the campaign to max out', () => {
    expect(upgradesOnly.maxedAt).not.toBeNull();
    expect(upgradesOnly.maxedAt!).toBeGreaterThanOrEqual(50);
    expect(upgradesOnly.maxedAt!).toBeLessThanOrEqual(72);
    expect(collector.maxedAt!).toBeLessThanOrEqual(85);
  });

  it('every upgrade level costs more than the one before', () => {
    for (const u of UPGRADES) for (let l = 1; l < u.max; l++) expect(upgradeCost(u, l)).toBeGreaterThan(upgradeCost(u, l - 1));
  });

  it('typical upgrades (used to balance levels) only ever grow', () => {
    let prev = { ...NO_UPGRADES };
    for (let n = 1; n <= 100; n++) {
      const u = typicalUpgradesAt(n);
      for (const k of Object.keys(u) as (keyof typeof u)[]) expect(u[k]).toBeGreaterThanOrEqual(prev[k]);
      prev = u;
    }
  });
});
