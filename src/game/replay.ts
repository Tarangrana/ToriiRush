// Recording and replaying runs. The sim is deterministic, so a level, a seed, the loadout and
// the per-step inputs reproduce a run exactly. Used for ghosts and the daily challenge.
import type { Loadout, Mods } from '../sim/types';
import type { World } from '../sim/world';

export interface Recording {
  v: 1;
  /** Which level: "L12", "D3", "daily-2026-12-16". */
  key: string;
  seed: number;
  loadout: Loadout;
  mods?: Partial<Mods>;
  startHearts?: number;
  /** Player unit cap the run used (it changes how many clones gates make). */
  playerCap?: number;
  steps: number;
  /** Launcher target x × 1000 per step, Int16, base64. */
  xs: string;
  /** Firing flag per step, one bit each, base64. */
  fire: string;
  /** Ink strokes, applied just before the given step. */
  strokes: { step: number; pts: number[] }[];
  /** Seconds the run took. */
  time: number;
  won: boolean;
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Collects one input per sim step. */
export class Recorder {
  private xs: number[] = [];
  private fire: boolean[] = [];
  private strokes: { step: number; pts: number[] }[] = [];

  constructor(
    private readonly key: string,
    private readonly seed: number,
    private readonly loadout: Loadout,
    private readonly mods?: Partial<Mods>,
    private readonly startHearts?: number,
    private readonly playerCap?: number,
  ) {}

  /** Call right before `world.step()`, after inputs and strokes for this step are applied. */
  step(w: World): void {
    this.xs.push(Math.round(w.launcher.targetX * 1000));
    this.fire.push(w.launcher.firing);
  }

  /** Call when a stroke is painted, before the step it belongs to. */
  stroke(pts: number[]): void {
    this.strokes.push({ step: this.xs.length, pts: pts.map((v) => Math.round(v * 100) / 100) });
  }

  finish(time: number, won: boolean): Recording {
    const xs = new Int16Array(this.xs);
    const bits = new Uint8Array(Math.ceil(this.fire.length / 8));
    this.fire.forEach((f, i) => {
      if (f) bits[i >> 3] |= 1 << (i & 7);
    });
    return {
      v: 1,
      key: this.key,
      seed: this.seed,
      loadout: this.loadout,
      mods: this.mods,
      startHearts: this.startHearts,
      playerCap: this.playerCap,
      steps: this.xs.length,
      xs: toBase64(new Uint8Array(xs.buffer)),
      fire: toBase64(bits),
      strokes: this.strokes,
      time,
      won,
    };
  }
}

/** Feeds a recording back into a world, one step at a time. */
export class Playback {
  private readonly xs: Int16Array;
  private readonly bits: Uint8Array;
  private i = 0;
  private s = 0;

  constructor(readonly rec: Recording) {
    const raw = fromBase64(rec.xs);
    this.xs = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength >> 1);
    this.bits = fromBase64(rec.fire);
  }

  get done(): boolean {
    return this.i >= this.rec.steps;
  }

  /** Apply this step's input (and strokes) to `w`, then step it. */
  step(w: World): void {
    if (this.done) return;
    const i = this.i;
    while (this.s < this.rec.strokes.length && this.rec.strokes[this.s].step <= i) {
      w.paint(this.rec.strokes[this.s].pts);
      this.s++;
    }
    w.setInput(this.xs[i] / 1000, (this.bits[i >> 3] & (1 << (i & 7))) !== 0);
    w.step();
    this.i++;
  }
}

// ---------------------------------------------------------------------------
// Storage: best runs per level, kept apart from the main save (they're bigger).

// v2: the 1.1 rules (enemy pressure, last-stand timer) replay differently, so 1.0 ghosts are dropped.
const KEY = 'torii-rush-ghosts-v2';
const MAX_GHOSTS = 30;

export function loadGhosts(): Record<string, Recording> {
  try {
    const raw = localStorage.getItem(KEY);
    const d = raw ? (JSON.parse(raw) as Record<string, Recording>) : {};
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}

/** Keep `rec` if it's a win and faster than the stored best. Returns true if it was kept. */
export function offerGhost(rec: Recording): boolean {
  if (!rec.won) return false;
  const all = loadGhosts();
  const prev = all[rec.key];
  if (prev && prev.time <= rec.time) return false;
  all[rec.key] = rec;
  const keys = Object.keys(all);
  if (keys.length > MAX_GHOSTS) {
    // Drop the oldest-added entries (object key order is insertion order).
    for (const k of keys.slice(0, keys.length - MAX_GHOSTS)) delete all[k];
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
