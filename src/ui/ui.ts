import { hasNews } from '../game/armory';
import type { ItemKind } from '../game/catalog';
import { LANTERN_SLOTS, UPGRADES, upgradeCost, type UpgradeId } from '../game/economy';
import { ArmoryView } from './armoryView';
import type { QualitySetting, SaveData } from '../game/save';
import { APP_VERSION } from '../pwa/pwa';

const esc = (s: string | number) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const ICON = {
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.9 1.3 5.3 3.1 1.4-1.8 3.1-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="#ff4d5e" stroke="#1d2033" stroke-width="1.6"/></svg>',
  torii: '<svg viewBox="0 0 84 64"><path d="M4 10 Q42 2 80 10 L78 17 Q42 10 6 17Z" fill="#1d2033"/><rect x="10" y="16" width="64" height="7" rx="2" fill="#e0442b"/><rect x="14" y="28" width="56" height="6" rx="2" fill="#e0442b"/><rect x="18" y="16" width="8" height="46" rx="3" fill="#e0442b"/><rect x="58" y="16" width="8" height="46" rx="3" fill="#e0442b"/><rect x="38" y="22" width="8" height="8" fill="#e0442b"/></svg>',
  hand: '<svg viewBox="0 0 64 64"><path d="M26 30V12a5 5 0 0110 0v14l12 2.5c3.5.7 5.5 4 4.7 7.4L49 50c-.8 3.4-3.8 6-7.4 6H31c-2.4 0-4.6-1.2-6-3.2L14.5 38a4.6 4.6 0 017-5.8z" fill="#fff" stroke="#1d2033" stroke-width="3" stroke-linejoin="round"/></svg>',
};

const STAR = '<svg class="star" viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z"/></svg>';

function starItem(on: boolean, label: string, i: number): string {
  return `<div class="star-item ${on ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.25}s">${STAR}<span>${esc(label)}</span></div>`;
}

/** Local calendar date, e.g. "2026-12-16" (the daily challenge's key). */
export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface UiHandlers {
  play(): void;
  journey(level: number): void;
  daily(): void;
  pilgrimage(): void;
  brush(): void;
  duel(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  quit(): void;
  next(): void;
  retry(): void;
  claim(multiplier: number): void;
  buyUpgrade(id: UpgradeId): void;
  armory(): void;
  armoryClose(): void;
  armoryPreview(kind: ItemKind, id: string): void;
  armoryAct(kind: ItemKind, id: string): void;
  armoryThumbs(kind: ItemKind): Record<string, string>;
  armoryDrag(dx: number, active: boolean): void;
  armoryTap(): void;
  setSetting(key: 'sfx' | 'music' | 'haptics', on: boolean): void;
  setQuality(q: QualitySetting): void;
  resetProgress(): void;
  click(): void;
}

export interface ResultInfo {
  won: boolean;
  /** Daily challenge: date, best time and the text the Copy button shares. */
  daily?: { date: string; best: number; share: string };
  /** This run set a new best time (it's now your ghost). */
  newBest?: boolean;
  stars: { won: boolean; flawless: boolean; fast: boolean; count: number };
  par: number;
  /** Coins for stars earned for the first time. */
  starCoins: number;
  /** Heading, e.g. "Level 7" or "Duel · Rank 3". */
  title: string;
  duel: boolean;
  level: number;
  reward: number;
  kills: number;
  bonusPct: number;
  total: number;
  stats: { launched: number; peak: number; oni: number; time: number };
  /** One line about the Armory: what you can buy now, or how close the next item is. */
  nudge?: string;
}

type Screen = 'menu' | 'result' | 'shop' | 'journey' | 'armory' | 'settings' | 'pause' | 'confirm';

export class UI {
  readonly root: HTMLElement;
  private readonly $: Record<string, HTMLElement> = {};
  private h!: UiHandlers;
  private save!: SaveData;
  private needleRaf = 0;
  private needlePos = 0;
  private claimed = false;
  private returnTo: Screen | null = null;
  private lastHud = '';
  private shownCoins = 0;
  private menuLevelName = '';
  private armoryView!: ArmoryView;

  constructor(root: HTMLElement) {
    this.root = root;
    root.insertAdjacentHTML(
      'beforeend',
      `
<div id="hud" hidden>
  <div class="hud-top">
    <button class="icon-btn" id="pause-btn" aria-label="Pause">${ICON.pause}</button>
    <div class="hud-center"><div class="hud-level" id="hud-level"></div><div class="stage-dots" id="hud-stages"></div><div class="hearts" id="hud-hearts"></div><div class="boosts" id="hud-boosts"></div><div class="race" id="race" hidden><span>You</span><i><b id="race-you"></b></i><span>Ghost</span><i><b id="race-ghost"></b></i></div></div>
    <div class="coin-pill"><i class="coin"></i><span id="hud-coins">0</span></div>
  </div>
  <button class="brush-btn" id="brush-btn" aria-label="Ink brush (B)"><svg viewBox="0 0 24 24"><path d="M14.5 3.5l6 6-8.7 8.7a3 3 0 01-2.1.9H6.5l-.1-3.2a3 3 0 01.9-2.1z" fill="#fff" stroke="#1d2033" stroke-width="1.6"/><path d="M6.4 16.9c-1.6.2-2.9 1.5-2.9 3.6 2.1 0 3.4-1.3 3.6-2.9z" fill="#1e1b4b"/></svg><i id="ink-fill"></i></button>
  <div class="hud-bottom"><div class="meter" id="meter"><div class="meter-fill" id="meter-fill"></div><span class="meter-label" id="meter-label">GRANDMASTER</span></div></div>
  <div class="hint" id="hint" hidden>${ICON.hand}<span>Hold to launch<br>Drag to aim</span></div>
</div>
<div id="crowd" hidden><b>0</b></div>
<div id="horde" hidden><b>0</b></div>
<div id="floaters"></div>
<div id="flash"></div>
<div id="banner"></div>
<div class="screen" id="menu" hidden></div>
<div class="screen dim" id="result" hidden></div>
<div class="screen dim sheet" id="shop" hidden></div>
<div class="screen dim sheet" id="journey" hidden></div>
<div class="screen armory" id="armory" hidden></div>
<div class="screen dim sheet" id="settings" hidden></div>
<div class="screen dim" id="pause" hidden></div>
<div class="screen dim" id="confirm" hidden></div>`,
    );
    for (const id of ['race', 'race-you', 'race-ghost', 'brush-btn', 'ink-fill', 'crowd', 'horde', 'hud', 'hud-level', 'hud-stages', 'hud-hearts', 'hud-boosts', 'hud-coins', 'meter', 'meter-fill', 'meter-label', 'hint', 'floaters', 'flash', 'banner', 'menu', 'result', 'shop', 'journey', 'armory', 'settings', 'pause', 'confirm', 'pause-btn']) {
      this.$[id] = root.querySelector(`#${id}`) as HTMLElement;
    }
    this.$['pause-btn'].addEventListener('click', () => this.h.pause());
    this.$['brush-btn'].addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.h.brush();
    });
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b && b.id !== 'pause-btn') this.h.click();
    });
  }

  bind(h: UiHandlers, save: SaveData): void {
    this.h = h;
    this.save = save;
    this.shownCoins = save.coins;
    this.armoryView ??= new ArmoryView(this.$.armory, {
      preview: (k, id) => this.h.armoryPreview(k, id),
      act: (k, id) => this.h.armoryAct(k, id),
      thumbs: (k) => this.h.armoryThumbs(k),
      drag: (dx, active) => this.h.armoryDrag(dx, active),
      tap: () => this.h.armoryTap(),
      close: () => this.h.armoryClose(),
    });
  }

  // ---------------------------------------------------------------------------
  // Armory

  showArmory(): void {
    this.$.hud.hidden = true;
    this.hideCounters();
    this.armoryView.open(this.save);
    this.show('armory');
  }

  refreshArmory(thumbsStale = false): void {
    if (thumbsStale) this.armoryView.invalidateThumbs();
    if (!this.$.armory.hidden) this.armoryView.render();
  }

  /** Where the showroom can be seen: below the top bar, and above (portrait) or left of (landscape) the sheet. */
  armoryFree(width: number, height: number): { x: number; y: number; w: number; h: number } {
    const top = this.armoryView.topHeight();
    const r = this.armoryView.sheetRect();
    if (!r) return { x: 0, y: top, w: width, h: height - top };
    const side = r.left > width * 0.35 && r.top < height * 0.3;
    return side ? { x: 0, y: top, w: r.left, h: height - top } : { x: 0, y: top, w: width, h: Math.max(80, r.top - top) };
  }


  private show(screen: Screen | null): void {
    for (const s of ['menu', 'result', 'shop', 'journey', 'armory', 'settings', 'pause', 'confirm'] as Screen[]) this.$[s].hidden = s !== screen;
  }

  hideScreens(): void {
    this.show(null);
  }

  // ---------------------------------------------------------------------------
  // Menu

  showMenu(levelName = this.menuLevelName): void {
    this.menuLevelName = levelName;
    this.$.hud.hidden = true;
    this.hideCounters();
    const s = this.save;
    this.$.menu.innerHTML = `
      <div class="menu-top">
        <div class="pills"><div class="coin-pill"><i class="coin"></i><span>${esc(s.coins)}</span></div>
        <div class="coin-pill star-pill">${STAR}<span>${esc(Object.values(s.stars).reduce((a, b) => a + b, 0))}</span></div></div>
        <button class="icon-btn" data-a="settings" aria-label="Settings">${ICON.gear}</button>
      </div>
      <div class="title">${ICON.torii}<h1>TORII<br>RUSH</h1><p>Launch ninjas. Multiply. Storm the oni fortress.</p></div>
      <div class="menu-bottom">
        <button class="level-chip" data-a="journey">Level <b>${esc(s.level)}</b> · ${esc(levelName)} <span class="chev">Journey ›</span></button>
        <button class="btn big" data-a="play">Play</button>
        <div class="menu-row">
          <button class="btn duel pilgrim-btn" data-a="pilgrimage">${s.run ? 'Continue pilgrimage' : 'Pilgrimage'}</button>
          <button class="btn duel" data-a="duel">Rival duel · ${esc(s.duelRank)}</button>
        </div>
        <div class="menu-row three">
          <button class="btn alt" data-a="shop">Dojo</button>
          <button class="btn alt" data-a="daily">Daily${s.daily[todayKey()] ? ' ✓' : ''}</button>
          <button class="btn alt" data-a="armory">Armory${hasNews(s) ? '<i class="dot" aria-label="new"></i>' : ''}</button>
        </div>
        <div class="foot-hint">Hold to launch · drag to aim</div>
      </div>`;
    this.wire(this.$.menu, {
      play: () => this.h.play(),
      journey: () => this.showJourney(),
      duel: () => this.h.duel(),
      pilgrimage: () => this.h.pilgrimage(),
      daily: () => this.h.daily(),
      shop: () => this.openSheet('shop', 'menu'),
      armory: () => this.h.armory(),
      settings: () => this.openSheet('settings', 'menu'),
    });
    this.show('menu');
  }

  /** The campaign map: chapters of ten levels with their stars. Tap any unlocked level to play it. */
  showJourney(): void {
    const s = this.save;
    const chapters = Math.max(2, Math.floor((s.level - 1) / 10) + 2);
    const NAMES = ['Spring Valley', 'Summer Coast', 'Maple Road', 'Lantern Night', 'Frozen Pass', 'Bamboo Deep', 'Dragon Ridge', 'Moon Castle'];
    let html = '';
    for (let c = 0; c < chapters; c++) {
      const first = c * 10 + 1;
      const locked = first > s.level;
      const name = NAMES[c % NAMES.length] + (c >= NAMES.length ? ` ${Math.floor(c / NAMES.length) + 1}` : '');
      const got = Array.from({ length: 10 }, (_, i) => s.stars[`L${first + i}`] ?? 0).reduce((a, b) => a + b, 0);
      const cells = Array.from({ length: 10 }, (_, i) => {
        const n = first + i;
        const st = s.stars[`L${n}`] ?? 0;
        const cls = n < s.level ? 'done' : n === s.level ? 'now' : 'locked';
        const starRow = n < s.level ? `<span class="mini-stars">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></span>` : '';
        return `<button class="lv ${cls} ${n % 5 === 0 ? 'boss' : ''}" data-a="lv" data-n="${n}" ${n > s.level ? 'disabled' : ''}><b>${n}</b>${starRow}</button>`;
      }).join('');
      html += `<section class="chapter ${locked ? 'locked' : ''}"><h3>${esc(name)}<span>${esc(got)}/30 ★</span></h3><div class="lv-grid">${cells}</div></section>`;
    }
    this.$.journey.innerHTML = `<div class="panel"><button class="close" data-a="close" aria-label="Close">${ICON.close}</button>
      <h2>Journey</h2><p class="sub" style="text-align:center">Replay any level for stars. Every 5th is a boss.</p>${html}</div>`;
    this.wire(this.$.journey, {
      close: () => this.showMenu(),
      lv: (b) => this.h.journey(Number(b.dataset.n)),
    });
    this.show('journey');
    (this.$.journey.querySelector('.lv.now') as HTMLElement | null)?.scrollIntoView({ block: 'center' });
  }

  private wire(el: HTMLElement, actions: Record<string, (btn: HTMLElement) => void>): void {
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => {
      const fn = actions[b.dataset.a!];
      if (fn) b.addEventListener('click', () => fn(b));
    });
  }

  // ---------------------------------------------------------------------------
  // HUD

  showHud(firstLevel: boolean): void {
    this.hideScreens();
    this.$.hud.hidden = false;
    this.$.hint.hidden = !firstLevel;
    this.lastHud = '';
  }

  hideHint(): void {
    this.$.hint.hidden = true;
  }

  hideHud(): void {
    this.$.hud.hidden = true;
    this.hideCounters();
  }

  updateHud(label: string, stage: number, stages: number, hearts: number, maxHearts: number, meter: number, coins: number): void {
    const key = `${label}|${stage}|${stages}|${hearts}|${maxHearts}|${coins}`;
    if (key !== this.lastHud) {
      this.lastHud = key;
      this.$['hud-level'].textContent = label;
      this.$['hud-hearts'].classList.toggle('many', maxHearts > 5);
      this.$['hud-stages'].innerHTML = stages > 1 ? Array.from({ length: stages }, (_, i) => `<i class="${i < stage ? 'done' : i === stage ? 'now' : ''}"></i>`).join('') : '';
      this.$['hud-hearts'].innerHTML = Array.from({ length: maxHearts }, (_, i) => ICON.heart.replace('<svg', `<svg class="${i < hearts ? '' : 'lost'}"`)).join('');
      this.$['hud-coins'].textContent = String(coins);
    }
    const pct = Math.max(0, Math.min(1, meter));
    this.$['meter-fill'].style.width = `calc(${(pct * 100).toFixed(1)}% - ${(pct * 6).toFixed(1)}px)`;
    this.$.meter.classList.toggle('full', pct >= 0.97);
  }

  /** Number floating over a crowd (player) or the rival horde. */
  counter(which: 'crowd' | 'horde', p: { x: number; y: number } | null, n: number): void {
    const el = this.$[which];
    if (!p || n <= 0) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px) translate(-50%, -100%)`;
    const b = el.firstElementChild as HTMLElement;
    const prev = Number(b.textContent);
    if (prev !== n) {
      b.textContent = String(n);
      if (n > prev + 4) {
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
      }
    }
  }

  /** Progress race against your ghost (0..1 each), or hide with null. */
  race(you: number, ghost: number | null): void {
    const el = this.$.race;
    el.hidden = ghost === null;
    if (ghost === null) return;
    this.$['race-you'].style.width = `${(Math.min(1, you) * 100).toFixed(1)}%`;
    this.$['race-ghost'].style.width = `${(Math.min(1, ghost) * 100).toFixed(1)}%`;
  }

  /** Ink meter on the brush button (0..1) and whether the brush is armed. */
  inkMeter(fill: number, armed: boolean, show: boolean): void {
    const btn = this.$['brush-btn'];
    btn.hidden = !show;
    btn.classList.toggle('armed', armed);
    btn.classList.toggle('low', fill < 0.1);
    this.$['ink-fill'].style.setProperty('--ink', `${Math.round(fill * 100)}%`);
  }

  /** Little chips under the hearts for active boosts. */
  boosts(chips: string[]): void {
    const html = chips.map((c) => `<span>${esc(c)}</span>`).join('');
    const el = this.$['hud-boosts'];
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  hideCounters(): void {
    this.$.crowd.hidden = true;
    this.$.horde.hidden = true;
  }

  floatText(x: number, y: number, text: string, cls = ''): void {
    const el = document.createElement('div');
    el.className = `floater ${cls}`;
    el.textContent = text;
    el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    this.$.floaters.appendChild(el);
    window.setTimeout(() => el.remove(), 1000);
  }

  banner(text: string, sub = '', cls = ''): void {
    const b = this.$.banner;
    b.className = '';
    b.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    void b.offsetWidth;
    b.className = `show ${cls}`;
  }

  flash(): void {
    const f = this.$.flash;
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
  }

  // ---------------------------------------------------------------------------
  // Pause

  showPause(opts: { restart: boolean; quitLabel: string } = { restart: true, quitLabel: 'Quit to menu' }): void {
    const s = this.save.settings;
    this.$.pause.innerHTML = `
      <div class="panel">
        <h2>Paused</h2>
        <div class="actions">
          <button class="btn big" data-a="resume">Resume</button>
          <button class="toggle" data-a="sfx" aria-pressed="${s.sfx}">Sound effects<span class="sw"></span></button>
          <button class="toggle" data-a="music" aria-pressed="${s.music}">Music<span class="sw"></span></button>
          ${opts.restart ? '<button class="btn alt" data-a="restart">Restart level</button>' : ''}
          <button class="btn alt" data-a="quit">${esc(opts.quitLabel)}</button>
        </div>
      </div>`;
    this.wire(this.$.pause, {
      resume: () => this.h.resume(),
      restart: () => this.h.restart(),
      quit: () => this.h.quit(),
      sfx: (b) => this.flip(b, 'sfx'),
      music: (b) => this.flip(b, 'music'),
    });
    this.show('pause');
  }

  private flip(b: HTMLElement, key: 'sfx' | 'music' | 'haptics'): void {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    this.h.setSetting(key, on);
  }

  // ---------------------------------------------------------------------------
  // Results

  showResult(r: ResultInfo): void {
    this.$.hud.hidden = true;
    this.hideCounters();
    this.claimed = false;
    const lines = r.won
      ? `<div><span>${r.duel ? 'Rival clan defeated' : 'Fortress destroyed'}</span><b>${esc(r.reward)}</b></div>
         <div><span>Oni defeated</span><b>${esc(r.kills)}</b></div>
         ${r.bonusPct ? `<div><span>Fortune bonus</span><b>+${esc(r.bonusPct)}%</b></div>` : ''}`
      : `<div><span>Oni defeated</span><b>${esc(r.kills)}</b></div>
         ${r.bonusPct ? `<div><span>Fortune bonus</span><b>+${esc(r.bonusPct)}%</b></div>` : ''}`;
    const slots = LANTERN_SLOTS.map((m) => `<span class="x${m}">×${m}</span>`).join('');
    this.$.result.innerHTML = `
      <div class="panel">
        <div class="ribbon ${r.won ? '' : 'lose'}">${r.won ? 'Victory!' : 'Defeated'}</div>
        <h2 style="margin-top:14px">${esc(r.title)}</h2>
        <p class="sub">${r.won ? (r.duel ? 'Their wall is rubble. On to the next clan!' : 'The fortress has fallen.') : r.duel ? 'The rival clan broke through your line.' : 'The oni broke through your line.'}</p>
        <div class="stars-row">${starItem(r.stars.won, 'Victory', 0)}${starItem(r.stars.flawless, 'No hearts lost', 1)}${starItem(r.stars.fast, `Under ${r.par}s`, 2)}</div>
        <div class="reward-lines">${lines}${r.starCoins ? `<div><span>New stars</span><b>+${esc(r.starCoins)}</b></div>` : ''}</div>
        <div class="total"><i class="coin"></i><span id="r-total">${esc(r.total)}</span></div>
        ${r.won ? `<div class="lantern" id="lantern">${slots}<div class="needle" id="needle"></div></div>` : ''}
        <div class="actions" id="r-actions">
          ${
            r.won
              ? `<button class="btn big gold" data-a="claim" id="claim-btn">Claim ×2</button>
                 <button class="link" style="color:var(--ink-soft)" data-a="skip">Take ×1</button>`
              : `<button class="btn big" data-a="retry">Try again</button>
                 <button class="btn alt" data-a="shop">Upgrade in the Dojo</button>
                 <button class="link" style="color:var(--ink-soft)" data-a="quit">Menu</button>`
          }
        </div>
        ${r.daily ? `<div class="reward-lines"><div><span>Best today</span><b>${r.daily.best > 0 ? `${esc(r.daily.best.toFixed(1))}s` : '–'}</b></div></div><button class="btn alt copy-btn" data-a="copy">Copy result</button>` : ''}
        <p class="stats-line">${esc(r.stats.launched)} launched · crowd of ${esc(r.stats.peak)} · ${esc(r.stats.time.toFixed(1))}s${r.newBest ? ' · <b>New best! Your ghost will race you.</b>' : ''}</p>
        ${r.nudge ? `<p class="nudge">${esc(r.nudge)}</p>` : ''}
      </div>`;
    this.wire(this.$.result, {
      copy: (b) => {
        const share = r.daily?.share ?? '';
        navigator.clipboard
          .writeText(share)
          .then(() => (b.textContent = 'Copied!'))
          .catch(() => (b.textContent = "Copying isn't allowed here"));
      },
      claim: () => this.claim(r, true),
      skip: () => this.claim(r, false),
      retry: () => this.h.retry(),
      shop: () => this.openSheet('shop', 'result'),
      quit: () => this.h.quit(),
    });
    this.show('result');
    if (r.won) this.runNeedle();
  }

  private runNeedle(): void {
    const lantern = this.$.result.querySelector('#lantern') as HTMLElement;
    const needle = this.$.result.querySelector('#needle') as HTMLElement;
    const btn = this.$.result.querySelector('#claim-btn') as HTMLElement;
    const spans = lantern.querySelectorAll('span');
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      this.needlePos = (Math.sin(t * 2.4 - Math.PI / 2) + 1) / 2;
      const slot = this.slot();
      needle.style.left = `calc(6px + ${(this.needlePos * 100).toFixed(2)}% - ${(this.needlePos * 12).toFixed(2)}px)`;
      spans.forEach((s, i) => s.classList.toggle('hit', i === slot));
      btn.textContent = `Claim ×${LANTERN_SLOTS[slot]}`;
      this.needleRaf = requestAnimationFrame(tick);
    };
    this.needleRaf = requestAnimationFrame(tick);
  }

  private slot(): number {
    return Math.min(LANTERN_SLOTS.length - 1, Math.floor(this.needlePos * LANTERN_SLOTS.length));
  }

  private claim(r: ResultInfo, lantern: boolean): void {
    if (this.claimed) return;
    this.claimed = true;
    cancelAnimationFrame(this.needleRaf);
    const mult = lantern ? LANTERN_SLOTS[this.slot()] : 1;
    const total = r.total * mult;
    const el = this.$.result.querySelector('#r-total') as HTMLElement;
    const from = r.total;
    const t0 = performance.now();
    const count = (now: number) => {
      const p = Math.min(1, (now - t0) / 600);
      el.textContent = String(Math.round(from + (total - from) * p));
      if (p < 1) requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
    this.flyCoins(el);
    this.h.claim(mult);
    const actions = this.$.result.querySelector('#r-actions') as HTMLElement;
    actions.innerHTML = `<button class="btn big" data-a="next">${r.daily ? 'Back to menu' : r.duel ? 'Next duel' : 'Next level'}</button>
      <div class="menu-row"><button class="btn alt" data-a="shop">Dojo</button><button class="btn alt" data-a="quit">Menu</button></div>`;
    this.wire(actions, { next: () => this.h.next(), shop: () => this.openSheet('shop', 'result'), quit: () => this.h.quit() });
  }

  private flyCoins(from: HTMLElement): void {
    const a = from.getBoundingClientRect();
    for (let i = 0; i < 10; i++) {
      const c = document.createElement('i');
      c.className = 'coin fly-coin';
      c.style.left = `${a.left + a.width / 2 + (Math.random() - 0.5) * 60}px`;
      c.style.top = `${a.top + (Math.random() - 0.5) * 30}px`;
      document.body.appendChild(c);
      window.setTimeout(() => {
        c.style.transform = `translate(${(Math.random() - 0.5) * 80}px, ${-a.top - 40}px) scale(0.6)`;
        c.style.opacity = '0';
      }, 30 + i * 45);
      window.setTimeout(() => c.remove(), 900 + i * 45);
    }
  }

  // ---------------------------------------------------------------------------
  // Sheets: Dojo (upgrades), Settings

  openSheet(which: 'shop' | 'settings', returnTo: Screen): void {
    this.returnTo = returnTo;
    if (which === 'shop') this.renderShop();
    else this.renderSettings();
    this.show(which);
  }

  private closeSheet(): void {
    const back = this.returnTo ?? 'menu';
    if (back === 'menu') this.showMenu();
    else this.show(back);
  }

  refreshSheet(): void {
    if (!this.$.shop.hidden) this.renderShop();
  }

  private sheetHead(title: string, sub: string): string {
    return `<button class="close" data-a="close" aria-label="Close">${ICON.close}</button>
      <h2>${esc(title)}</h2><p class="sub" style="text-align:center">${esc(sub)}</p>
      <div class="sheet-coins"><div class="coin-pill"><i class="coin"></i><span>${esc(this.save.coins)}</span></div></div>`;
  }

  private renderShop(): void {
    const s = this.save;
    const rows = UPGRADES.map((u) => {
      const lv = s.upgrades[u.id];
      const maxed = lv >= u.max;
      const cost = upgradeCost(u, lv);
      const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
      return `<div class="upgrade">
        <div><h3>${esc(u.name)}</h3><p>${esc(u.per)}</p><div class="pips">${pips}</div></div>
        <button class="btn ${maxed ? 'alt' : 'gold'}" data-a="buy" data-id="${u.id}" ${maxed || cost > s.coins ? 'disabled' : ''}>${maxed ? 'Max' : `<i class="coin"></i>${esc(cost)}`}</button>
      </div>`;
    }).join('');
    this.$.shop.innerHTML = `<div class="panel">${this.sheetHead('Dojo', 'Train your clan between battles.')}${rows}</div>`;
    this.wire(this.$.shop, {
      close: () => this.closeSheet(),
      buy: (b) => this.h.buyUpgrade(b.dataset.id as UpgradeId),
    });
  }

  private renderSettings(): void {
    const s = this.save.settings;
    const q = (v: QualitySetting, label: string) => `<button data-a="q" data-q="${v}" aria-pressed="${s.quality === v}">${label}</button>`;
    this.$.settings.innerHTML = `<div class="panel">
      <button class="close" data-a="close" aria-label="Close">${ICON.close}</button>
      <h2>Settings</h2><p class="sub" style="text-align:center">Level ${esc(this.save.level)} · ${esc(this.save.stats.wins)} wins</p>
      <button class="toggle" data-a="sfx" aria-pressed="${s.sfx}">Sound effects<span class="sw"></span></button>
      <button class="toggle" data-a="music" aria-pressed="${s.music}">Music<span class="sw"></span></button>
      <button class="toggle" data-a="haptics" aria-pressed="${s.haptics}">Vibration<span class="sw"></span></button>
      <div class="toggle" style="flex-wrap:wrap">Graphics<div class="seg" style="flex:1 1 180px">${q('auto', 'Auto')}${q('high', 'High')}${q('low', 'Low')}</div></div>
      <button class="danger" data-a="reset">Reset all progress</button>
      <p class="small-print">Torii Rush v${esc(APP_VERSION)} · an original game built with Three.js. Art and sound are generated in code.</p>
    </div>`;
    this.wire(this.$.settings, {
      close: () => this.closeSheet(),
      sfx: (b) => this.flip(b, 'sfx'),
      music: (b) => this.flip(b, 'music'),
      haptics: (b) => this.flip(b, 'haptics'),
      q: (b) => {
        this.h.setQuality(b.dataset.q as QualitySetting);
        this.$.settings.querySelectorAll('[data-q]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      },
      reset: () => this.confirmReset(),
    });
  }

  private confirmReset(): void {
    this.$.confirm.innerHTML = `<div class="panel"><h2>Reset progress?</h2>
      <p class="sub">Your level, coins, upgrades and styles go back to the start. This can't be undone.</p>
      <div class="actions"><button class="btn" data-a="yes">Reset everything</button><button class="btn alt" data-a="no">Keep my progress</button></div></div>`;
    this.wire(this.$.confirm, {
      yes: () => this.h.resetProgress(),
      no: () => this.show('settings'),
    });
    this.show('confirm');
  }

  /** Re-render the coin count everywhere after a purchase. */
  coinsChanged(): void {
    this.shownCoins = this.save.coins;
    this.$['hud-coins'].textContent = String(this.shownCoins);
    this.lastHud = '';
  }
}
