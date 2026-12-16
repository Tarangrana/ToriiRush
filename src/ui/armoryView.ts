// The Armory screen: the 3D showroom fills the top (drawn by the game), and this sheet holds the
// tabs, the selected item's details and its button, and a row of cards with pictures rendered
// from the real models.
import { equippedId, itemState, ownedIds, progressOf, type ItemState } from '../game/armory';
import { RARITY_NAME, findItem, itemsOf, milestoneProgress, type CatalogItem, type ItemKind } from '../game/catalog';
import type { SaveData } from '../game/save';

export interface ArmoryHandlers {
  /** Show this item on the dais (try-on). */
  preview(kind: ItemKind, id: string): void;
  /** The main button: buy, claim or equip. */
  act(kind: ItemKind, id: string): void;
  /** Card pictures for a tab, by item id. */
  thumbs(kind: ItemKind): Record<string, string>;
  drag(dx: number, active: boolean): void;
  tap(): void;
  close(): void;
}

const TABS: { kind: ItemKind; label: string }[] = [
  { kind: 'hero', label: 'Heroes' },
  { kind: 'launcher', label: 'Launchers' },
  { kind: 'sash', label: 'Sashes' },
];

const esc = (s: string | number) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const num = (n: number) => n.toLocaleString('en-US');
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

const LOCK = '<svg viewBox="0 0 24 24" class="lock"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 018 0v2.5" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';

export class ArmoryView {
  private save!: SaveData;
  private tab: ItemKind = 'hero';
  private selected: Record<ItemKind, string> = { hero: '', launcher: '', sash: '' };
  private readonly thumbCache: Partial<Record<ItemKind, Record<string, string>>> = {};

  constructor(
    private readonly el: HTMLElement,
    private readonly h: ArmoryHandlers,
  ) {
    let down: { x: number; last: number; id: number; moved: boolean } | null = null;
    el.addEventListener('pointerdown', (e) => {
      if (!(e.target as HTMLElement).closest('.arm-stage')) return;
      down = { x: e.clientX, last: e.clientX, id: e.pointerId, moved: false };
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      this.h.drag(0, true);
    });
    el.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.last;
      down.last = e.clientX;
      if (Math.abs(e.clientX - down.x) > 6) down.moved = true;
      this.h.drag(dx, true);
    });
    const up = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      if (!down.moved) this.h.tap();
      down = null;
      this.h.drag(0, false);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  get current(): { kind: ItemKind; id: string } {
    return { kind: this.tab, id: this.selected[this.tab] };
  }

  open(save: SaveData, tab: ItemKind = 'hero'): void {
    this.save = save;
    this.tab = tab;
    for (const t of TABS) this.selected[t.kind] = equippedId(save, t.kind);
    this.render();
    this.h.preview(this.tab, this.selected[this.tab]);
  }

  /** Thumbnails show the equipped hero and sash, so they go stale when those change. */
  invalidateThumbs(): void {
    for (const k of Object.keys(this.thumbCache) as ItemKind[]) delete this.thumbCache[k];
  }

  /** The sheet's box, so the game can frame the showroom in the space above (or beside) it. */
  sheetRect(): DOMRect | null {
    const s = this.el.querySelector('.arm-sheet');
    return s ? s.getBoundingClientRect() : null;
  }

  topHeight(): number {
    const t = this.el.querySelector('.arm-top');
    return t ? t.getBoundingClientRect().bottom : 0;
  }

  render(): void {
    const s = this.save;
    const items = itemsOf(this.tab);
    const thumbs = (this.thumbCache[this.tab] ??= this.h.thumbs(this.tab));
    const sel = findItem(this.tab, this.selected[this.tab]) ?? items[0];
    const tabs = TABS.map((t) => {
      const total = itemsOf(t.kind).length;
      const have = itemsOf(t.kind).filter((i) => i.unlock.kind === 'free' || ownedIds(s, t.kind).includes(i.id)).length;
      const news = itemsOf(t.kind).some((i) => {
        const st = itemState(s, i);
        return st === 'buy' || st === 'claim';
      });
      return `<button role="tab" data-a="tab" data-k="${t.kind}" aria-selected="${t.kind === this.tab}">${t.label} <small>${have}/${total}</small>${news ? '<i class="dot"></i>' : ''}</button>`;
    }).join('');
    const cards = items.map((it) => this.card(it, thumbs[it.id], it.id === sel.id)).join('');
    const scrollX = this.el.querySelector('.arm-cards')?.scrollLeft ?? 0;
    const scrollY = this.el.querySelector('.arm-cards')?.scrollTop ?? 0;
    this.el.innerHTML = `
      <div class="arm-top">
        <button class="icon-btn" data-a="close" aria-label="Back">${BACK}</button>
        <h2>Armory</h2>
        <div class="coin-pill"><i class="coin"></i><span>${esc(num(s.coins))}</span></div>
      </div>
      <div class="arm-stage" aria-label="Drag to turn, tap to try"></div>
      <div class="arm-sheet">
        <div class="arm-tabs" role="tablist">${tabs}</div>
        ${this.detail(sel)}
        <div class="arm-cards">${cards}</div>
      </div>`;
    const row = this.el.querySelector('.arm-cards') as HTMLElement;
    row.scrollLeft = scrollX;
    row.scrollTop = scrollY;
    this.el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) =>
      b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'close') this.h.close();
        else if (a === 'tab') this.pickTab(b.dataset.k as ItemKind);
        else if (a === 'pick') this.pick(b.dataset.id!);
        else if (a === 'act') this.h.act(this.tab, this.selected[this.tab]);
      }),
    );
  }

  private pickTab(kind: ItemKind): void {
    if (kind === this.tab) return;
    this.tab = kind;
    this.render();
    (this.el.querySelector('.arm-card.sel') as HTMLElement | null)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    this.h.preview(kind, this.selected[kind]);
  }

  private pick(id: string): void {
    this.selected[this.tab] = id;
    this.render();
    this.h.preview(this.tab, id);
  }

  private footer(it: CatalogItem, st: ItemState): string {
    switch (st) {
      case 'equipped':
        return '✓ On';
      case 'owned':
        return 'Owned';
      case 'claim':
        return 'Claim!';
      case 'locked': {
        const p = milestoneProgress(it, progressOf(this.save));
        return `${LOCK}${p ? `${num(p.have)}/${num(p.need)}` : ''}`;
      }
      default:
        return it.unlock.kind === 'coins' ? `<i class="coin"></i>${num(it.unlock.cost)}` : '';
    }
  }

  private card(it: CatalogItem, img: string | undefined, selected: boolean): string {
    const st = itemState(this.save, it);
    const swatch = it.kind === 'sash' && it.colors ? `<i class="sw" style="background:${hex(it.colors[0])}"></i>` : '';
    const pic = img ? `<img src="${img}" alt="" draggable="false">` : '<span class="ph"></span>';
    return `<button class="arm-card r-${it.rarity} s-${st}${selected ? ' sel' : ''}" data-a="pick" data-id="${it.id}" aria-label="${esc(it.name)}, ${esc(RARITY_NAME[it.rarity])}">
      <span class="pic">${pic}${swatch}</span><span class="nm">${esc(it.name)}</span><span class="ft">${this.footer(it, st)}</span></button>`;
  }

  private detail(it: CatalogItem): string {
    const s = this.save;
    const st = itemState(s, it);
    let cta = '';
    switch (st) {
      case 'equipped':
        cta = '<button class="btn alt" disabled>Equipped</button>';
        break;
      case 'owned':
        cta = '<button class="btn" data-a="act">Equip</button>';
        break;
      case 'claim':
        cta = '<button class="btn gold glow" data-a="act">Claim</button>';
        break;
      case 'buy':
        if (it.unlock.kind === 'coins') cta = `<button class="btn gold" data-a="act">Buy <i class="coin"></i>${num(it.unlock.cost)}</button>`;
        break;
      case 'poor':
        if (it.unlock.kind === 'coins') {
          const pct = Math.min(100, (s.coins / it.unlock.cost) * 100);
          cta = `<div class="arm-goal"><span>Need <i class="coin"></i>${num(it.unlock.cost - s.coins)} more</span><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><b><i class="coin"></i>${num(it.unlock.cost)}</b></div>`;
        }
        break;
      case 'locked': {
        const p = milestoneProgress(it, progressOf(s));
        if (it.unlock.kind === 'milestone' && p) {
          const pct = Math.min(100, (p.have / p.need) * 100);
          cta = `<div class="arm-goal"><span>${LOCK}${esc(it.unlock.label)}</span><div class="bar"><i style="width:${pct.toFixed(1)}%"></i></div><b>${num(p.have)}/${num(p.need)}</b></div>`;
        }
        break;
      }
    }
    return `<div class="arm-detail r-${it.rarity}">
      <div class="arm-info"><span class="rarity">${esc(RARITY_NAME[it.rarity])}</span><h3>${esc(it.name)}</h3><p>${esc(it.desc)}</p></div>
      <div class="arm-cta">${cta}</div></div>`;
  }
}
