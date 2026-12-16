// The Armory's rules: what you own, what you can buy or claim, and what you're wearing. Pure
// functions over the save, so the UI and the tests share them.
import { findItem, isUnlocked, itemsOf, type ArmoryProgress, type CatalogItem, type ItemKind } from './catalog';
import type { SaveData } from './save';

export const STARTER: Record<ItemKind, string> = { hero: 'shadow', launcher: 'jade', sash: 'cyan' };
export const KINDS: readonly ItemKind[] = ['hero', 'launcher', 'sash'];

type OwnedKey = 'ownedHeroes' | 'ownedLaunchers' | 'ownedBands';
type EquipKey = 'hero' | 'launcher' | 'band';
const OWNED_KEY: Record<ItemKind, OwnedKey> = { hero: 'ownedHeroes', launcher: 'ownedLaunchers', sash: 'ownedBands' };
const EQUIP_KEY: Record<ItemKind, EquipKey> = { hero: 'hero', launcher: 'launcher', sash: 'band' };

export function ownedIds(s: SaveData, kind: ItemKind): string[] {
  return s[OWNED_KEY[kind]];
}

export function equippedId(s: SaveData, kind: ItemKind): string {
  return s[EQUIP_KEY[kind]];
}

export function totalStars(s: SaveData): number {
  return Object.values(s.stars).reduce((a, b) => a + b, 0);
}

export function progressOf(s: SaveData): ArmoryProgress {
  return {
    owned: { hero: s.ownedHeroes, launcher: s.ownedLaunchers, sash: s.ownedBands },
    stars: totalStars(s),
    runsWon: s.stats.runsWon,
    duelRank: s.duelRank,
    level: s.level,
  };
}

/**
 * What the card shows: equipped, owned (tap to equip), claim (milestone reached), buy (you can
 * afford it), poor (coins short) or locked (milestone not reached).
 */
export type ItemState = 'equipped' | 'owned' | 'claim' | 'buy' | 'poor' | 'locked';

export function itemState(s: SaveData, item: CatalogItem): ItemState {
  if (equippedId(s, item.kind) === item.id) return 'equipped';
  if (item.unlock.kind === 'free' || ownedIds(s, item.kind).includes(item.id)) return 'owned';
  if (item.unlock.kind === 'milestone') return isUnlocked(item, progressOf(s)) ? 'claim' : 'locked';
  return s.coins >= item.unlock.cost ? 'buy' : 'poor';
}

export type ActResult = 'equipped' | 'bought' | 'claimed' | 'poor' | 'locked' | 'none';

/** The card's main button: equip what you own, buy or claim (and equip) what you can. */
export function act(s: SaveData, kind: ItemKind, id: string): ActResult {
  const item = findItem(kind, id);
  if (!item) return 'none';
  const state = itemState(s, item);
  switch (state) {
    case 'equipped':
      return 'none';
    case 'poor':
    case 'locked':
      return state;
    case 'buy':
      if (item.unlock.kind === 'coins') s.coins -= item.unlock.cost;
      ownedIds(s, kind).push(id);
      s[EQUIP_KEY[kind]] = id;
      return 'bought';
    case 'claim':
      ownedIds(s, kind).push(id);
      s[EQUIP_KEY[kind]] = id;
      return 'claimed';
    case 'owned':
      s[EQUIP_KEY[kind]] = id;
      return 'equipped';
  }
}

/** Anything to buy or claim right now (the dot on the menu's Armory button). */
export function hasNews(s: SaveData): boolean {
  for (const kind of KINDS) for (const item of itemsOf(kind)) if (itemState(s, item) === 'buy' || itemState(s, item) === 'claim') return true;
  return false;
}

/**
 * The results screen's nudge: the cheapest coin item you don't own yet, and whether you can
 * already afford it. Null once everything is bought.
 */
export function nextPurchase(s: SaveData): { item: CatalogItem; cost: number; affordable: boolean } | null {
  let best: { item: CatalogItem; cost: number } | null = null;
  for (const kind of KINDS)
    for (const item of itemsOf(kind)) {
      if (item.unlock.kind !== 'coins' || ownedIds(s, kind).includes(item.id)) continue;
      if (!best || item.unlock.cost < best.cost) best = { item, cost: item.unlock.cost };
    }
  return best ? { ...best, affordable: s.coins >= best.cost } : null;
}

/** Milestone items that `after` has reached and `before` hadn't (for the unlock reveal). */
export function newMilestones(before: ArmoryProgress, after: ArmoryProgress): CatalogItem[] {
  const out: CatalogItem[] = [];
  for (const kind of KINDS)
    for (const item of itemsOf(kind)) if (item.unlock.kind === 'milestone' && !isUnlocked(item, before) && isUnlocked(item, after)) out.push(item);
  return out;
}

export function sashColor(id: string): number {
  return findItem('sash', id)?.colors?.[0] ?? findItem('sash', STARTER.sash)!.colors![0];
}

/** What the battle view should show. */
export function look(s: SaveData): { hero: string; launcher: string; band: number } {
  return { hero: s.hero, launcher: s.launcher, band: sashColor(s.band) };
}

/**
 * Repair Armory fields on a loaded save: unknown ids dropped, starters always owned, equipped
 * items always owned. Old 1.0 saves (launchers and headbands only) come through unchanged.
 */
export function sanitizeArmory(s: SaveData): void {
  for (const kind of KINDS) {
    const key = OWNED_KEY[kind];
    const list = Array.isArray(s[key]) ? s[key] : [];
    const valid = [...new Set([STARTER[kind], ...list.filter((id): id is string => typeof id === 'string' && !!findItem(kind, id))])];
    s[key] = valid;
    const eq = EQUIP_KEY[kind];
    if (typeof s[eq] !== 'string' || !valid.includes(s[eq])) s[eq] = STARTER[kind];
  }
}
