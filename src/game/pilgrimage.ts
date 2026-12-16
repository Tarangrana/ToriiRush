// Pilgrimage: a run across a branching map of battles, shrines, shops and strange events,
// collecting blessings, ending at a boss. Pure logic (no DOM) so it can be tested headless.
import { Rng, seedFrom } from '../core/rng';
import { generateTrial } from '../levels/generator';
import type { BossKind, LevelDef, Mods } from '../sim/types';
import { BLESSINGS, BLESSING_BY_ID, modsFrom, offerable, type Blessing } from './blessings';

export type NodeKind = 'battle' | 'elite' | 'shrine' | 'shop' | 'mystery' | 'boss';

export interface RunNode {
  id: string;
  row: number;
  col: number;
  /** Nodes in this row (for laying out the map). */
  of: number;
  kind: NodeKind;
  next: string[];
}

export interface Run {
  version: 1;
  seed: number;
  /** How many runs the player had started before this one (raises difficulty a little). */
  runNo: number;
  /** Campaign level when the run started: sets how tough battles are. */
  baseTier: number;
  rows: RunNode[][];
  /** Id of the node the player is standing on (null before the first step). */
  at: string | null;
  visited: string[];
  hearts: number;
  baseHearts: number;
  blessings: string[];
  coins: number;
  status: 'active' | 'won' | 'lost';
  battlesWon: number;
}

export const ROWS = 8;
export const START_HEARTS = 5;
const BOSSES: BossKind[] = ['giant', 'dragon', 'lord'];

/** Start a new run. `campaignLevel` keeps battles in line with the player's upgrades. */
export function newRun(seed: number, runNo: number, campaignLevel: number): Run {
  const rng = new Rng(seed);
  const rows: RunNode[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const count = r === ROWS - 1 ? 1 : r === 0 ? rng.int(2, 3) : rng.int(2, 4);
    const row: RunNode[] = [];
    for (let c = 0; c < count; c++) {
      let kind: NodeKind;
      if (r === ROWS - 1) kind = 'boss';
      else if (r === 0) kind = 'battle';
      else if (r === ROWS - 2) kind = rng.weighted<NodeKind>(['shrine', 'shop', 'battle'], [3, 2, 1]);
      else kind = rng.weighted<NodeKind>(['battle', 'elite', 'shrine', 'shop', 'mystery'], [4.5, r >= 2 ? 1.6 : 0.6, 1.4, 1, 1.5]);
      row.push({ id: `${r}-${c}`, row: r, col: c, of: count, kind, next: [] });
    }
    rows.push(row);
  }
  // Connect each node to the 1–2 nearest nodes in the next row; make sure every node is reachable.
  for (let r = 0; r < ROWS - 1; r++) {
    const a = rows[r];
    const b = rows[r + 1];
    const pos = (n: RunNode) => (n.col + 0.5) / n.of;
    for (const n of a) {
      const sorted = [...b].sort((p, q) => Math.abs(pos(p) - pos(n)) - Math.abs(pos(q) - pos(n)));
      n.next.push(sorted[0].id);
      if (sorted[1] && rng.chance(0.45)) n.next.push(sorted[1].id);
    }
    for (const m of b) {
      if (a.some((n) => n.next.includes(m.id))) continue;
      const nearest = [...a].sort((p, q) => Math.abs(pos(p) - pos(m)) - Math.abs(pos(q) - pos(m)))[0];
      nearest.next.push(m.id);
    }
  }
  return {
    version: 1,
    seed,
    runNo,
    baseTier: Math.max(1, Math.round(campaignLevel * 0.45)),
    rows,
    at: null,
    visited: [],
    hearts: START_HEARTS,
    baseHearts: START_HEARTS,
    blessings: [],
    coins: 0,
    status: 'active',
    battlesWon: 0,
  };
}

export function nodeById(run: Run, id: string): RunNode | undefined {
  const row = Number(id.split('-')[0]);
  return run.rows[row]?.find((n) => n.id === id);
}

/** Nodes the player can step to next. */
export function reachable(run: Run): RunNode[] {
  if (run.status !== 'active') return [];
  if (run.at === null) return run.rows[0];
  const here = nodeById(run, run.at);
  return here ? here.next.map((id) => nodeById(run, id)!).filter(Boolean) : [];
}

export function maxHearts(run: Run): number {
  return run.baseHearts + 2 * run.blessings.filter((b) => b === 'stone-wall').length;
}

/** Sim modifiers from the run's blessings. Stone Wall is applied through hearts instead. */
export function runMods(run: Run): Mods {
  return modsFrom(run.blessings);
}

/** The battle level for a battle, elite or boss node. */
export function levelFor(run: Run, node: RunNode): LevelDef {
  const kind = node.kind === 'elite' ? 'elite' : node.kind === 'boss' ? 'boss' : 'battle';
  const tier = run.baseTier + Math.round(node.row * 1.5) + run.runNo;
  const lv = generateTrial(`${run.seed}-${node.id}`, tier, kind, BOSSES[run.runNo % BOSSES.length], 2000 + node.row * 10 + node.col);
  lv.hearts = maxHearts(run);
  return lv;
}

/** Step onto a node. Returns false if it isn't reachable. */
export function enter(run: Run, id: string): boolean {
  if (!reachable(run).some((n) => n.id === id)) return false;
  run.at = id;
  run.visited.push(id);
  return true;
}

/** Three blessings to choose from. Rare ones show up more after elites and bosses. */
export function blessingChoices(run: Run, salt: string, rareBoost = false): Blessing[] {
  const rng = new Rng(seedFrom(`${run.seed}-bless-${salt}`));
  const pool = BLESSINGS.filter((b) => offerable(b, run.blessings));
  const picks: Blessing[] = [];
  while (picks.length < 3 && pool.length > 0) {
    const weights = pool.map((b) => (b.rarity === 'rare' ? (rareBoost ? 3 : 0.8) : 2));
    const b = rng.weighted(pool, weights);
    picks.push(b);
    pool.splice(pool.indexOf(b), 1);
  }
  return picks;
}

export function addBlessing(run: Run, id: string): void {
  if (!BLESSING_BY_ID[id]) return;
  run.blessings.push(id);
  if (id === 'stone-wall') run.hearts += 2;
}

/** Record a finished battle. */
export function battleDone(run: Run, node: RunNode, won: boolean, heartsLeft: number, coins: number): void {
  run.coins += coins;
  if (!won) {
    run.status = 'lost';
    run.hearts = 0;
    return;
  }
  run.hearts = Math.max(1, heartsLeft);
  run.battlesWon++;
  if (node.kind === 'boss') run.status = 'won';
}

export function heal(run: Run, n: number): void {
  run.hearts = Math.min(maxHearts(run), run.hearts + n);
}

// ---------------------------------------------------------------------------
// Shop and mystery events

export interface ShopItem {
  kind: 'blessing' | 'heal';
  id?: string;
  name: string;
  desc: string;
  price: number;
}

export function shopItems(run: Run, node: RunNode): ShopItem[] {
  const items: ShopItem[] = blessingChoices(run, `shop-${node.id}`, true).map((b) => ({
    kind: 'blessing',
    id: b.id,
    name: b.name,
    desc: b.desc,
    price: b.rarity === 'rare' ? 90 : 55,
  }));
  items.push({ kind: 'heal', name: 'Healing tea', desc: 'Restore 2 hearts.', price: 35 });
  return items;
}

export function buy(run: Run, item: ShopItem): boolean {
  if (run.coins < item.price) return false;
  if (item.kind === 'heal' && run.hearts >= maxHearts(run)) return false;
  run.coins -= item.price;
  if (item.kind === 'heal') heal(run, 2);
  else if (item.id) addBlessing(run, item.id);
  return true;
}

export interface MysteryOption {
  label: string;
  /** What happens, shown after choosing. */
  outcome: string;
  apply(run: Run): void;
}

export interface Mystery {
  title: string;
  text: string;
  options: MysteryOption[];
}

/** A random event for a mystery node (same node, same event). */
export function mysteryFor(run: Run, node: RunNode): Mystery {
  const rng = new Rng(seedFrom(`${run.seed}-mystery-${node.id}`));
  const gift = blessingChoices(run, `mystery-${node.id}`, true)[0];
  const events: Mystery[] = [
    {
      title: 'A fox at the crossroads',
      text: 'A white fox offers a charm, for a price: a drop of your spirit.',
      options: [
        { label: `Take ${gift?.name ?? 'the charm'} (−1 heart)`, outcome: 'The fox bows and vanishes into the grass.', apply: (r) => { if (gift) addBlessing(r, gift.id); r.hearts = Math.max(1, r.hearts - 1); } },
        { label: 'Walk on', outcome: 'You keep your spirit. The fox looks disappointed.', apply: () => {} },
      ],
    },
    {
      title: 'A forgotten shrine',
      text: 'Coins glint between the stones of a mossy offering box.',
      options: [
        { label: 'Take the coins (+60)', outcome: 'Your purse is heavier. Somewhere, a bell rings once.', apply: (r) => void (r.coins += 60) },
        { label: 'Leave an offering (−25 coins, +2 hearts)', outcome: 'Warmth spreads through your clan.', apply: (r) => { if (r.coins >= 25) { r.coins -= 25; heal(r, 2); } } },
      ],
    },
    {
      title: 'The wandering smith',
      text: 'An old smith offers to temper your launcher in dragon fire.',
      options: [
        { label: 'Accept (Twin Seals)', outcome: 'Your gates will remember this heat.', apply: (r) => addBlessing(r, 'twin-seals') },
        { label: 'Ask for coins instead (+40)', outcome: 'He shrugs and tosses you a pouch.', apply: (r) => void (r.coins += 40) },
      ],
    },
    {
      title: 'A tea house in the mist',
      text: 'Steam curls from a tiny tea house. The keeper smiles.',
      options: [
        { label: 'Rest (heal to full)', outcome: 'You leave rested and ready.', apply: (r) => heal(r, 99) },
        { label: 'Train with the keeper (Volley)', outcome: 'Your clan learns to launch in pairs.', apply: (r) => addBlessing(r, 'volley') },
      ],
    },
  ];
  return rng.pick(events);
}

/** Coins paid into the player's purse when a run ends. */
export function runReward(run: Run): number {
  const golden = run.blessings.includes('golden-path') ? 1.5 : 1;
  const base = run.status === 'won' ? 250 + run.runNo * 25 : 0;
  return Math.round((base + run.coins * (run.status === 'won' ? 1 : 0.5) + run.battlesWon * 15) * golden);
}
