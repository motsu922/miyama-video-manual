import { Material } from '../terrain/terrain';
import type { Rect, Terrain } from '../terrain/terrain';

type RGB = [number, number, number];

const hex = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];

/** 材質ごとの3段階パレット（ドット絵の質感） */
const PAL: Record<number, RGB[]> = {
  [Material.Grass]: [hex(0x3f8f3a), hex(0x56b04a), hex(0x2f6e2f)],
  [Material.Dirt]: [hex(0x8a5a36), hex(0x9e6a40), hex(0x6f4529)],
  [Material.Rock]: [hex(0x6b6f7d), hex(0x83889a), hex(0x4f5260)],
  [Material.Sand]: [hex(0xc9a66b), hex(0xdcbb80), hex(0xa98852)],
};
const GRASS_TOP = hex(0xa6e85c);
const GRASS_TOP2 = hex(0x7ccf4e);
const EDGE_DARK = hex(0x22160f);
const ROCK_EDGE = hex(0x2a2b33);

function hash2(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * 地形マスクをピクセル単位でキャンバスへ描画する。破壊時は変化領域のみ再描画。
 * 爆発で焦げた周辺は scorch 値で暗くする（見た目のみ、当たり判定はマスク準拠）。
 */
export class TerrainPainter {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private terrain: Terrain;
  private scorch: Uint8Array;

  constructor(terrain: Terrain, canvas?: HTMLCanvasElement) {
    this.terrain = terrain;
    this.canvas = canvas ?? document.createElement('canvas');
    this.canvas.width = terrain.width;
    this.canvas.height = terrain.height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false })!;
    this.scorch = new Uint8Array(terrain.width * terrain.height);
    this.paint({ x: 0, y: 0, w: terrain.width, h: terrain.height });
  }

  /** 爆発による焦げ跡（周辺セルを暗く） */
  addScorch(cx: number, cy: number, r: number) {
    const t = this.terrain;
    const R = r + 4;
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(t.height, cy + R); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(t.width, cx + R); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > R) continue;
        const v = Math.round(150 * (1 - Math.max(0, d - r + 2) / 6));
        const i = y * t.width + x;
        if (v > this.scorch[i]) this.scorch[i] = Math.min(255, v);
      }
  }

  paint(r: Rect) {
    const t = this.terrain;
    const x0 = Math.max(0, r.x - 2);
    const y0 = Math.max(0, r.y - 2);
    const x1 = Math.min(t.width, r.x + r.w + 2);
    const y1 = Math.min(t.height, r.y + r.h + 2);
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 || h <= 0) return;
    const img = this.ctx.createImageData(w, h);
    const d = img.data;
    const cells = t.cells;
    const W = t.width;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const m = cells[y * W + x];
        const o = ((y - y0) * w + (x - x0)) * 4;
        if (m === 0) {
          d[o + 3] = 0;
          continue;
        }
        const up = y > 0 ? cells[(y - 1) * W + x] : 0;
        const up2 = y > 1 ? cells[(y - 2) * W + x] : 0;
        const down = y < t.height - 1 ? cells[(y + 1) * W + x] : 0;
        const left = x > 0 ? cells[y * W + x - 1] : 0;
        const right = x < W - 1 ? cells[y * W + x + 1] : 0;
        let c: RGB;
        const pal = PAL[m] ?? PAL[Material.Dirt];
        if (m === Material.Rock) {
          // 岩はブロック状の模様
          const hb = hash2(Math.floor(x / 4) + (Math.floor(y / 3) % 2) * 2, Math.floor(y / 3));
          const hp = hash2(x, y);
          c = hb > 0.66 ? pal[1] : hb < 0.22 ? pal[2] : pal[0];
          if (hp > 0.93) c = pal[2];
          if (y % 3 === 0 && hash2(Math.floor(x / 4), y) > 0.5) c = pal[2];
        } else if (m === Material.Grass) {
          const hp = hash2(x, y);
          c = hp > 0.75 ? pal[1] : hp < 0.15 ? pal[2] : pal[0];
          if (up === 0) c = GRASS_TOP;
          else if (up2 === 0 && hp > 0.35) c = GRASS_TOP2;
        } else {
          const hp = hash2(x, y);
          const hb = hash2(Math.floor(x / 3), Math.floor(y / 2));
          c = hp > 0.88 ? pal[1] : hp < 0.1 || hb < 0.12 ? pal[2] : pal[0];
          // 深さで少し暗く
          if (up === 0 && m === Material.Dirt) c = pal[1];
        }
        let rr = c[0];
        let gg = c[1];
        let bb = c[2];
        const edge = down === 0 || left === 0 || right === 0 || (up === 0 && m !== Material.Grass);
        if (edge) {
          const e = m === Material.Rock ? ROCK_EDGE : EDGE_DARK;
          rr = e[0];
          gg = e[1];
          bb = e[2];
        }
        // 縦方向の大きなグラデーション（奥行き感）
        const shade = 1 - Math.min(0.28, (y / t.height) * 0.3);
        const s = this.scorch[y * W + x] / 255;
        const k = shade * (1 - s * 0.75);
        d[o] = rr * k + s * 18;
        d[o + 1] = gg * k;
        d[o + 2] = bb * k;
        d[o + 3] = 255;
      }
    }
    this.ctx.putImageData(img, x0, y0);
  }
}
