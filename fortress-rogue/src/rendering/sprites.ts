import { PILOT_LIST } from '../data/pilots';
import type { PortraitDef } from '../data/pilots';
import { TANK_LIST } from '../data/tanks';
import type { ChassisId, TankId } from '../data/tanks';
import { METAL, METAL_DARK, METAL_HI, OUTLINE, TEAM_PALETTES, TREAD_DARK, TREAD_MID, WHEEL } from './palette';
import type { TeamPalette } from './palette';

/** 戦車スプライトのキャンバスサイズ。原点は下端中央（接地点）。 */
export const TANK_W = 40;
export const TANK_H = 28;

/** 小さなドット描画ヘルパー（アンチエイリアス無し） */
class PixelCanvas {
  readonly w: number;
  readonly h: number;
  readonly px: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: string | null) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  /** 角を1px落とした矩形 */
  round(x: number, y: number, w: number, h: number, c: string) {
    this.rect(x + 1, y, w - 2, h, c);
    this.rect(x, y + 1, w, h - 2, c);
  }
  hline(x0: number, x1: number, y: number, c: string) {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  /** 透明ピクセルのうち不透明に隣接するものを輪郭色で塗る */
  outline(c = OUTLINE) {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * this.w + x);
      }
    for (const i of add) this.px[i] = c;
  }
  map(fn: (c: string) => string) {
    for (let i = 0; i < this.px.length; i++) if (this.px[i]) this.px[i] = fn(this.px[i]!);
  }
  toCanvas(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext('2d')!;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y * this.w + x];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }
    return cv;
  }
}

function treads(p: PixelCanvas, x: number, y: number, w: number, h: number, frame: number, wheelGap = 4) {
  p.round(x, y, w, h, TREAD_DARK);
  p.hline(x + 1, x + w - 2, y, TREAD_MID);
  for (let i = x + 2 + (frame % 2) * 2; i < x + w - 2; i += wheelGap) {
    p.set(i, y + Math.floor(h / 2), WHEEL);
    if (h >= 6) p.set(i, y + Math.floor(h / 2) - 1, WHEEL);
  }
  // 履帯の凹凸（フレームで流れる）
  for (let i = x + 1 + (frame % 2); i < x + w - 1; i += 2) p.set(i, y + h - 1, TREAD_MID);
}

function drawStorm(p: PixelCanvas, c: TeamPalette, frame: number) {
  treads(p, 7, 22, 27, 6, frame);
  // 車体（前方=右が傾斜）
  p.rect(6, 17, 27, 5, c.mid);
  p.hline(6, 32, 17, c.light);
  p.hline(7, 31, 18, c.hi);
  p.hline(6, 32, 21, c.dark);
  p.set(33, 18, c.mid);
  p.set(33, 19, c.mid);
  p.set(34, 19, c.dark);
  p.rect(9, 19, 3, 1, c.accent); // ライト
  // 砲塔
  p.round(14, 11, 13, 6, c.light);
  p.hline(15, 25, 11, c.hi);
  p.hline(14, 26, 16, c.mid);
  p.rect(16, 11, 5, 1, c.accent); // ハッチ（弱点）
  p.set(26, 13, c.dark);
  // アンテナ
  for (let y = 5; y < 11; y++) p.set(13, y, METAL_HI);
  p.set(13, 4, c.accent);
}

function drawVulcan(p: PixelCanvas, c: TeamPalette, frame: number) {
  treads(p, 4, 21, 33, 7, frame, 5);
  // 重装甲の車体
  p.rect(3, 14, 35, 7, c.mid);
  p.hline(3, 37, 14, c.light);
  p.hline(4, 36, 15, c.hi);
  p.rect(3, 19, 35, 2, c.dark);
  for (let x = 8; x < 36; x += 6) p.rect(x, 16, 1, 3, c.dark); // 装甲板の継ぎ目
  // 後部機関（弱点）＋排気口
  p.rect(4, 9, 8, 6, METAL);
  p.hline(4, 11, 9, METAL_HI);
  p.rect(5, 11, 2, 2, c.accent);
  p.rect(8, 11, 2, 2, c.accent);
  p.rect(5, 6, 2, 3, METAL_DARK);
  p.rect(9, 7, 2, 2, METAL_DARK);
  // 大型砲塔
  p.rect(13, 8, 17, 7, c.light);
  p.hline(13, 29, 8, c.hi);
  p.rect(13, 13, 17, 2, c.mid);
  p.rect(26, 9, 3, 3, c.dark);
  p.rect(16, 10, 6, 1, c.dark);
}

function drawPhantom(p: PixelCanvas, c: TeamPalette, frame: number) {
  treads(p, 9, 24, 22, 4, frame, 3);
  // 低く鋭いウェッジ車体
  p.rect(6, 20, 27, 4, c.mid);
  p.hline(8, 33, 19, c.light);
  p.hline(9, 31, 20, c.hi);
  p.hline(33, 36, 21, c.light);
  p.hline(33, 37, 22, c.mid);
  p.hline(6, 36, 23, c.dark);
  // 尾翼
  p.rect(5, 15, 2, 5, c.light);
  p.rect(7, 17, 2, 3, c.mid);
  p.set(5, 14, c.accent);
  // キャノピー
  p.rect(11, 18, 6, 1, c.accent);
  // センサードーム（弱点）
  p.round(18, 15, 8, 4, c.light);
  p.hline(19, 24, 15, c.hi);
  p.rect(20, 16, 3, 2, c.accent);
}

const DRAWERS: Record<ChassisId, (p: PixelCanvas, c: TeamPalette, frame: number) => void> = {
  storm: drawStorm,
  vulcan: drawVulcan,
  phantom: drawPhantom,
};

/** 砲身テクスチャ（原点=支点） */
const BARREL: Record<ChassisId, { len: number; thick: number }> = {
  storm: { len: 13, thick: 3 },
  vulcan: { len: 16, thick: 4 },
  phantom: { len: 15, thick: 2 },
};

function darken(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.floor(((n >> 16) & 255) * f);
  const g = Math.floor(((n >> 8) & 255) * f);
  const b = Math.floor((n & 255) * f);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function tankTextureKey(id: TankId, team: number, frame: number | 'wreck') {
  return `tank_${id}_${team}_${frame}`;
}
export function barrelTextureKey(id: TankId, team: number) {
  return `barrel_${id}_${team}`;
}

export interface GeneratedTexture {
  key: string;
  canvas: HTMLCanvasElement;
}

export function generateTankTextures(): GeneratedTexture[] {
  const out: GeneratedTexture[] = [];
  for (const def of TANK_LIST) {
    const id = def.id;
    const chassis = def.chassis;
    const palettes: TeamPalette[] = def.palette ? [def.palette, TEAM_PALETTES[1], TEAM_PALETTES[2]] : TEAM_PALETTES;
    palettes.forEach((pal, team) => {
      for (const frame of [0, 1] as const) {
        const p = new PixelCanvas(TANK_W, TANK_H);
        DRAWERS[chassis](p, pal, frame);
        p.outline();
        out.push({ key: tankTextureKey(id, team, frame), canvas: p.toCanvas() });
      }
      // 撃破後の残骸
      const w = new PixelCanvas(TANK_W, TANK_H);
      DRAWERS[chassis](w, pal, 0);
      w.outline();
      w.map((c) => (c === OUTLINE ? c : darken(c, 0.32)));
      for (let i = 0; i < 18; i++) w.set(8 + ((i * 7) % 24), 12 + ((i * 5) % 12), w.get(8 + ((i * 7) % 24), 12 + ((i * 5) % 12)) ? '#1a120e' : null);
      out.push({ key: tankTextureKey(id, team, 'wreck'), canvas: w.toCanvas() });
      // 砲身
      const b = BARREL[chassis];
      const bp = new PixelCanvas(b.len + 2, b.thick + 2);
      bp.rect(1, 1, b.len, b.thick, METAL);
      bp.hline(1, b.len, 1, METAL_HI);
      if (b.thick > 2) bp.hline(1, b.len, b.thick, METAL_DARK);
      bp.rect(b.len - 2, 1, 2, b.thick, pal.light); // 砲口リング
      bp.outline();
      out.push({ key: barrelTextureKey(id, team), canvas: bp.toCanvas() });
    });
  }
  return out;
}

export const PORTRAIT_SIZE = 32;
export function pilotTextureKey(id: string) {
  return `pilot_${id}`;
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${((1 << 24) | (c((n >> 16) & 255) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).slice(1)}`;
}

/** パイロットのドット絵バストアップ（32x32）を生成 */
function drawPortrait(d: PortraitDef): PixelCanvas {
  const p = new PixelCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
  const skinS = shade(d.skin, 0.82);
  const hairS = shade(d.hair, 0.7);
  const hairH = shade(d.hair, 1.25);
  // 肩・パイロットスーツ
  p.round(4, 25, 24, 7, d.suit);
  p.hline(5, 26, 25, shade(d.suit, 1.3));
  p.rect(13, 25, 6, 2, shade(d.suit, 0.7));
  p.rect(14, 22, 4, 3, skinS); // 首
  // 後ろ髪（ロング・ポニー）
  if (d.hairStyle === 'long') {
    p.rect(8, 9, 16, 17, hairS);
  }
  if (d.hairStyle === 'pony') p.rect(22, 10, 4, 12, hairS);
  // 顔
  p.round(10, 8, 12, 15, d.skin);
  p.rect(10, 18, 1, 3, skinS);
  p.rect(21, 18, 1, 3, skinS);
  p.hline(12, 19, 22, skinS);
  // 目・口
  p.rect(12, 15, 2, 2, d.eye);
  p.rect(18, 15, 2, 2, d.eye);
  p.set(12, 15, '#ffffff');
  p.set(18, 15, '#ffffff');
  p.hline(12, 13, 14, hairS);
  p.hline(18, 19, 14, hairS);
  p.hline(15, 16, 20, shade(d.skin, 0.65));
  // 前髪・髪型
  if (d.hairStyle === 'helmet') {
    p.round(8, 5, 16, 9, '#d8d8e0');
    p.hline(9, 22, 6, '#ffffff');
  } else {
    p.round(9, 6, 14, 6, d.hair);
    p.hline(10, 21, 6, hairH);
    if (d.hairStyle === 'spiky') {
      for (let x = 9; x < 23; x += 3) {
        p.set(x, 5, d.hair);
        p.set(x + 1, 4, d.hair);
      }
      p.rect(10, 12, 2, 2, d.hair);
      p.rect(20, 12, 2, 2, d.hair);
    } else if (d.hairStyle === 'bob') {
      p.rect(8, 9, 3, 12, d.hair);
      p.rect(21, 9, 3, 12, d.hair);
      p.hline(11, 20, 12, d.hair);
    } else if (d.hairStyle === 'long') {
      p.rect(8, 9, 3, 14, d.hair);
      p.rect(21, 9, 3, 14, d.hair);
      p.rect(11, 12, 4, 2, d.hair);
    } else if (d.hairStyle === 'pony') {
      p.rect(9, 10, 2, 5, d.hair);
      p.rect(13, 12, 7, 1, d.hair);
    } else {
      p.rect(9, 10, 2, 4, d.hair);
      p.rect(21, 10, 2, 4, d.hair);
      p.rect(12, 12, 5, 1, d.hair);
    }
  }
  // アクセサリー
  switch (d.accessory) {
    case 'goggles':
      p.hline(9, 22, 9, '#3a3a48');
      p.rect(11, 8, 4, 3, '#7af0ff');
      p.rect(17, 8, 4, 3, '#7af0ff');
      break;
    case 'scar':
      p.set(19, 17, '#a04040');
      p.set(20, 18, '#a04040');
      p.set(19, 19, '#a04040');
      break;
    case 'headset':
      p.rect(8, 13, 2, 5, '#3a3a48');
      p.set(10, 19, '#3a3a48');
      p.hline(11, 13, 20, '#3a3a48');
      p.set(14, 20, '#ff5a5a');
      break;
    case 'visor':
      p.hline(10, 21, 15, '#ff4d6a');
      p.hline(10, 21, 16, shade('#ff4d6a', 0.7));
      break;
    case 'eyepatch':
      p.rect(17, 14, 4, 3, '#101014');
      p.hline(10, 21, 13, '#101014');
      break;
  }
  p.outline();
  return p;
}

export function generatePilotTextures(): GeneratedTexture[] {
  return PILOT_LIST.map((pl) => ({ key: pilotTextureKey(pl.id), canvas: drawPortrait(pl.portrait).toCanvas() }));
}

/** エフェクト用テクスチャ（こちらはドット制約なし、滑らかに補間する） */
export function generateFxTextures(): GeneratedTexture[] {
  const out: GeneratedTexture[] = [];
  const mk = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d')!);
    out.push({ key, canvas: cv });
  };
  mk('fx_glow', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  mk('fx_core', 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  });
  mk('fx_ring', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 40, 64, 64, 63);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  mk('fx_smoke', 32, 32, (ctx) => {
    for (let i = 0; i < 6; i++) {
      const x = 10 + Math.random() * 12;
      const y = 10 + Math.random() * 12;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 10);
      g.addColorStop(0, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    }
  });
  mk('fx_spark', 16, 4, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 16, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 1, 16, 2);
  });
  mk('fx_px', 2, 2, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 2, 2);
  });
  mk('fx_shell', 6, 6, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(1, 0, 4, 6);
    ctx.fillRect(0, 1, 6, 4);
  });
  return out;
}
