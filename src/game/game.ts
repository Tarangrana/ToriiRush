import { GameAudio } from '../audio/audio';
import { seedFrom } from '../core/rng';
import { generateDaily, generateDuel, getLevel } from '../levels';
import { parTime, starsFor } from '../levels/par';
import { launcherModel } from '../render/launchers';
import { LevelView } from '../render/levelView';
import { Renderer, type Quality } from '../render/renderer';
import { Showroom } from '../render/showroom';
import { Bot } from '../sim/bot';
import { DT, RULES } from '../sim/config';
import { Kind, Team, type LevelDef, type Mods, type SimEvent } from '../sim/types';
import { World } from '../sim/world';
import { PilgrimageUI } from '../ui/pilgrimageUi';
import { UI, todayKey } from '../ui/ui';
import { Playback, Recorder, loadGhosts, offerGhost } from './replay';
import {
  addBlessing,
  battleDone,
  blessingChoices,
  buy,
  enter,
  heal,
  levelFor,
  mysteryFor,
  newRun,
  nodeById,
  runMods,
  runReward,
  shopItems,
  type RunNode,
} from './pilgrimage';
import {
  DAILY_REWARD,
  UPGRADES,
  coinBonus,
  duelReward,
  BOUNTY,
  killCoins,
  levelReward,
  loadoutFor,
  typicalUpgradesAt,
  upgradeCost,
  type UpgradeId,
} from './economy';
import { act, look, newMilestones, nextPurchase, progressOf, sashColor } from './armory';
import { findItem, itemsOf, type ArmoryProgress, type ItemKind } from './catalog';
import { Input } from './input';
import { clearSave, defaultSave, loadSave, writeSave, type QualitySetting, type SaveData } from './save';

type Mode = 'menu' | 'intro' | 'play' | 'paused' | 'ending' | 'result';

const MAX_STEPS_PER_FRAME = 6;

/** First-meeting introductions, in the order they're checked. */
const FOES: { id: string; name: string; tip: string }[] = [
  { id: 'giant', name: 'Boss: Oni Giant', tip: 'When a lane turns red, slide out of it!' },
  { id: 'dragon', name: 'Boss: Storm Dragon', tip: 'Fire sweeps across orange bands. Time your stream.' },
  { id: 'lord', name: 'Boss: Castle Lord', tip: 'He shuffles your gates and raises walls.' },
  { id: 'fire', name: 'Fire seal', tip: 'Ninjas through it burn: every hit scorches the oni around it.' },
  { id: 'ice', name: 'Ice seal', tip: 'Frozen oni shatter without taking your ninja with them.' },
  { id: 'wind', name: 'Wind seal', tip: 'Swift ninjas that leap over walls and blades.' },
  { id: 'thunder', name: 'Thunder seal', tip: 'Each hit chains lightning to three more oni.' },
  { id: 'drum', name: 'Shrine: War drum', tip: 'Run ninjas through the circle to capture it: rapid fire!' },
  { id: 'mirror', name: 'Shrine: Mirror', tip: 'Capture it and every shot fires twins.' },
  { id: 'sage', name: 'Shrine: Sage', tip: 'Capture it for a free grandmaster.' },
  { id: 'lantern', name: 'Shrine: Lantern', tip: 'Capture it to win back a heart.' },
  { id: 'brush', name: 'Ink brush', tip: 'Tap the brush, then draw a path. Your ninjas follow the ink!' },
  { id: 'rival', name: 'Rival clan!', tip: 'Their cannon fires back. Red-banded gates help them too.' },
  { id: 'runner', name: 'New foe: Kitsune', tip: 'Fast! Dashes straight for your line.' },
  { id: 'shield', name: 'New foe: Shield oni', tip: 'Takes four ninjas to break.' },
  { id: 'bomber', name: 'New foe: Tanuki', tip: 'Explodes when it falls. Watch your crowd!' },
  { id: 'archer', name: 'New foe: Tengu', tip: 'Shoots your ninjas from range. Rush it!' },
];

/** Share of all fortress HP knocked down so far (0..1): used for the ghost race. */
function progress(w: World): number {
  let done = 0;
  let total = 0;
  for (const f of w.fortresses) {
    done += f.maxHp - f.hp;
    total += f.maxHp;
  }
  return total > 0 ? done / total : 0;
}

/** Which introducible foes a level contains. */
function foesIn(lv: LevelDef): Set<string> {
  const found = new Set<string>();
  for (const s of lv.stages) {
    if (s.rival) found.add('rival');
    if (s.fortress.boss) found.add(s.fortress.boss);
    for (const mix of [s.enemies.mix, s.rival?.mix]) for (const [k, w] of Object.entries(mix ?? {})) if ((w ?? 0) > 0) found.add(k);
    for (const w of s.enemies.waves) found.add(w.kind);
    for (const g of s.gates) if (g.elem) found.add(g.elem);
    for (const sh of s.shrines ?? []) found.add(sh.kind);
  }
  if ((lv.mode ?? 'campaign') === 'campaign' && lv.id >= 12) found.add('brush');
  return found;
}

/** Top-level controller: menu, levels, results, shop. Runs the fixed-step loop. */
export class Game {
  private save: SaveData;
  private readonly renderer: Renderer;
  private readonly audio = new GameAudio();
  private readonly ui: UI;
  private readonly pui: PilgrimageUI;
  private readonly input: Input;
  private world: World | null = null;
  private view: LevelView | null = null;
  private bot: Bot | null = null;
  private mode: Mode = 'menu';
  private acc = 0;
  private last = 0;
  private endTimer = 0;
  private won = false;
  private demoRestart = 0;
  private liveCoins = 0;
  private perf = { frames: 0, time: 0, slowWindows: 0 };
  private quality: Quality;
  private lastResult = { total: 0 };
  /** The Armory's showroom while it is open (kept for next time once built). */
  private showroom: Showroom | null = null;
  private armoryOn = false;
  /** Milestone progress at the last save, to announce Armory unlocks as they happen. */
  private lastProgress: ArmoryProgress;
  /** What is loaded: a campaign level, a duel rank, or a Pilgrimage node's battle. */
  private current: { duel: boolean; n: number; node: string | null; daily?: string } = { duel: false, n: 1, node: null };
  /** Records the current attempt (for ghosts); null in menus and Pilgrimage battles. */
  private recorder: Recorder | null = null;
  /** Your best run on this level, replaying alongside you. */
  private ghost: { world: World; play: Playback; announced: boolean } | null = null;
  private pendingFoe: (typeof FOES)[number] | null = null;
  /** Clones per gate waiting to pop as "+N", and when they started collecting. */
  private gatePops = new Map<number, { n: number; t: number; x: number; z: number }>();
  /** Slow motion: seconds left, and the time scale while it lasts. */
  private slowmo = 0;
  /** Ink strokes waiting to be applied at the next sim step (keeps replays exact). */
  private pendingStrokes: number[][] = [];
  /** Developer switches from the URL: ?level=N plays level N, &bot=1 lets the autopilot play. */
  private readonly debug = (() => {
    const q = new URLSearchParams(location.search);
    const num = (k: string) => {
      const v = Number(q.get(k));
      return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0;
    };
    return { level: num('level'), duel: num('duel'), bot: q.get('bot') === '1' };
  })();

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.save = loadSave();
    this.lastProgress = progressOf(this.save);
    this.quality = this.resolveQuality(this.save.settings.quality);
    this.renderer = new Renderer(canvas, this.quality);
    this.audio.setSfx(this.save.settings.sfx);
    this.audio.setMusic(this.save.settings.music);
    this.ui = new UI(root);
    this.pui = new PilgrimageUI(root);
    this.input = new Input(canvas, () => this.audio.unlock());
    this.input.toGround = (x, y) => this.renderer.groundPoint(x, y);
    this.input.onStroke = (pts) => this.pendingStrokes.push(pts);
    this.input.onBrushChange = (armed) => {
      if (armed) this.audio.play('click');
    };
    this.ui.bind(this.handlers(), this.save);

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' && e.key.toLowerCase() !== 'p') return;
      if (this.mode === 'play' || this.mode === 'intro') this.pause();
      else if (this.mode === 'paused') this.resume();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.mode === 'play' || this.mode === 'intro') this.pause();
        this.audio.suspend();
      } else {
        this.audio.resume();
      }
    });
  }

  start(): void {
    if (this.debug.duel) {
      this.loadLevel(this.debug.duel, false, true);
    } else if (this.debug.level) {
      this.loadLevel(this.debug.level, false);
    } else {
      this.loadLevel(this.save.level, true);
      this.ui.showMenu(getLevel(this.save.level).name);
    }
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  /** The level to play next: the saved one, or the one forced by ?level=N. */
  private get levelToPlay(): number {
    return this.debug.level || this.save.level;
  }

  private resolveQuality(q: QualitySetting): Quality {
    if (q !== 'auto') return q;
    const nav = navigator as Navigator & { deviceMemory?: number };
    const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 3;
    return weak ? 'low' : 'high';
  }

  private persist(): void {
    writeSave(this.save);
    const now = progressOf(this.save);
    const fresh = newMilestones(this.lastProgress, now);
    this.lastProgress = now;
    if (fresh.length > 0) {
      const it = fresh[0];
      this.ui.banner('Armory unlock!', `${it.name}${fresh.length > 1 ? ` and ${fresh.length - 1} more` : ''} · claim it in the Armory`, 'gold');
      this.audio.play('unlock');
    }
  }

  // ---------------------------------------------------------------------------
  // Armory

  private openArmory(): void {
    this.showroom ??= new Showroom();
    this.armoryOn = true;
    this.renderer.view = { scene: this.showroom.scene, camera: this.showroom.camera };
    this.audio.stopMusic();
    this.ui.showArmory();
  }

  private closeArmory(): void {
    this.armoryOn = false;
    this.renderer.view = null;
    this.toMenu();
  }

  /** The look to show for an item being tried on: the item itself plus what you're wearing. */
  private tryOn(kind: ItemKind, id: string): { hero: string; band: number } {
    return { hero: kind === 'hero' ? id : this.save.hero, band: sashColor(kind === 'sash' ? id : this.save.band) };
  }

  private armoryAct(kind: ItemKind, id: string): void {
    const item = findItem(kind, id);
    const res = act(this.save, kind, id);
    if (!item || res === 'none' || res === 'locked' || res === 'poor') {
      this.audio.play('bonk');
      return;
    }
    if (res === 'bought' || res === 'claimed') {
      this.audio.play('unlock');
      this.showroom?.celebrate();
      this.buzz(40);
      this.ui.banner(item.name, res === 'claimed' ? 'Claimed and equipped!' : 'Yours, and equipped!', 'gold');
    } else this.audio.play('equip');
    this.persist();
    this.ui.coinsChanged();
    this.ui.refreshArmory(kind !== 'launcher');
  }

  /** "You can buy X now" or "X in N more coins", for the results screen. */
  private nudge(coinsAfter: number): string | undefined {
    const next = nextPurchase({ ...this.save, coins: coinsAfter });
    if (!next) return undefined;
    const n = (v: number) => v.toLocaleString('en-US');
    return next.affordable ? `Armory: ${next.item.name} is yours for ${n(next.cost)} coins` : `Armory: ${next.item.name} in ${n(next.cost - coinsAfter)} more coins`;
  }

  // ---------------------------------------------------------------------------
  // Levels

  private loadLevel(n: number, demo: boolean, duel = false): void {
    const lv = duel ? generateDuel(n) : getLevel(n);
    this.loadDef(lv, demo, { duel, n, node: null });
  }

  /** Load any level definition. `extra` carries Pilgrimage blessings and hearts. */
  private loadDef(lv: LevelDef, demo: boolean, current: Game['current'], extra: { mods?: Partial<Mods>; startHearts?: number } = {}): void {
    this.view?.dispose();
    this.pui.hide();
    const { duel, n } = current;
    this.current = current;
    const lk = look(this.save);
    this.audio.setVoice(launcherModel(lk.launcher).voice);
    // The daily challenge is identical for everyone: fixed seed and fixed upgrades.
    const seed = current.daily ? seedFrom(`daily-world-${current.daily}`) : (Math.random() * 1e9) | 0;
    const loadout = current.daily ? loadoutFor(typicalUpgradesAt(20)) : loadoutFor(this.save.upgrades);
    const playerCap = this.quality === 'low' ? 420 : RULES.playerCap;
    this.world = new World(lv, { seed, loadout, playerCap, mods: extra.mods, startHearts: extra.startHearts });
    // Record the attempt, and race the stored best run if there is one.
    const key = demo || current.node ? null : current.daily ? `daily-${current.daily}` : duel ? `D${n}` : `L${lv.id}`;
    this.recorder = key ? new Recorder(key, seed, loadout, extra.mods, extra.startHearts, playerCap) : null;
    const best = key ? loadGhosts()[key] : undefined;
    this.ghost = best
      ? {
          world: new World(lv, { seed: best.seed, loadout: best.loadout, mods: best.mods, startHearts: best.startHearts, playerCap: best.playerCap }),
          play: new Playback(best),
          announced: false,
        }
      : null;
    this.view = new LevelView(this.renderer, this.world, { quality: this.quality, hero: lk.hero, launcher: lk.launcher, band: lk.band });
    this.input.reset(0);
    this.acc = 0;
    this.liveCoins = 0;
    this.won = false;
    if (demo || this.debug.bot) {
      this.bot = new Bot(demo ? 0.85 : 1, n);
    }
    if (demo) {
      this.mode = 'menu';
      this.input.enabled = false;
    } else {
      if (!this.debug.bot) this.bot = null;
      this.mode = 'intro';
      this.input.enabled = false;
      this.view.startIntro();
      this.ui.showHud(!duel && !current.daily && !current.node && n === 1 && this.save.stats.wins === 0);
      if (current.node) this.ui.banner(lv.boss ? 'Final battle' : 'Battle', lv.name, lv.boss ? 'red' : '');
      else if (duel) this.ui.banner('Rival duel', `Rank ${n} · ${lv.name}`, 'red');
      else this.ui.banner(`Level ${n}`, lv.boss ? `Boss · ${lv.name}` : lv.name, lv.boss ? 'red' : '');
      this.audio.startMusic(duel ? n * 61 + 7 : n * 97 + 13);
      const present = foesIn(lv);
      this.pendingFoe = FOES.find((f) => present.has(f.id) && !this.save.seenFoes.includes(f.id)) ?? null;
    }
  }

  private play(): void {
    this.audio.unlock();
    this.loadLevel(this.levelToPlay, false);
  }

  /** Play any unlocked campaign level (from the Journey map). */
  private playLevel(n: number): void {
    this.audio.unlock();
    this.loadLevel(Math.max(1, Math.min(n, this.save.level)), false);
  }

  private playDuel(): void {
    this.audio.unlock();
    this.loadLevel(this.debug.duel || this.save.duelRank, false, true);
  }

  // ---------------------------------------------------------------------------
  // Pilgrimage

  private openRun(): void {
    this.audio.unlock();
    const s = this.save;
    if (!s.run) {
      s.run = newRun((Math.random() * 1e9) | 0, s.stats.runs, s.level);
      s.stats.runs++;
      this.persist();
    }
    this.showRunMap();
  }

  private showRunMap(): void {
    const run = this.save.run;
    if (!run) return this.toMenu();
    this.ui.hideScreens();
    this.ui.hideHud();
    this.pui.showMap(
      run,
      (id) => this.pickNode(id),
      () => {
        this.pui.hide();
        this.ui.showMenu();
      },
      () => {
        run.status = 'lost';
        this.endRun();
      },
    );
  }

  private pickNode(id: string): void {
    const run = this.save.run;
    if (!run || !enter(run, id)) return;
    this.persist();
    const node = nodeById(run, id)!;
    this.audio.play('click');
    if (node.kind === 'battle' || node.kind === 'elite' || node.kind === 'boss') {
      this.loadDef(levelFor(run, node), false, { duel: false, n: node.row + 1, node: id }, { mods: runMods(run), startHearts: run.hearts });
      return;
    }
    if (node.kind === 'shrine') {
      this.pui.showShrine(
        run,
        () => {
          heal(run, 2);
          this.audio.play('coin');
          this.persist();
          this.showRunMap();
        },
        () => this.offerBlessings(node, 'The shrine answers'),
      );
    } else if (node.kind === 'shop') {
      const items = shopItems(run, node);
      const bought = new Set<number>();
      const show = () =>
        this.pui.showShop(
          run,
          items,
          (i) => {
            if (!bought.has(i) && buy(run, items[i])) {
              bought.add(i);
              this.audio.play('coin');
              this.persist();
            }
            show();
          },
          () => this.showRunMap(),
          bought,
        );
      show();
    } else {
      const ev = mysteryFor(run, node);
      this.pui.showMystery(
        run,
        ev,
        (i) => {
          ev.options[i].apply(run);
          this.persist();
          return ev.options[i].outcome;
        },
        () => this.showRunMap(),
      );
    }
  }

  private offerBlessings(node: RunNode, title: string): void {
    const run = this.save.run!;
    const options = blessingChoices(run, `${node.id}-${run.blessings.length}`, node.kind === 'elite' || node.kind === 'shrine');
    this.pui.showBlessings(run, title, options, (id) => {
      addBlessing(run, id);
      this.audio.play('seal');
      this.persist();
      this.showRunMap();
    });
  }

  private finishPilgrimBattle(w: World): void {
    const run = this.save.run;
    const node = run && this.current.node ? nodeById(run, this.current.node) : undefined;
    if (!run || !node) return this.toMenu();
    // Run coins are a quarter of kill coins: they buy blessings in shops and pay out at the end.
    const coins = killCoins(w.stats.oniKills, w.stats.bruteKills, w.stats.eliteKills);
    const heartsBefore = run.hearts;
    battleDone(run, node, this.won, w.hearts, coins);
    this.save.stats.launched += w.stats.fired;
    this.persist();
    this.mode = 'result';
    this.ui.hideHud();
    if (run.status !== 'active') return this.endRun();
    this.pui.showBattleWon(run, coins, Math.max(0, heartsBefore - run.hearts), () =>
      this.offerBlessings(node, node.kind === 'elite' ? 'Elite reward' : 'Blessing'),
    );
  }

  private endRun(): void {
    const s = this.save;
    const run = s.run;
    if (!run) return this.toMenu();
    const reward = runReward(run);
    s.coins += reward;
    if (run.status === 'won') s.stats.runsWon++;
    s.run = null;
    this.persist();
    this.ui.coinsChanged();
    this.audio.play(run.status === 'won' ? 'win' : 'lose');
    this.pui.showRunEnd(run, reward, () => this.toMenu());
  }

  private playDaily(): void {
    this.audio.unlock();
    const date = todayKey();
    this.loadDef(generateDaily(date), false, { duel: false, n: 1, node: null, daily: date });
  }

  /** After a result: the next thing to play (the following campaign level, next duel...). */
  private next(): void {
    if (this.current.node) this.showRunMap();
    else if (this.current.daily) this.toMenu();
    else if (this.current.duel) this.playDuel();
    else if (this.debug.level) this.play();
    else this.playLevel(this.won ? Math.min(this.current.n + 1, this.save.level) : this.current.n);
  }

  /** Replay whatever was just played (campaign level or duel). */
  private again(): void {
    if (this.current.node) this.showRunMap();
    else if (this.current.daily) this.toMenu();
    else if (!this.current.duel && !this.debug.level) this.playLevel(this.current.n);
    else if (this.current.duel) this.playDuel();
    else this.play();
  }

  private pause(): void {
    if (this.mode !== 'play' && this.mode !== 'intro') return;
    this.mode = 'paused';
    this.input.release();
    this.input.enabled = false;
    this.ui.showPause(this.current.node ? { restart: false, quitLabel: 'Retreat (ends the pilgrimage)' } : undefined);
  }

  private resume(): void {
    if (this.mode !== 'paused') return;
    this.ui.hideScreens();
    this.mode = this.view?.introActive ? 'intro' : 'play';
    this.input.enabled = this.mode === 'play';
    this.last = performance.now();
  }

  private toMenu(): void {
    this.audio.stopMusic();
    this.loadLevel(this.save.level, true);
    this.ui.showMenu(getLevel(this.save.level).name);
  }

  // ---------------------------------------------------------------------------
  // Loop

  private readonly frame = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.armoryOn && this.showroom) {
      this.showroom.update(dt);
      const { w: W, h: H } = this.renderer.size;
      this.showroom.frame(W, H, this.ui.armoryFree(W, H));
      this.renderer.render();
      requestAnimationFrame(this.frame);
      return;
    }
    const w = this.world;
    const view = this.view;

    if (w && view) {
      if (this.mode === 'intro' && !view.introActive) {
        this.mode = 'play';
        this.input.enabled = true;
        if (this.pendingFoe) {
          // Introduce a foe the player hasn't met yet.
          this.ui.banner(this.pendingFoe.name, this.pendingFoe.tip, this.pendingFoe.id === 'rival' ? 'red' : 'gold');
          this.save.seenFoes.push(this.pendingFoe.id);
          if (!this.debug.level && !this.debug.duel) this.persist();
          this.pendingFoe = null;
        }
      }
      const simulate = this.mode === 'play' || this.mode === 'menu' || this.mode === 'ending';
      if (simulate) {
        this.input.update(dt);
        if (this.mode === 'play' && !this.bot) {
          w.setInput(this.input.targetX, this.input.firing);
          if (this.input.touched) this.ui.hideHint();
        } else if ((this.mode === 'menu' || this.mode === 'play') && this.bot) {
          const b = this.bot.decide(w);
          w.setInput(b.x, b.firing);
        } else {
          w.setInput(w.launcher.x, false);
        }
        // Slow motion when a fortress falls: the sim runs at 30% for a moment.
        let simDt = dt;
        if (this.slowmo > 0) {
          this.slowmo -= dt;
          simDt = dt * 0.3;
        }
        this.acc += simDt;
        let steps = 0;
        while (this.acc >= DT && steps < MAX_STEPS_PER_FRAME) {
          for (const pts of this.pendingStrokes) {
            this.recorder?.stroke(pts);
            w.paint(pts);
          }
          this.pendingStrokes.length = 0;
          if (this.recorder && (w.state === 'playing' || w.state === 'advancing')) this.recorder.step(w);
          w.step(DT);
          if (this.ghost && !this.ghost.play.done && this.mode !== 'menu') {
            this.ghost.play.step(this.ghost.world);
            this.ghost.world.events.length = 0;
          }
          this.acc -= DT;
          steps++;
          this.drain(w, view);
        }
        if (steps === MAX_STEPS_PER_FRAME) this.acc = 0;
      }
      view.update(this.mode === 'paused' || this.mode === 'result' ? dt * 0.25 : this.slowmo > 0 ? dt * 0.3 : dt);
      view.ink.setPreview(this.input.painting);
      view.setGhost(this.ghost && this.mode !== 'menu' ? this.ghost.world.launcher.x : null);
      if (this.ghost && (this.mode === 'play' || this.mode === 'ending')) {
        const g = this.ghost.world;
        this.ui.race(progress(w), progress(g));
        if (!this.ghost.announced && g.state === 'won' && w.state !== 'won') {
          this.ghost.announced = true;
          const p = this.renderer.project(g.launcher.x, 2.5, -w.launcher.z);
          if (p) this.ui.floatText(p.x, p.y, `Ghost finished: ${g.time.toFixed(1)}s`, '');
        }
      } else this.ui.race(0, null);
      this.ui.inkMeter(w.ink / 100, this.input.brushArmed, this.mode === 'play' || this.mode === 'intro');
      if (this.mode === 'play' || this.mode === 'ending') {
        this.updateCounters(w, now);
        const chips: string[] = [];
        if (w.boosts.rate > 0) chips.push(`War drum ${Math.ceil(w.boosts.rate)}s`);
        if (w.boosts.twins > 0) chips.push(`Twins ×${w.boosts.twins}`);
        if (w.boosts.rivalRate > 0) chips.push(`Rival drum ${Math.ceil(w.boosts.rivalRate)}s`);
        this.ui.boosts(chips);
      }
      else this.ui.hideCounters();

      if (this.mode === 'play' || this.mode === 'ending' || this.mode === 'intro') {
        const label = this.current.node ? `Trial ${this.current.n}/8` : this.current.daily ? 'Daily challenge' : this.current.duel ? `Duel · Rank ${this.current.n}` : `Level ${w.level.id}`;
        this.ui.updateHud(label, w.stage, w.level.stages.length, w.hearts, w.maxHearts, w.meter / w.meterMax, this.save.coins + Math.floor(this.liveCoins));
      }
      if (this.mode === 'ending') {
        this.endTimer -= dt;
        if (this.endTimer <= 0) this.finish();
      }
      if (this.mode === 'menu' && (w.state === 'won' || w.state === 'lost')) {
        this.demoRestart += dt;
        if (this.demoRestart > 2.5) {
          this.demoRestart = 0;
          this.loadLevel(this.save.level, true);
        }
      }
      if (this.mode === 'play') this.watchPerformance(dt);
    }
    this.renderer.render();
    requestAnimationFrame(this.frame);
  };

  /** Drop to low quality if the device can't keep up (only when quality is on Auto). */
  private watchPerformance(dt: number): void {
    if (this.save.settings.quality !== 'auto' || this.quality === 'low') return;
    const p = this.perf;
    p.frames++;
    p.time += dt;
    if (p.time < 2) return;
    const avg = p.time / p.frames;
    p.slowWindows = avg > 1 / 38 ? p.slowWindows + 1 : 0;
    p.frames = 0;
    p.time = 0;
    if (p.slowWindows >= 2) {
      this.quality = 'low';
      this.renderer.setQuality('low');
      if (this.world) this.world.playerCap = 420;
    }
  }

  private drain(w: World, view: LevelView): void {
    for (const e of w.events) {
      view.onEvent(e);
      if (this.mode !== 'menu') this.react(e, w);
    }
    w.events.length = 0;
  }

  /** Sound, HUD and haptics for an event (not in the menu demo). */
  private react(e: SimEvent, w: World): void {
    const a = this.audio;
    switch (e.t) {
      case 'fire':
        a.play('fire');
        break;
      case 'grandmaster':
        a.play('gong');
        this.ui.banner('Grandmaster!', '', 'gold');
        this.buzz(40);
        break;
      case 'death':
        if (e.cause === 'combat' || e.cause === 'obstacle') {
          if (e.kind === Kind.Oni) {
            a.play('bonk');
            this.liveCoins += BOUNTY.oni;
          } else if (e.kind === Kind.Brute) {
            a.play('bruteDown');
            this.liveCoins += BOUNTY.brute;
            this.buzz(30);
          } else if (e.kind === Kind.Ninja || e.kind === Kind.Grandmaster) a.play('pop');
          else {
            a.play('bonk');
            this.liveCoins += BOUNTY.elite;
          }
        }
        break;
      case 'gate':
        if (e.team === Team.Player && e.added > 0) {
          const pop = this.gatePops.get(e.gate);
          if (pop) pop.n += e.added;
          else {
            const g = w.gates[e.gate];
            this.gatePops.set(e.gate, { n: e.added, t: performance.now(), x: g.x, z: g.z });
          }
        }
        if (e.team === Team.Enemy) a.play('gateEnemy');
        else if (e.op === 'add') a.play('gateAdd');
        else a.play('gate', Math.min(5, e.v - 2));
        break;
      case 'arrow':
        a.play('arrow');
        break;
      case 'element':
        a.play('seal');
        break;
      case 'splash':
        a.play('burn');
        break;
      case 'freeze':
        a.play('ice');
        break;
      case 'chain':
        a.play('zap');
        break;
      case 'blast':
        a.play('blast');
        this.buzz(50);
        break;
      case 'rivalFire':
        a.play('rivalFire');
        break;
      case 'warlord':
        a.play('warlord');
        this.ui.banner('Warlord!', 'The rival sends its champion', 'red');
        break;
      case 'curse':
        a.play('curse');
        break;
      case 'gateSpent':
        a.play('spent');
        break;
      case 'fortressHit':
        a.play('hit');
        break;
      case 'fortressDestroyed':
        this.slowmo = 0.8;
        a.play('boom');
        this.buzz(90);
        if (e.stage < w.level.stages.length - 1) this.ui.banner('Fortress down!', 'Advance!', 'gold');
        break;
      case 'breach': {
        a.play('breach');
        this.ui.flash();
        this.buzz(140);
        const p = this.renderer.project(e.x, 1.2, -e.z);
        if (p) this.ui.floatText(p.x, p.y, `−${e.dmg} ♥`, 'red');
        break;
      }
      case 'shrine': {
        const what = { drum: 'Fire rate ×1.6', lantern: '+1 heart', sage: 'Grandmaster ready', mirror: 'Next 30 shots twin' }[e.kind];
        const theirs = { drum: 'Their fire rate ×1.6', lantern: 'Fortress repaired', sage: 'Warlord incoming', mirror: 'They fire twins' }[e.kind];
        if (e.team === Team.Player) {
          a.play('seal');
          a.play('coin');
          this.ui.banner('Shrine taken!', what, 'gold');
        } else {
          a.play('curse');
          this.ui.banner('Shrine lost!', theirs, 'red');
        }
        break;
      }
      case 'bossWarn':
        if (e.kind === 'slam') a.play('rush');
        else if (e.kind === 'sweep') a.play('warlord');
        else a.play('curse');
        break;
      case 'bossStrike':
        if (e.kind === 'slam') {
          a.play('boom');
          this.buzz(80);
        } else if (e.kind === 'sweep') a.play('burn');
        else if (e.kind === 'wall') a.play('hit');
        else {
          a.play('seal');
          this.ui.banner('Gates shuffled!', '', 'red');
        }
        break;
      case 'bossPhase':
        a.play('warlord');
        this.ui.banner('Phase 2!', 'The boss is enraged', 'red');
        break;
      case 'stroke':
        a.play('seal');
        break;
      case 'stun': {
        const p = this.renderer.project(e.x, 2, -w.launcher.z);
        if (p) this.ui.floatText(p.x, p.y, 'Stunned!', 'red');
        break;
      }
      case 'lastStand':
        a.play('rush');
        this.ui.banner('Last stand!', 'The fortress throws everything at you', 'red');
        break;
      case 'rush':
        a.play('rush');
        this.ui.banner('Oni rush!', '', 'red');
        break;
      case 'stageStart':
        if (w.level.stages[e.stage].rival) this.ui.banner('Rival clan!', 'Their oni use the red-banded gates too', 'red');
        else this.ui.banner(`Stage ${e.stage + 1}`, `of ${w.level.stages.length}`);
        break;
      case 'won':
        this.won = true;
        a.play('win');
        this.mode = 'ending';
        this.endTimer = 2;
        this.input.enabled = false;
        this.input.release();
        this.ui.banner('Victory!', '', 'gold');
        break;
      case 'lost':
        this.won = false;
        a.play('lose');
        this.mode = 'ending';
        this.endTimer = 1.6;
        this.input.enabled = false;
        this.input.release();
        break;
    }
  }

  private buzz(ms: number): void {
    if (!this.save.settings.haptics || !this.input.touched) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // not supported
    }
  }

  /** Crowd numbers over the player's crowd and (on rival stages) the rival horde, plus gate pops. */
  private updateCounters(w: World, now: number): void {
    let px = 0;
    let pz = 0;
    let pn = 0;
    let ex = 0;
    let ez = 0;
    let en = 0;
    for (const u of w.units) {
      if (u.team === Team.Player) {
        px += u.x;
        pz += u.z;
        pn++;
      } else {
        ex += u.x;
        ez += u.z;
        en++;
      }
    }
    const r = this.renderer;
    this.ui.counter('crowd', pn > 1 ? r.project(px / pn, 1.6, -pz / pn) : null, w.playerCount);
    const showHorde = !!w.stageDef.rival && en > 4;
    this.ui.counter('horde', showHorde ? r.project(ex / en, 1.6, -ez / en) : null, w.enemyCount);
    for (const [gate, p] of this.gatePops) {
      if (now - p.t < 400) continue;
      const at = r.project(p.x, 2.7, -p.z);
      if (at) this.ui.floatText(at.x, at.y, `+${p.n}`, 'gold');
      this.gatePops.delete(gate);
    }
  }

  private finish(): void {
    const w = this.world;
    if (!w) return;
    if (this.current.node) return this.finishPilgrimBattle(w);
    const s = this.save;
    const level = w.level.id;
    const duel = this.current.duel;
    const daily = this.current.daily;
    // Keep this run as the level's ghost if it's your fastest win.
    const newBest = this.won && this.recorder ? offerGhost(this.recorder.finish(w.time, true)) : false;
    this.recorder = null;
    const kills = killCoins(w.stats.oniKills, w.stats.bruteKills, w.stats.eliteKills);
    const firstDailyWin = !!daily && this.won && !s.daily[daily];
    // Replaying a level you've already beaten (from the Journey map) pays half.
    const replay = !daily && !duel && level < s.level;
    const reward = this.won ? (daily ? (firstDailyWin ? DAILY_REWARD : 0) : duel ? duelReward(this.current.n) : Math.round(levelReward(level) * (replay ? 0.5 : 1))) : 0;
    const bonus = coinBonus(s.upgrades);
    // Stars: win, no hearts lost, under par. Each star earned for the first time pays 20 coins.
    const stars = starsFor(w.level, this.won, w.maxHearts - w.hearts, w.time);
    const key = daily ? `daily-${daily}` : duel ? `D${this.current.n}` : `L${level}`;
    const before = daily ? (s.daily[daily]?.stars ?? 0) : (s.stars[key] ?? 0);
    const starCoins = Math.max(0, stars.count - before) * 20;
    if (daily) {
      const prev = s.daily[daily];
      if (this.won) s.daily[daily] = { best: Math.min(prev?.best ?? Infinity, Math.round(w.time * 10) / 10), stars: Math.max(prev?.stars ?? 0, stars.count) };
    } else if (stars.count > before) s.stars[key] = stars.count;
    const total = Math.round((reward + kills) * bonus) + starCoins;
    this.lastResult.total = total;
    s.stats.launched += w.stats.fired;
    s.stats.oni += w.stats.oniKills + w.stats.bruteKills + w.stats.eliteKills;
    if (this.won && duel) s.stats.duelWins++;
    else if (this.won) s.stats.wins++;
    else {
      s.stats.losses++;
      // Kill coins are kept even on a loss, so a stuck player can still upgrade.
      s.coins += total;
    }
    if (!this.debug.level && !this.debug.duel) this.persist();
    this.mode = 'result';
    this.ui.showResult({
      won: this.won,
      title: daily ? `Daily · ${daily}` : duel ? `Duel · Rank ${this.current.n}` : `Level ${level}`,
      duel,
      newBest,
      daily: daily
        ? {
            date: daily,
            best: s.daily[daily]?.best ?? 0,
            share: `Torii Rush daily ${daily}: ${'★'.repeat(stars.count)}${'☆'.repeat(3 - stars.count)} ${this.won ? `${w.time.toFixed(1)}s` : 'not yet beaten'}`,
          }
        : undefined,
      stars,
      par: parTime(w.level),
      starCoins,
      level,
      reward,
      kills,
      bonusPct: Math.round((bonus - 1) * 100),
      total,
      stats: { launched: w.stats.fired, peak: w.stats.peakCrowd, oni: w.stats.oniKills + w.stats.bruteKills + w.stats.eliteKills, time: w.time },
      nudge: this.nudge(s.coins + (this.won ? total : 0)),
    });
    this.ui.coinsChanged();
  }

  // ---------------------------------------------------------------------------
  // UI handlers

  private handlers() {
    return {
      play: () => this.play(),
      duel: () => this.playDuel(),
      daily: () => this.playDaily(),
      pilgrimage: () => this.openRun(),
      brush: () => {
        if (this.mode === 'play') this.input.setBrush(!this.input.brushArmed);
      },
      pause: () => this.pause(),
      resume: () => this.resume(),
      restart: () => this.again(),
      quit: () => {
        // Retreating from a Pilgrimage battle ends the run.
        if (this.current.node && this.save.run && (this.mode === 'paused' || this.mode === 'play')) {
          this.save.run.status = 'lost';
          this.ui.hideScreens();
          this.endRun();
          return;
        }
        this.toMenu();
      },
      next: () => this.next(),
      journey: (n: number) => this.playLevel(n),
      retry: () => this.again(),
      claim: (mult: number) => {
        if (this.debug.level || this.debug.duel) {
          if (this.current.duel) this.debug.duel += 1;
          else this.debug.level += 1;
          return;
        }
        this.save.coins += this.lastResult.total * mult;
        if (this.current.duel) this.save.duelRank += 1;
        else if (!this.current.daily) this.save.level = Math.max(this.save.level, this.current.n + 1);
        this.persist();
        this.audio.play('coin');
        window.setTimeout(() => this.audio.play('coin'), 120);
        this.ui.coinsChanged();
      },
      buyUpgrade: (id: UpgradeId) => {
        const def = UPGRADES.find((u) => u.id === id);
        if (!def) return;
        const lv = this.save.upgrades[id];
        const cost = upgradeCost(def, lv);
        if (lv >= def.max || cost > this.save.coins) return;
        this.save.coins -= cost;
        this.save.upgrades[id] = lv + 1;
        this.persist();
        this.audio.play('coin');
        this.ui.coinsChanged();
        this.ui.refreshSheet();
      },
      armory: () => this.openArmory(),
      armoryClose: () => this.closeArmory(),
      armoryPreview: (kind: ItemKind, id: string) => this.showroom?.show(kind, id, this.tryOn(kind, id)),
      armoryAct: (kind: ItemKind, id: string) => this.armoryAct(kind, id),
      armoryThumbs: (kind: ItemKind) => {
        if (!this.showroom) return {};
        const items = itemsOf(kind);
        const lk = { hero: this.save.hero, band: sashColor(this.save.band) };
        const urls = this.showroom.thumbnails(
          this.renderer.gl,
          items.map((it) => ({ kind, id: it.id, look: kind === 'sash' ? { hero: lk.hero, band: sashColor(it.id) } : lk })),
        );
        // Paint over the corner the pictures were drawn in, before the browser shows it.
        this.renderer.render();
        return Object.fromEntries(items.map((it, i) => [it.id, urls[i]]));
      },
      armoryDrag: (dx: number, active: boolean) => this.showroom?.drag(dx, active),
      armoryTap: () => {
        const v = this.showroom?.fire();
        if (v) this.audio.previewFire(v);
        else this.audio.play('pop');
      },
      setSetting: (key: 'sfx' | 'music' | 'haptics', on: boolean) => {
        this.save.settings[key] = on;
        if (key === 'sfx') this.audio.setSfx(on);
        if (key === 'music') this.audio.setMusic(on);
        if (key === 'haptics' && on) this.buzz(30);
        this.persist();
      },
      setQuality: (q: QualitySetting) => {
        this.save.settings.quality = q;
        this.persist();
        this.quality = this.resolveQuality(q);
        this.renderer.setQuality(this.quality);
        this.perf.slowWindows = 0;
        if (this.mode === 'menu') this.loadLevel(this.save.level, true);
      },
      resetProgress: () => {
        clearSave();
        this.save = defaultSave();
        this.lastProgress = progressOf(this.save);
        this.ui.bind(this.handlers(), this.save);
        this.audio.setSfx(true);
        this.audio.setMusic(true);
        this.toMenu();
      },
      click: () => {
        this.audio.unlock();
        this.audio.play('click');
      },
    };
  }
}
