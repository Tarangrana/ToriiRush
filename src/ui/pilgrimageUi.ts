import { BLESSING_BY_ID, type Blessing } from '../game/blessings';
import { ROWS, maxHearts, reachable, type Mystery, type NodeKind, type Run, type ShopItem } from '../game/pilgrimage';

const esc = (s: string | number) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const NODE_ICON: Record<NodeKind, string> = {
  battle: '<path d="M5 19L19 5M15 5h4v4M19 19L5 5M5 9V5h4" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  elite: '<path d="M6 9l-2-5 5 3M18 9l2-5-5 3" fill="#fde68a"/><circle cx="12" cy="13" r="7" fill="#fff"/><circle cx="9.5" cy="12" r="1.4" fill="#7f1d1d"/><circle cx="14.5" cy="12" r="1.4" fill="#7f1d1d"/><path d="M9 16.5h6" stroke="#7f1d1d" stroke-width="1.6"/>',
  shrine: '<path d="M3 6q9-3 18 0v2H3z" fill="#fff"/><rect x="5" y="10" width="14" height="2" fill="#fff"/><rect x="6.5" y="8" width="2.2" height="12" fill="#fff"/><rect x="15.3" y="8" width="2.2" height="12" fill="#fff"/>',
  shop: '<circle cx="12" cy="12" r="8" fill="#fff"/><rect x="9.5" y="9.5" width="5" height="5" fill="#b8860b"/>',
  mystery: '<path d="M9 9a3 3 0 116 0c0 2-3 2.5-3 5" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="12" cy="18" r="1.6" fill="#fff"/>',
  boss: '<path d="M4 10l-1-6 5 4M20 10l1-6-5 4" fill="#fde68a"/><circle cx="12" cy="13" r="8" fill="#fff"/><path d="M8 11l3 1.5M16 11l-3 1.5" stroke="#7f1d1d" stroke-width="2"/><path d="M8 17l2-1.5 2 1.5 2-1.5 2 1.5" stroke="#7f1d1d" stroke-width="1.6" fill="none"/>',
};
const NODE_NAME: Record<NodeKind, string> = { battle: 'Battle', elite: 'Elite', shrine: 'Shrine', shop: 'Shop', mystery: 'Mystery', boss: 'Boss' };
const HEART = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.9 1.3 5.3 3.1 1.4-1.8 3.1-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="#ff4d5e" stroke="#1d2033" stroke-width="1.6"/></svg>';
const ROW_H = 88;

/** The Pilgrimage screens. Owns one screen element; the game calls these with callbacks. */
export class PilgrimageUI {
  private readonly el: HTMLElement;

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML('beforeend', '<div class="screen dim pilgrim" id="pilgrim" hidden></div>');
    this.el = root.querySelector('#pilgrim') as HTMLElement;
  }

  hide(): void {
    this.el.hidden = true;
  }

  private open(html: string): void {
    this.el.innerHTML = html;
    this.el.hidden = false;
    this.el.scrollTop = 0;
  }

  private on(sel: string, fn: (el: HTMLElement) => void): void {
    this.el.querySelectorAll<HTMLElement>(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
  }

  private header(run: Run): string {
    const chips = run.blessings
      .map((id) => BLESSING_BY_ID[id])
      .filter(Boolean)
      .map((b) => `<span class="bless-chip" style="--c:${b.color}" title="${esc(b.name)}: ${esc(b.desc)}">${esc(b.name)}</span>`)
      .join('');
    return `<div class="run-head">
      <div class="run-stats"><span>${HEART}<b>${esc(run.hearts)}/${esc(maxHearts(run))}</b></span><span><i class="coin"></i><b>${esc(run.coins)}</b></span></div>
      <div class="bless-row">${chips || '<span class="muted">No blessings yet</span>'}</div>
    </div>`;
  }

  showMap(run: Run, onPick: (id: string) => void, onMenu: () => void, onAbandon: () => void): void {
    const can = new Set(reachable(run).map((n) => n.id));
    const height = ROWS * ROW_H;
    const y = (row: number) => (ROWS - 1 - row) * ROW_H + ROW_H / 2;
    const x = (col: number, of: number) => ((col + 0.5) / of) * 100;
    let lines = '';
    for (const row of run.rows) {
      for (const n of row) {
        for (const id of n.next) {
          const m = run.rows[n.row + 1].find((q) => q.id === id)!;
          const walked = run.visited.includes(n.id) && run.visited.includes(m.id);
          lines += `<line x1="${x(n.col, n.of)}" y1="${y(n.row)}" x2="${x(m.col, m.of)}" y2="${y(m.row)}" class="${walked ? 'walked' : ''}"/>`;
        }
      }
    }
    const nodes = run.rows
      .flat()
      .map((n) => {
        const cls = [n.kind, run.at === n.id ? 'here' : '', run.visited.includes(n.id) ? 'done' : '', can.has(n.id) ? 'can' : ''].join(' ');
        return `<button class="map-node ${cls}" data-id="${n.id}" style="left:${x(n.col, n.of)}%;top:${y(n.row)}px" ${can.has(n.id) ? '' : 'disabled'} aria-label="${NODE_NAME[n.kind]}">
          <svg viewBox="0 0 24 24">${NODE_ICON[n.kind]}</svg><span>${NODE_NAME[n.kind]}</span></button>`;
      })
      .join('');
    this.open(`<div class="panel run-panel">
      <h2>Pilgrimage</h2>
      ${this.header(run)}
      <p class="sub">Choose your path. Hearts carry over between battles.</p>
      <div class="run-map" style="height:${height}px"><svg class="run-lines" viewBox="0 0 100 ${height}" preserveAspectRatio="none">${lines}</svg>${nodes}</div>
      <div class="actions"><button class="btn alt" data-a="menu">Back to menu</button><button class="link danger" data-a="abandon">Abandon run</button></div>
    </div>`);
    this.on('.map-node.can', (b) => onPick(b.dataset.id!));
    this.on('[data-a="menu"]', () => onMenu());
    this.on('[data-a="abandon"]', () => {
      this.confirm('Abandon this pilgrimage?', 'You keep half the coins you found on the way.', 'Abandon', onAbandon, () => this.showMap(run, onPick, onMenu, onAbandon));
    });
    // Scroll so the current position is in view.
    const here = this.el.querySelector('.map-node.can') as HTMLElement | null;
    here?.scrollIntoView({ block: 'center' });
  }

  private confirm(title: string, text: string, yes: string, onYes: () => void, onNo: () => void): void {
    this.open(`<div class="panel"><h2>${esc(title)}</h2><p class="sub">${esc(text)}</p>
      <div class="actions"><button class="btn" data-a="yes">${esc(yes)}</button><button class="btn alt" data-a="no">Keep going</button></div></div>`);
    this.on('[data-a="yes"]', () => onYes());
    this.on('[data-a="no"]', () => onNo());
  }

  showBlessings(run: Run, title: string, options: Blessing[], onPick: (id: string) => void, onSkip?: () => void): void {
    const cards = options
      .map(
        (b) => `<button class="bless-card ${b.rarity}" data-id="${b.id}" style="--c:${b.color}">
          <span class="rarity">${b.rarity === 'rare' ? 'Rare' : 'Blessing'}</span><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></button>`,
      )
      .join('');
    this.open(`<div class="panel run-panel"><h2>${esc(title)}</h2>${this.header(run)}<p class="sub">Choose one blessing for this run.</p>
      <div class="bless-cards">${cards}</div>${onSkip ? '<div class="actions"><button class="link" style="color:var(--ink-soft)" data-a="skip">Skip</button></div>' : ''}</div>`);
    this.on('.bless-card', (b) => onPick(b.dataset.id!));
    if (onSkip) this.on('[data-a="skip"]', () => onSkip());
  }

  showShrine(run: Run, onRest: () => void, onPray: () => void): void {
    const full = run.hearts >= maxHearts(run);
    this.open(`<div class="panel run-panel"><h2>Roadside shrine</h2>${this.header(run)}
      <p class="sub">Incense smoke curls into the evening air.</p>
      <div class="actions"><button class="btn" data-a="rest" ${full ? 'disabled' : ''}>Rest: restore 2 hearts</button><button class="btn gold" data-a="pray">Pray: receive a blessing</button></div></div>`);
    this.on('[data-a="rest"]', () => onRest());
    this.on('[data-a="pray"]', () => onPray());
  }

  showShop(run: Run, items: ShopItem[], onBuy: (i: number) => void, onLeave: () => void, bought: Set<number>): void {
    const rows = items
      .map(
        (it, i) => `<div class="upgrade"><div><h3>${esc(it.name)}</h3><p>${esc(it.desc)}</p></div>
        <button class="btn ${bought.has(i) ? 'alt' : 'gold'}" data-i="${i}" ${bought.has(i) || run.coins < it.price ? 'disabled' : ''}>${bought.has(i) ? 'Sold' : `<i class="coin"></i>${esc(it.price)}`}</button></div>`,
      )
      .join('');
    this.open(`<div class="panel run-panel sheet-like"><h2>Travelling merchant</h2>${this.header(run)}<p class="sub">Pay with coins found on this pilgrimage.</p>
      ${rows}<div class="actions"><button class="btn alt" data-a="leave">Move on</button></div></div>`);
    this.on('[data-i]', (b) => onBuy(Number(b.dataset.i)));
    this.on('[data-a="leave"]', () => onLeave());
  }

  showMystery(run: Run, ev: Mystery, onChoose: (i: number) => string, onDone: () => void): void {
    const opts = ev.options.map((o, i) => `<button class="btn ${i === 0 ? 'gold' : 'alt'}" data-i="${i}">${esc(o.label)}</button>`).join('');
    this.open(`<div class="panel run-panel"><h2>${esc(ev.title)}</h2>${this.header(run)}<p class="sub">${esc(ev.text)}</p><div class="actions">${opts}</div></div>`);
    this.on('[data-i]', (b) => {
      const outcome = onChoose(Number(b.dataset.i));
      this.open(`<div class="panel run-panel"><h2>${esc(ev.title)}</h2>${this.header(run)}<p class="sub">${esc(outcome)}</p>
        <div class="actions"><button class="btn" data-a="ok">Continue</button></div></div>`);
      this.on('[data-a="ok"]', () => onDone());
    });
  }

  showBattleWon(run: Run, coins: number, heartsLost: number, onNext: () => void): void {
    this.open(`<div class="panel run-panel"><div class="ribbon">Victory!</div><h2 style="margin-top:14px">Battle won</h2>${this.header(run)}
      <div class="reward-lines"><div><span>Coins found</span><b>+${esc(coins)}</b></div><div><span>Hearts lost</span><b>${esc(heartsLost)}</b></div></div>
      <div class="actions"><button class="btn big" data-a="next">Choose a blessing</button></div></div>`);
    this.on('[data-a="next"]', () => onNext());
  }

  showRunEnd(run: Run, reward: number, onDone: () => void): void {
    const won = run.status === 'won';
    this.open(`<div class="panel run-panel"><div class="ribbon ${won ? '' : 'lose'}">${won ? 'Pilgrimage complete!' : 'Pilgrimage over'}</div>
      <h2 style="margin-top:14px">${won ? 'The boss has fallen' : 'Your clan returns home'}</h2>${this.header(run)}
      <div class="reward-lines"><div><span>Battles won</span><b>${esc(run.battlesWon)}</b></div><div><span>Blessings gathered</span><b>${esc(run.blessings.length)}</b></div></div>
      <div class="total"><i class="coin"></i><span>${esc(reward)}</span></div>
      <div class="actions"><button class="btn big" data-a="done">Back to menu</button></div></div>`);
    this.on('[data-a="done"]', () => onDone());
  }
}
