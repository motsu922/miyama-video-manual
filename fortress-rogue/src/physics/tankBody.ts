import {
  OUT_OF_STAGE_MARGIN,
  SLOPE_PROBE_PX,
  SNAP_DOWN_PX,
  TANK_FALL_GRAVITY,
  TANK_FALL_MAX_SPEED,
} from '../data/balance';
import type { Terrain } from '../terrain/terrain';

/** 戦車の物理状態（接地・落下・移動）。ロジック専用で描画には依存しない。 */
export interface TankBody {
  x: number; // 接地点の中心x
  y: number; // 接地点のy（このyの行が地面）
  vy: number;
  grounded: boolean;
  slope: number; // 地面の傾き（ラジアン、描画用）
  halfSpan: number; // 支持判定に使う半幅
  fellOut: boolean;
}

const CLIMB_SCAN = 14;

export function hasSupport(terrain: Terrain, x: number, y: number, half: number): boolean {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  for (let c = ix - half; c <= ix + half; c++) {
    if (terrain.isSolid(c, iy)) return true;
  }
  return false;
}

/** 支持範囲内の各列について、yRef-CLIMB_SCAN から下向きに最初の地面を探し、最も高い位置を返す。無ければ Infinity */
export function groundAt(terrain: Terrain, x: number, yRef: number, half: number): number {
  const ix = Math.floor(x);
  const from = Math.floor(yRef) - CLIMB_SCAN;
  let best = Infinity;
  for (let c = ix - half; c <= ix + half; c++) {
    const g = terrain.firstSolidBelow(c, from);
    if (g >= 0 && g < best) best = g;
  }
  return best;
}

/** 点の地表（描画用の傾き計算） */
function surfaceAt(terrain: Terrain, x: number, yRef: number): number {
  const g = terrain.firstSolidBelow(x, Math.floor(yRef) - CLIMB_SCAN);
  return g < 0 ? yRef + 8 : Math.min(g, yRef + 8);
}

export function updateSlope(body: TankBody, terrain: Terrain): void {
  if (!body.grounded) return;
  const l = surfaceAt(terrain, body.x - body.halfSpan, body.y);
  const r = surfaceAt(terrain, body.x + body.halfSpan, body.y);
  const s = Math.atan2(r - l, body.halfSpan * 2);
  body.slope = Math.max(-0.6, Math.min(0.6, s));
}

/**
 * 落下処理を1ステップ進める。足場が無ければ重力で落下し、1pxずつ接地判定（すり抜け防止）。
 * @returns 落下でステージ外へ出た場合 true
 */
export function settleStep(body: TankBody, terrain: Terrain, dt: number): boolean {
  if (body.fellOut) return false;
  if (hasSupport(terrain, body.x, body.y, body.halfSpan)) {
    if (!body.grounded) {
      body.grounded = true;
      body.vy = 0;
    }
    updateSlope(body, terrain);
    return false;
  }
  body.grounded = false;
  body.vy = Math.min(TANK_FALL_MAX_SPEED, body.vy + TANK_FALL_GRAVITY * dt);
  let remaining = body.vy * dt;
  while (remaining > 0) {
    const stepPx = Math.min(1, remaining);
    body.y += stepPx;
    remaining -= stepPx;
    if (hasSupport(terrain, body.x, body.y, body.halfSpan)) {
      body.y = Math.floor(body.y);
      body.grounded = true;
      body.vy = 0;
      updateSlope(body, terrain);
      break;
    }
  }
  if (body.y > terrain.height + OUT_OF_STAGE_MARGIN) {
    body.fellOut = true;
    return true;
  }
  return false;
}

export interface MoveParams {
  speed: number;
  climbMaxDeg: number;
}

/**
 * 地形に沿って水平移動を1ステップ行う。登坂角を超える斜面・壁では停止。
 * 崖の外へ進むと支持を失い、settleStep で落下する（移動による落下リスク）。
 * @returns 実際に移動した水平距離
 */
export function moveStep(body: TankBody, terrain: Terrain, dir: -1 | 1, params: MoveParams, dt: number): number {
  if (!body.grounded || body.fellOut) return 0;
  const half = body.halfSpan;
  const minX = half + 1;
  const maxX = terrain.width - half - 2;
  let nx = body.x + dir * params.speed * dt;
  nx = Math.max(minX, Math.min(maxX, nx));
  if (nx === body.x) return 0;
  const maxRise = Math.tan((params.climbMaxDeg * Math.PI) / 180);
  // 進行方向の少し先の地面で傾斜をチェック
  const probe = groundAt(terrain, body.x + dir * SLOPE_PROBE_PX, body.y, half);
  if (probe !== Infinity && (body.y - probe) / SLOPE_PROBE_PX > maxRise) return 0;
  const g = groundAt(terrain, nx, body.y, half);
  if (g !== Infinity && body.y - g > maxRise * Math.abs(nx - body.x) + 1.01) return 0;
  const moved = Math.abs(nx - body.x);
  body.x = nx;
  if (g !== Infinity && g <= body.y + SNAP_DOWN_PX) {
    body.y = g;
  }
  // 支持が無ければ次の settleStep で落下が始まる
  if (!hasSupport(terrain, body.x, body.y, half)) body.grounded = false;
  else updateSlope(body, terrain);
  return moved;
}

/** 現在位置から地面へ落として配置する（初期配置用） */
export function dropToGround(body: TankBody, terrain: Terrain): void {
  const g = groundAt(terrain, body.x, -1000, body.halfSpan);
  body.y = g === Infinity ? terrain.height + OUT_OF_STAGE_MARGIN + 1 : g;
  body.grounded = g !== Infinity;
  body.vy = 0;
  updateSlope(body, terrain);
}
