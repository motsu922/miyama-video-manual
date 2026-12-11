import type { CraterShape } from '../data/weapons';

/** セルの材質。0は空。値の追加は末尾に行う（シリアライズ互換のため） */
export const Material = {
  Empty: 0,
  Grass: 1,
  Dirt: 2,
  Rock: 3,
  Sand: 4,
} as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CarveResult {
  removed: number;
  removedByMaterial: [number, number, number, number, number];
  bounds: Rect | null;
}

export interface SerializedTerrain {
  width: number;
  height: number;
  /** RLE(値, 連長varint) → base64 */
  data: string;
}

/**
 * ピクセルマスク方式の地形。1セル = 1ワールドpx。
 * 当たり判定・描画ともこのマスクを唯一の真実とするため、破壊形状と当たり判定が一致する。
 */
export class Terrain {
  readonly width: number;
  readonly height: number;
  readonly cells: Uint8Array;
  /** 描画側が再描画すべき領域（ロジック側は使用しない） */
  dirty: Rect | null = null;
  destroyedTotal = 0;

  constructor(width: number, height: number, cells?: Uint8Array) {
    this.width = width;
    this.height = height;
    this.cells = cells ?? new Uint8Array(width * height);
  }

  get(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return Material.Empty;
    return this.cells[iy * this.width + ix];
  }

  isSolid(x: number, y: number): boolean {
    return this.get(x, y) !== Material.Empty;
  }

  set(x: number, y: number, m: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.cells[y * this.width + x] = m;
  }

  /** (x, fromY) から下方向に最初の固体セルのy。無ければ -1 */
  firstSolidBelow(x: number, fromY: number): number {
    const ix = Math.floor(x);
    if (ix < 0 || ix >= this.width) return -1;
    for (let y = Math.max(0, Math.floor(fromY)); y < this.height; y++) {
      if (this.cells[y * this.width + ix] !== Material.Empty) return y;
    }
    return -1;
  }

  /** 円形を基本とした破壊。形状は武器ごとに指定。rockPower未満の距離比でのみ岩を削る。 */
  carve(cx: number, cy: number, radius: number, shape: CraterShape = 'circle', rockPower = 1): CarveResult {
    const result: CarveResult = { removed: 0, removedByMaterial: [0, 0, 0, 0, 0], bounds: null };
    if (radius <= 0) return result;
    let rx = radius;
    let ryUp = radius;
    let ryDown = radius;
    if (shape === 'wide') {
      rx = radius * 1.4;
      ryUp = ryDown = radius * 0.7;
    } else if (shape === 'drill') {
      rx = radius * 0.9;
      ryUp = radius * 0.8;
      ryDown = radius * 1.45;
    }
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ryUp));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ryDown));
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      const ry = dy < 0 ? ryUp : ryDown;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const d = Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
        if (d > 1) continue;
        const idx = y * this.width + x;
        const m = this.cells[idx];
        if (m === Material.Empty) continue;
        if (m === Material.Rock && d > rockPower) continue;
        this.cells[idx] = Material.Empty;
        result.removed++;
        result.removedByMaterial[m]++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (result.removed > 0) {
      result.bounds = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
      this.markDirty(result.bounds);
      this.destroyedTotal += result.removed;
    }
    return result;
  }

  markDirty(r: Rect): void {
    if (!this.dirty) {
      this.dirty = { ...r };
      return;
    }
    const x0 = Math.min(this.dirty.x, r.x);
    const y0 = Math.min(this.dirty.y, r.y);
    const x1 = Math.max(this.dirty.x + this.dirty.w, r.x + r.w);
    const y1 = Math.max(this.dirty.y + this.dirty.h, r.y + r.h);
    this.dirty = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  countSolid(): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] !== 0) n++;
    return n;
  }

  clone(): Terrain {
    const t = new Terrain(this.width, this.height, this.cells.slice());
    t.destroyedTotal = this.destroyedTotal;
    return t;
  }

  /** FNV-1a ハッシュ（同一性検証用） */
  hash(): number {
    let h = 2166136261;
    const c = this.cells;
    for (let i = 0; i < c.length; i++) {
      h ^= c[i];
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  serialize(): SerializedTerrain {
    const bytes: number[] = [];
    const c = this.cells;
    let i = 0;
    while (i < c.length) {
      const v = c[i];
      let run = 1;
      while (i + run < c.length && c[i + run] === v) run++;
      bytes.push(v);
      let r = run;
      while (r >= 0x80) {
        bytes.push((r & 0x7f) | 0x80);
        r >>>= 7;
      }
      bytes.push(r);
      i += run;
    }
    let bin = '';
    for (let j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j]);
    return { width: this.width, height: this.height, data: btoa(bin) };
  }

  static deserialize(s: SerializedTerrain): Terrain {
    const bin = atob(s.data);
    const cells = new Uint8Array(s.width * s.height);
    let p = 0;
    let o = 0;
    while (p < bin.length) {
      const v = bin.charCodeAt(p++);
      let run = 0;
      let shift = 0;
      for (;;) {
        const b = bin.charCodeAt(p++);
        run |= (b & 0x7f) << shift;
        if (b < 0x80) break;
        shift += 7;
      }
      cells.fill(v, o, o + run);
      o += run;
    }
    return new Terrain(s.width, s.height, cells);
  }
}
