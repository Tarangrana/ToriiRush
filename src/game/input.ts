import { FIELD } from '../sim/config';

/**
 * Turns touch, mouse and keyboard into "where should the launcher be" and "is the player firing".
 * Dragging is relative: the launcher moves by the finger's movement, not to the finger.
 */
export class Input {
  targetX = 0;
  firing = false;
  enabled = false;
  /** Set when the player first touches; used to hide the tutorial hint. */
  touched = false;
  /** Brush armed: the next drag paints an ink stroke instead of moving the launcher. */
  brushArmed = false;
  /** Points of the stroke being painted (sim x, z pairs), or null when not painting. */
  painting: number[] | null = null;
  /** Maps a screen point to the road (sim coordinates). Set by the game. */
  toGround: (clientX: number, clientY: number) => { x: number; z: number } | null = () => null;
  /** Called with the finished stroke's points. */
  onStroke: (points: number[]) => void = () => {};
  /** Called when the brush is armed or disarmed (to update the button). */
  onBrushChange: (armed: boolean) => void = () => {};
  private pointerId: number | null = null;
  private lastX = 0;
  private keys = new Set<string>();
  private keyFire = false;

  constructor(
    private readonly el: HTMLElement,
    private readonly onFirstGesture: () => void,
  ) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener('lostpointercapture', (e) => this.up(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => this.release());
  }

  /** Snap the target to where the launcher is now (at level start). */
  reset(x: number): void {
    this.targetX = x;
    this.release();
  }

  release(): void {
    this.firing = false;
    this.keyFire = false;
    this.pointerId = null;
    this.painting = null;
    this.keys.clear();
    this.setBrush(false);
  }

  setBrush(armed: boolean): void {
    if (this.brushArmed === armed) return;
    this.brushArmed = armed;
    this.onBrushChange(armed);
  }

  private addPaintPoint(e: PointerEvent): void {
    const p = this.toGround(e.clientX, e.clientY);
    if (p && this.painting) this.painting.push(p.x, p.z);
  }

  private down(e: PointerEvent): void {
    this.onFirstGesture();
    if (!this.enabled || this.pointerId !== null) return;
    this.pointerId = e.pointerId;
    this.lastX = e.clientX;
    this.firing = true;
    this.touched = true;
    if (this.brushArmed) {
      // Painting: the launcher holds still and keeps firing while you draw.
      this.painting = [];
      this.addPaintPoint(e);
    }
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // capture is optional
    }
    e.preventDefault();
  }

  private move(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    if (this.painting) {
      this.addPaintPoint(e);
      return;
    }
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    // One screen width of drag ≈ 1.3 road widths, capped so huge screens aren't sluggish.
    const width = Math.min(this.el.clientWidth || 1, 700);
    this.targetX = clamp(this.targetX + (dx / width) * FIELD.halfWidth * 2 * 1.3);
  }

  private up(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.firing = this.keyFire;
    if (this.painting) {
      const pts = this.painting;
      this.painting = null;
      this.setBrush(false);
      if (pts.length >= 4) this.onStroke(pts);
    }
  }

  private key(e: KeyboardEvent, down: boolean): void {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'a', 'd', ' '].includes(k)) {
      if (down) this.onFirstGesture();
      if (!this.enabled) return;
      e.preventDefault();
    }
    if (k === 'b' && down && this.enabled) {
      this.setBrush(!this.brushArmed);
      return;
    }
    if (k === ' ') {
      this.keyFire = down;
      if (this.pointerId === null) this.firing = down;
      if (down) this.touched = true;
      return;
    }
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  /** Apply held keys. */
  update(dt: number): void {
    if (!this.enabled) return;
    let dir = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) dir -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) dir += 1;
    if (dir) {
      this.targetX = clamp(this.targetX + dir * 11 * dt);
      this.touched = true;
    }
  }
}

function clamp(x: number): number {
  const max = FIELD.halfWidth - FIELD.launcherMargin;
  return Math.max(-max, Math.min(max, x));
}
