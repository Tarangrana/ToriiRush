import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, hasNews, itemState, look, newMilestones, nextPurchase, progressOf, sanitizeArmory, STARTER } from '../src/game/armory';
import { ALL_ITEMS, findItem } from '../src/game/catalog';
import { defaultSave, loadSave, type SaveData } from '../src/game/save';

function save(over: Partial<SaveData> = {}): SaveData {
  return { ...defaultSave(), ...over };
}

describe('armory: buying and equipping', () => {
  it('buys an affordable item, takes the coins and equips it', () => {
    const s = save({ coins: 600 });
    expect(itemState(s, findItem('hero', 'kunoichi')!)).toBe('buy');
    expect(act(s, 'hero', 'kunoichi')).toBe('bought');
    expect(s.coins).toBe(100);
    expect(s.hero).toBe('kunoichi');
    expect(s.ownedHeroes).toContain('kunoichi');
    expect(itemState(s, findItem('hero', 'kunoichi')!)).toBe('equipped');
  });

  it('refuses what you cannot afford, and changes nothing', () => {
    const s = save({ coins: 499 });
    expect(act(s, 'hero', 'kunoichi')).toBe('poor');
    expect(s.coins).toBe(499);
    expect(s.hero).toBe(STARTER.hero);
  });

  it('re-equips what you own for free', () => {
    const s = save({ coins: 1000 });
    act(s, 'launcher', 'crimson');
    expect(act(s, 'launcher', 'jade')).toBe('equipped');
    expect(act(s, 'launcher', 'crimson')).toBe('equipped');
    expect(s.coins).toBe(600);
  });

  it('milestone items are locked until earned, then claimed for free', () => {
    const s = save({ coins: 99999 });
    expect(act(s, 'hero', 'lantern')).toBe('locked');
    s.stats.runsWon = 1;
    expect(itemState(s, findItem('hero', 'lantern')!)).toBe('claim');
    expect(act(s, 'hero', 'lantern')).toBe('claimed');
    expect(s.coins).toBe(99999);
    expect(s.hero).toBe('lantern');
  });

  it('the menu dot shows when something can be bought or claimed', () => {
    expect(hasNews(save({ coins: 0 }))).toBe(false);
    expect(hasNews(save({ coins: 250 }))).toBe(true);
    const s = save({ coins: 0, level: 31 });
    expect(hasNews(s)).toBe(true);
  });

  it('the results nudge points at the cheapest item still for sale', () => {
    const s = save({ coins: 100 });
    expect(nextPurchase(s)).toMatchObject({ cost: 250, affordable: false });
    s.coins = 300;
    expect(nextPurchase(s)?.affordable).toBe(true);
    s.coins = 1e9;
    for (const it of ALL_ITEMS) if (it.unlock.kind === 'coins') act(s, it.kind, it.id);
    expect(nextPurchase(s)).toBeNull();
  });

  it('announces a milestone the moment it is reached', () => {
    const s = save({ level: 30 });
    const before = progressOf(s);
    s.level = 31;
    expect(newMilestones(before, progressOf(s)).map((i) => i.id)).toEqual(['tortoise']);
    expect(newMilestones(progressOf(s), progressOf(s))).toEqual([]);
  });

  it('look() gives the battle view the equipped hero, launcher and sash colour', () => {
    const s = save();
    expect(look(s)).toEqual({ hero: 'shadow', launcher: 'jade', band: 0x22d3ee });
  });
});

describe('armory: saves', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a 1.0 save keeps its launcher and headband, and gets the starter hero', () => {
    const old = { version: 1, level: 14, coins: 900, launcher: 'gold', band: 'pink', ownedLaunchers: ['jade', 'gold'], ownedBands: ['cyan', 'pink'] };
    const store: Record<string, string> = { 'torii-rush-save-v1': JSON.stringify(old) };
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v), removeItem: (k: string) => delete store[k] });
    const s = loadSave();
    expect(s.launcher).toBe('gold');
    expect(s.band).toBe('pink');
    expect(s.hero).toBe('shadow');
    expect(s.ownedHeroes).toEqual(['shadow']);
    expect(s.ownedLaunchers).toEqual(['jade', 'gold']);
    expect(s.coins).toBe(900);
  });

  it('repairs unknown ids and anything equipped but not owned', () => {
    const s = save();
    s.ownedHeroes = ['ghost-of-nothing', 'ronin'];
    s.hero = 'kunoichi';
    s.launcher = 'laser';
    s.ownedBands = 'oops' as unknown as string[];
    sanitizeArmory(s);
    expect(s.ownedHeroes).toEqual(['shadow', 'ronin']);
    expect(s.hero).toBe('shadow');
    expect(s.launcher).toBe('jade');
    expect(s.ownedBands).toEqual(['cyan']);
  });
});
