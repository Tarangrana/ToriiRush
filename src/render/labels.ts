import * as THREE from 'three';

export const DISPLAY_FONT = '"Dela Gothic One", "Arial Black", Impact, sans-serif';

/** A canvas-backed texture with big outlined text, redrawn only when its text changes. */
export class TextLabel {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private text = '';

  constructor(
    width = 256,
    height = 128,
    private readonly fill = '#ffffff',
    private readonly stroke = 'rgba(10,20,40,0.85)',
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  set(text: string, fill = this.fill): void {
    if (text === this.text) return;
    this.text = text;
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let size = canvas.height * 0.72;
    ctx.font = `${size}px ${DISPLAY_FONT}`;
    const max = canvas.width * 0.92;
    const w = ctx.measureText(text).width;
    if (w > max) {
      size *= max / w;
      ctx.font = `${size}px ${DISPLAY_FONT}`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = this.stroke;
    const y = canvas.height / 2 + size * 0.04;
    ctx.strokeText(text, canvas.width / 2, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, canvas.width / 2, y);
    this.texture.needsUpdate = true;
  }

  /** Draw an element icon (fire, ice, wind, thunder) instead of text. */
  icon(elem: number): void {
    const key = `icon:${elem}`;
    if (key === this.text) return;
    this.text = key;
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawElementIcon(ctx, elem, canvas.width / 2, canvas.height / 2, canvas.height * 0.8);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** Vector icons for the four elements, drawn with a dark outline so they read on any panel. */
export function drawElementIcon(ctx: CanvasRenderingContext2D, elem: number, cx: number, cy: number, size: number): void {
  const s = size / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const outline = (fill: string) => {
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(10,20,40,0.9)';
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  if (elem === 1) {
    // flame
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(26, -14, 34, 6, 30, 22);
    ctx.bezierCurveTo(26, 40, 12, 46, 0, 46);
    ctx.bezierCurveTo(-14, 46, -28, 38, -30, 20);
    ctx.bezierCurveTo(-32, 4, -20, -6, -14, -22);
    ctx.bezierCurveTo(-8, -10, -4, -6, 0, -44);
    outline('#f97316');
    ctx.beginPath();
    ctx.moveTo(2, -6);
    ctx.bezierCurveTo(16, 10, 16, 30, 2, 36);
    ctx.bezierCurveTo(-12, 34, -14, 18, -6, 8);
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.fill();
  } else if (elem === 2) {
    // snowflake
    for (const width of [14, 7]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = width > 10 ? 'rgba(10,20,40,0.9)' : '#e0f2fe';
      for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -42);
        ctx.lineTo(0, 42);
        for (const sign of [-1, 1]) {
          ctx.moveTo(0, sign * 24);
          ctx.lineTo(-12, sign * 36);
          ctx.moveTo(0, sign * 24);
          ctx.lineTo(12, sign * 36);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  } else if (elem === 4) {
    // swirl of wind
    for (const width of [14, 7]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = width > 10 ? 'rgba(10,20,40,0.9)' : '#bbf7d0';
      ctx.beginPath();
      ctx.moveTo(-40, -14);
      ctx.lineTo(14, -14);
      ctx.arc(14, -26, 12, Math.PI / 2, -Math.PI * 0.9, true);
      ctx.moveTo(-40, 6);
      ctx.lineTo(26, 6);
      ctx.arc(26, 22, 16, -Math.PI / 2, Math.PI * 0.8, false);
      ctx.moveTo(-30, 24);
      ctx.lineTo(0, 24);
      ctx.stroke();
    }
  } else {
    // lightning bolt
    ctx.beginPath();
    ctx.moveTo(8, -46);
    ctx.lineTo(-24, 6);
    ctx.lineTo(-2, 6);
    ctx.lineTo(-10, 46);
    ctx.lineTo(26, -10);
    ctx.lineTo(4, -10);
    ctx.closePath();
    outline('#facc15');
  }
  ctx.restore();
}

/** Fortress HP plate: a number over a bar. */
export class HpPlate {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private last = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 320;
    this.canvas.height = 160;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  set(hp: number, max: number, name = ''): void {
    const key = `${hp}/${max}/${name}`;
    if (key === this.last) return;
    this.last = key;
    const { ctx, canvas } = this;
    const W = canvas.width;
    ctx.clearRect(0, 0, W, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    if (name) {
      ctx.font = `30px ${DISPLAY_FONT}`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(40,6,6,0.9)';
      ctx.strokeText(name, W / 2, 20);
      ctx.fillStyle = '#fecaca';
      ctx.fillText(name, W / 2, 20);
    }
    const ny = name ? 70 : 58;
    ctx.font = `${name ? 64 : 86}px ${DISPLAY_FONT}`;
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(40,6,6,0.9)';
    ctx.strokeText(String(Math.ceil(hp)), W / 2, ny);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(Math.ceil(hp)), W / 2, ny);
    // bar
    const bw = W - 40;
    const bx = 20;
    const by = 118;
    const bh = 26;
    ctx.fillStyle = 'rgba(30,6,6,0.85)';
    roundRect(ctx, bx - 4, by - 4, bw + 8, bh + 8, 10);
    ctx.fill();
    const f = Math.max(0, Math.min(1, hp / max));
    ctx.fillStyle = f > 0.5 ? '#ef4444' : f > 0.25 ? '#f97316' : '#facc15';
    if (f > 0) {
      roundRect(ctx, bx, by, bw * f, bh, 7);
      ctx.fill();
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Gate label text for an op and value. */
export function gateText(op: 'mul' | 'add' | 'sub' | 'elem', v: number): string {
  return op === 'mul' ? `×${v}` : op === 'add' ? `+${v}` : op === 'sub' ? `−${v}` : '';
}

/** Panel colours of the element seals. */
export const ELEMENT_COLORS: Record<number, number> = { 1: 0xf97316, 2: 0x7dd3fc, 4: 0x86efac, 8: 0xfacc15 };
