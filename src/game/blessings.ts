import { Elem, NO_MODS, type Mods } from '../sim/types';

export type Rarity = 'common' | 'rare';

export interface Blessing {
  id: string;
  name: string;
  desc: string;
  rarity: Rarity;
  /** Can be taken more than once (effects add up). */
  stacks: boolean;
  /** Colour used on its card and icon. */
  color: string;
  apply(m: Mods): void;
}

export const BLESSINGS: readonly Blessing[] = [
  { id: 'twin-seals', name: 'Twin Seals', desc: 'Every ×gate gives one extra ninja.', rarity: 'common', stacks: true, color: '#38bdf8', apply: (m) => void (m.mulBonus += 1) },
  { id: 'swift', name: 'Swift Sandals', desc: 'Ninjas run 20% faster.', rarity: 'common', stacks: true, color: '#86efac', apply: (m) => void (m.speedMult *= 1.2) },
  { id: 'volley', name: 'Volley', desc: '+20% chance to launch two ninjas.', rarity: 'common', stacks: true, color: '#fbbf24', apply: (m) => void (m.twinBonus += 0.2) },
  { id: 'stone-wall', name: 'Stone Wall', desc: '+2 max hearts for the rest of the run.', rarity: 'common', stacks: true, color: '#a8a29e', apply: () => {} },
  { id: 'shrine-keeper', name: 'Shrine Keeper', desc: 'Your ninjas take shrines twice as fast.', rarity: 'common', stacks: false, color: '#f472b6', apply: (m) => void (m.shrineRate *= 2) },
  { id: 'badger-ward', name: 'Badger Ward', desc: 'Tanuki bombs hurt nothing.', rarity: 'common', stacks: false, color: '#8d6e63', apply: (m) => void (m.bombWard = true) },
  { id: 'deep-inkwell', name: 'Deep Inkwell', desc: 'Ink refills twice as fast.', rarity: 'common', stacks: true, color: '#818cf8', apply: (m) => void (m.inkRegen *= 2) },
  { id: 'golden-path', name: 'Golden Path', desc: '+50% coins from this run.', rarity: 'common', stacks: false, color: '#facc15', apply: () => {} },
  { id: 'restless', name: 'Restless Spirits', desc: 'Fallen ninjas have a 15% chance to rise again.', rarity: 'rare', stacks: true, color: '#e0f2fe', apply: (m) => void (m.ghostChance = Math.min(0.6, m.ghostChance + 0.15)) },
  { id: 'ember-soul', name: 'Ember Soul', desc: 'Every ninja launches with Fire.', rarity: 'rare', stacks: false, color: '#f97316', apply: (m) => void (m.startElem |= Elem.Fire) },
  { id: 'frost-soul', name: 'Frost Soul', desc: 'Every ninja launches with Ice.', rarity: 'rare', stacks: false, color: '#7dd3fc', apply: (m) => void (m.startElem |= Elem.Ice) },
  { id: 'gale-soul', name: 'Gale Soul', desc: 'Every ninja launches with Wind.', rarity: 'rare', stacks: false, color: '#86efac', apply: (m) => void (m.startElem |= Elem.Wind) },
  { id: 'storm-soul', name: 'Storm Soul', desc: 'Every ninja launches with Thunder.', rarity: 'rare', stacks: false, color: '#facc15', apply: (m) => void (m.startElem |= Elem.Thunder) },
  { id: 'grand-focus', name: 'Grand Focus', desc: 'A Grandmaster at least every 25 launches.', rarity: 'rare', stacks: false, color: '#a855f7', apply: (m) => void (m.meterCap = 25) },
];

export const BLESSING_BY_ID: Record<string, Blessing> = Object.fromEntries(BLESSINGS.map((b) => [b.id, b]));

/** Fold a list of blessing ids into sim modifiers. */
export function modsFrom(ids: readonly string[]): Mods {
  const m: Mods = { ...NO_MODS };
  for (const id of ids) BLESSING_BY_ID[id]?.apply(m);
  return m;
}

/** Can this blessing still be offered to someone who owns `owned`? */
export function offerable(b: Blessing, owned: readonly string[]): boolean {
  return b.stacks || !owned.includes(b.id);
}
