import { Rng } from '../core/rng';

/** 1Dバリューノイズ（決定論的） */
export class ValueNoise1D {
  private values: Float32Array;
  constructor(rng: Rng, size = 512) {
    this.values = new Float32Array(size);
    for (let i = 0; i < size; i++) this.values[i] = rng.next() * 2 - 1;
  }
  sample(x: number): number {
    const n = this.values.length;
    const i0 = Math.floor(x);
    const f = x - i0;
    const a = this.values[((i0 % n) + n) % n];
    const b = this.values[(((i0 + 1) % n) + n) % n];
    const t = f * f * (3 - 2 * f);
    return a + (b - a) * t;
  }
  fbm(x: number, octaves: number): number {
    let sum = 0;
    let amp = 1;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += this.sample(x * freq + o * 31.7) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }
}

/** 2Dバリューノイズ（岩盤の分布などに使用） */
export class ValueNoise2D {
  private values: Float32Array;
  private size: number;
  constructor(rng: Rng, size = 128) {
    this.size = size;
    this.values = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) this.values[i] = rng.next();
  }
  private v(ix: number, iy: number): number {
    const s = this.size;
    return this.values[(((iy % s) + s) % s) * s + (((ix % s) + s) % s)];
  }
  sample(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = this.v(ix, iy);
    const b = this.v(ix + 1, iy);
    const c = this.v(ix, iy + 1);
    const d = this.v(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
}
