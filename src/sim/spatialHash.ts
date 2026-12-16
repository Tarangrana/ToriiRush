import type { Unit } from './types';

/**
 * Uniform grid over the field, rebuilt every step with a counting sort.
 * Allocation-free after construction: queries write candidate indices into a caller buffer.
 */
export class SpatialHash {
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly starts: Int32Array;
  private readonly counts: Int32Array;
  private items: Int32Array;
  private cellOf: Int32Array;
  size = 0;

  constructor(cell: number, minX: number, maxX: number, minZ: number, maxZ: number, capacity = 2048) {
    this.cell = cell;
    this.minX = minX;
    this.minZ = minZ;
    this.cols = Math.max(1, Math.ceil((maxX - minX) / cell));
    this.rows = Math.max(1, Math.ceil((maxZ - minZ) / cell));
    this.starts = new Int32Array(this.cols * this.rows + 1);
    this.counts = new Int32Array(this.cols * this.rows);
    this.items = new Int32Array(capacity);
    this.cellOf = new Int32Array(capacity);
  }

  private col(x: number): number {
    const c = Math.floor((x - this.minX) / this.cell);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  private row(z: number): number {
    const r = Math.floor((z - this.minZ) / this.cell);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  /** Index every alive unit of `team` in `units`. Stored values are indices into `units`. */
  build(units: readonly Unit[], team: number): void {
    const n = units.length;
    if (n > this.cellOf.length) {
      const cap = Math.max(n, this.cellOf.length * 2);
      this.items = new Int32Array(cap);
      this.cellOf = new Int32Array(cap);
    }
    const counts = this.counts;
    counts.fill(0);
    let size = 0;
    for (let i = 0; i < n; i++) {
      const u = units[i];
      if (!u.alive || u.team !== team) {
        this.cellOf[i] = -1;
        continue;
      }
      const c = this.row(u.z) * this.cols + this.col(u.x);
      this.cellOf[i] = c;
      counts[c]++;
      size++;
    }
    const starts = this.starts;
    let acc = 0;
    for (let c = 0; c < counts.length; c++) {
      starts[c] = acc;
      acc += counts[c];
      counts[c] = 0;
    }
    starts[counts.length] = acc;
    for (let i = 0; i < n; i++) {
      const c = this.cellOf[i];
      if (c < 0) continue;
      this.items[starts[c] + counts[c]++] = i;
    }
    this.size = size;
  }

  /** Write indices of units in cells overlapping the square around (x, z) into `out`. Returns the count. */
  query(x: number, z: number, radius: number, out: Int32Array): number {
    if (this.size === 0) return 0;
    const c0 = this.col(x - radius);
    const c1 = this.col(x + radius);
    const r0 = this.row(z - radius);
    const r1 = this.row(z + radius);
    let n = 0;
    const max = out.length;
    for (let r = r0; r <= r1; r++) {
      const base = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        const cell = base + c;
        const end = this.starts[cell + 1];
        for (let k = this.starts[cell]; k < end; k++) {
          if (n >= max) return n;
          out[n++] = this.items[k];
        }
      }
    }
    return n;
  }
}
