// Everything in the Armory: heroes (how your clan looks), launchers (your cannon) and sashes (an
// accent colour on every hero). All cosmetic: none of it changes the rules, so balance, ghosts and
// the daily challenge stay fair. Prices were set with `npm run economy` (see docs/GDD.md §24).

export type ItemKind = 'hero' | 'launcher' | 'sash';
export type Rarity = 'starter' | 'common' | 'rare' | 'epic' | 'legendary';
export type MilestoneStat = 'stars' | 'runsWon' | 'duelRank' | 'level';

export type Unlock =
  | { kind: 'free' }
  | { kind: 'coins'; cost: number }
  /** Earned by playing: `stat` must reach `goal`. */
  | { kind: 'milestone'; stat: MilestoneStat; goal: number; label: string };

export interface CatalogItem {
  id: string;
  kind: ItemKind;
  name: string;
  rarity: Rarity;
  desc: string;
  unlock: Unlock;
  /** Sashes: the colour. Dragons: body, trim, glow. */
  colors?: readonly number[];
}

export const RARITY_ORDER: Record<Rarity, number> = { starter: 0, common: 1, rare: 2, epic: 3, legendary: 4 };
export const RARITY_NAME: Record<Rarity, string> = { starter: 'Starter', common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
/** Price band per rarity: catalogue tests keep coin prices inside these. */
export const RARITY_PRICE: Record<Rarity, [number, number]> = {
  starter: [0, 0],
  common: [200, 1200],
  rare: [1500, 4500],
  epic: [4000, 9000],
  legendary: [10000, 30000],
};

const coins = (cost: number): Unlock => ({ kind: 'coins', cost });
const FREE: Unlock = { kind: 'free' };

export const HEROES: readonly CatalogItem[] = [
  { id: 'shadow', kind: 'hero', name: 'Shadow Ninja', rarity: 'starter', desc: 'Quiet, quick, and there are a lot of them.', unlock: FREE },
  { id: 'kunoichi', kind: 'hero', name: 'Kunoichi', rarity: 'common', desc: 'Plum silk and a high ponytail.', unlock: coins(500) },
  { id: 'ronin', kind: 'hero', name: 'Ronin', rarity: 'common', desc: 'A straw hat and no master.', unlock: coins(800) },
  { id: 'monk', kind: 'hero', name: 'Warrior Monk', rarity: 'common', desc: 'White hood, saffron robe, a long staff.', unlock: coins(1100) },
  { id: 'frog', kind: 'hero', name: 'Frog Ninja', rarity: 'rare', desc: 'Round, green, and surprisingly sneaky.', unlock: coins(1900) },
  { id: 'snow', kind: 'hero', name: 'Snow Ninja', rarity: 'rare', desc: 'From the high passes, wrapped in fur.', unlock: coins(2600) },
  { id: 'panda', kind: 'hero', name: 'Panda Brawler', rarity: 'rare', desc: 'Wrapped fists and a lot of belly.', unlock: coins(3400) },
  { id: 'karakuri', kind: 'hero', name: 'Karakuri', rarity: 'epic', desc: 'A clockwork puppet of wood and brass.', unlock: coins(5000) },
  { id: 'lantern', kind: 'hero', name: 'Lantern Spirit', rarity: 'epic', desc: 'An old paper lantern that woke up.', unlock: { kind: 'milestone', stat: 'runsWon', goal: 1, label: 'Win a Pilgrimage' } },
  { id: 'ghost', kind: 'hero', name: 'Ghost Ninja', rarity: 'epic', desc: 'Pale, cold, and never touches the ground.', unlock: { kind: 'milestone', stat: 'stars', goal: 45, label: 'Earn 45 stars' } },
  { id: 'shogun', kind: 'hero', name: 'Shogun', rarity: 'legendary', desc: 'Indigo armour and a golden crescent.', unlock: { kind: 'milestone', stat: 'duelRank', goal: 9, label: 'Win Rival Duel rank 8' } },
  { id: 'celestial', kind: 'hero', name: 'Celestial', rarity: 'legendary', desc: 'Golden armour and a halo of light.', unlock: coins(15000) },
];

export const LAUNCHERS: readonly CatalogItem[] = [
  { id: 'jade', kind: 'launcher', name: 'Jade Dragon', rarity: 'starter', desc: 'The clan cannon.', unlock: FREE, colors: [0x2f9e78, 0xe8c15a, 0xfff2a8] },
  { id: 'crimson', kind: 'launcher', name: 'Crimson Dragon', rarity: 'common', desc: 'Same dragon, hotter temper.', unlock: coins(400), colors: [0xc0392b, 0xf4d03f, 0xfff5c0] },
  { id: 'taiko', kind: 'launcher', name: 'Taiko Cannon', rarity: 'common', desc: 'A festival drum that fires ninjas.', unlock: coins(700) },
  { id: 'koi', kind: 'launcher', name: 'Koi Cannon', rarity: 'common', desc: 'A lucky carp with a big mouth.', unlock: coins(1000) },
  { id: 'gold', kind: 'launcher', name: 'Gold Dragon', rarity: 'rare', desc: 'For clans with something to prove.', unlock: coins(1600), colors: [0xd4a017, 0x7a2e10, 0xffffff] },
  { id: 'bamboo', kind: 'launcher', name: 'Bamboo Rockets', rarity: 'rare', desc: 'Seven tubes, one fuse.', unlock: coins(2200) },
  { id: 'shadow', kind: 'launcher', name: 'Shadow Dragon', rarity: 'rare', desc: 'A dragon made of night.', unlock: coins(2900), colors: [0x2b2d42, 0x8d99ae, 0x7df9ff] },
  { id: 'komainu', kind: 'launcher', name: 'Komainu', rarity: 'rare', desc: 'The stone lion-dog from the shrine steps.', unlock: coins(3800) },
  { id: 'lantern', kind: 'launcher', name: 'Lantern Cannon', rarity: 'epic', desc: 'A paper lantern full of fireworks.', unlock: coins(6500) },
  { id: 'tortoise', kind: 'launcher', name: 'Black Tortoise', rarity: 'epic', desc: 'Guardian of the north, serpent and shell.', unlock: { kind: 'milestone', stat: 'level', goal: 31, label: 'Beat level 30' } },
  { id: 'thunder', kind: 'launcher', name: 'Thunder Ring', rarity: 'legendary', desc: 'A ring of storm drums around a bronze barrel.', unlock: coins(10000) },
  { id: 'phoenix', kind: 'launcher', name: 'Phoenix', rarity: 'legendary', desc: 'The vermilion bird of the south.', unlock: coins(20000) },
];

export const SASHES: readonly CatalogItem[] = [
  { id: 'cyan', kind: 'sash', name: 'Cyan', rarity: 'starter', desc: 'The clan colour.', unlock: FREE, colors: [0x22d3ee] },
  { id: 'lime', kind: 'sash', name: 'Lime', rarity: 'common', desc: 'Spring leaves.', unlock: coins(250), colors: [0x84cc16] },
  { id: 'violet', kind: 'sash', name: 'Violet', rarity: 'common', desc: 'Wisteria in bloom.', unlock: coins(400), colors: [0xa78bfa] },
  { id: 'gold', kind: 'sash', name: 'Gold', rarity: 'common', desc: 'Temple leaf.', unlock: coins(600), colors: [0xfacc15] },
  { id: 'orange', kind: 'sash', name: 'Persimmon', rarity: 'common', desc: 'Autumn fruit.', unlock: coins(750), colors: [0xfb923c] },
  { id: 'pink', kind: 'sash', name: 'Sakura', rarity: 'common', desc: 'Cherry blossom.', unlock: coins(900), colors: [0xf472b6] },
  { id: 'white', kind: 'sash', name: 'Snow', rarity: 'rare', desc: 'First snow on the pass.', unlock: coins(1500), colors: [0xf8fafc] },
  { id: 'jade', kind: 'sash', name: 'Jade', rarity: 'rare', desc: 'Carved green stone.', unlock: coins(2000), colors: [0x34d399] },
];

export const ALL_ITEMS: readonly CatalogItem[] = [...HEROES, ...LAUNCHERS, ...SASHES];

export function itemsOf(kind: ItemKind): readonly CatalogItem[] {
  return kind === 'hero' ? HEROES : kind === 'launcher' ? LAUNCHERS : SASHES;
}

export function findItem(kind: ItemKind, id: string): CatalogItem | undefined {
  return itemsOf(kind).find((i) => i.id === id);
}

/** The bits of a save the Armory needs: what you own and how far you've got. */
export interface ArmoryProgress {
  owned: Record<ItemKind, readonly string[]>;
  stars: number;
  runsWon: number;
  /** Next duel rank to play (so "won rank 8" means duelRank ≥ 9). */
  duelRank: number;
  /** Next campaign level to play. */
  level: number;
}

export function milestoneValue(stat: MilestoneStat, p: ArmoryProgress): number {
  return stat === 'stars' ? p.stars : stat === 'runsWon' ? p.runsWon : stat === 'duelRank' ? p.duelRank : p.level;
}

/** Owned already, free, or a milestone you've reached. */
export function isUnlocked(item: CatalogItem, p: ArmoryProgress): boolean {
  if (item.unlock.kind === 'free' || p.owned[item.kind].includes(item.id)) return true;
  if (item.unlock.kind === 'milestone') return milestoneValue(item.unlock.stat, p) >= item.unlock.goal;
  return false;
}

/** For the Armory card: "31/45" style progress toward a milestone, shown as numbers the player knows. */
export function milestoneProgress(item: CatalogItem, p: ArmoryProgress): { have: number; need: number } | null {
  if (item.unlock.kind !== 'milestone') return null;
  const u = item.unlock;
  const raw = milestoneValue(u.stat, p);
  // duelRank and level count the *next* one to play; show what's been won instead.
  const shift = u.stat === 'duelRank' || u.stat === 'level' ? 1 : 0;
  return { have: Math.min(u.goal - shift, Math.max(0, raw - shift)), need: u.goal - shift };
}
