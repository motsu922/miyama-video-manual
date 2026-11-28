import type { HitTable } from '../data/hit';
import type { TankDef } from '../data/tanks';
import type { WarheadDef } from '../data/weapons';

export type HitType = 'blast' | 'near' | 'direct' | 'weak';

export interface DamageTarget {
  id: number;
  x: number;
  y: number;
  facing: 1 | -1;
  def: TankDef;
}

export interface HitResult {
  hitType: HitType;
  multiplier: number;
  damage: number;
  distance: number;
}

/** 点と戦車矩形の距離（内部なら0） */
export function distanceToHitbox(t: DamageTarget, px: number, py: number): number {
  const hw = t.def.hitbox.w / 2;
  const cx = Math.max(t.x - hw, Math.min(t.x + hw, px));
  const cy = Math.max(t.y - t.def.hitbox.h, Math.min(t.y, py));
  return Math.hypot(px - cx, py - cy);
}

/** 弱点判定。機体ローカル座標（前方が正）へ変換して判定 */
export function hitsWeakPoint(t: DamageTarget, px: number, py: number, padding: number): boolean {
  const lx = (px - t.x) * t.facing;
  const ly = py - t.y;
  return t.def.weakPoints.some(
    (r) => lx >= r.x - padding && lx <= r.x + r.w + padding && ly >= r.y - padding && ly <= r.y + r.h + padding,
  );
}

/**
 * 命中区分とダメージを計算する。
 * - 直撃: 弾が戦車の矩形に接触。弱点矩形内なら弱点精密命中
 * - 至近弾: 矩形から nearMissRange 以内
 * - 爆風: blastRadius 以内。距離に応じて blastMax から0へ線形減衰
 */
export function computeHit(
  target: DamageTarget,
  impact: { x: number; y: number; directTankId?: number },
  warhead: WarheadDef,
  attackerFirepower: number,
  table: HitTable,
): HitResult | null {
  let hitType: HitType;
  let multiplier: number;
  let distance = 0;
  if (impact.directTankId === target.id) {
    if (hitsWeakPoint(target, impact.x, impact.y, table.weakPointPadding)) {
      hitType = 'weak';
      multiplier = table.weakPoint;
    } else {
      hitType = 'direct';
      multiplier = table.direct;
    }
  } else {
    distance = distanceToHitbox(target, impact.x, impact.y);
    if (distance <= table.nearMissRange) {
      hitType = 'near';
      multiplier = table.nearMiss;
    } else if (distance < warhead.blastRadius) {
      hitType = 'blast';
      const span = Math.max(1, warhead.blastRadius - table.nearMissRange);
      multiplier = table.blastMax * (1 - (distance - table.nearMissRange) / span);
    } else {
      return null;
    }
  }
  const damage = Math.round(warhead.damage * multiplier * attackerFirepower * target.def.armor);
  if (damage <= 0) return null;
  return { hitType, multiplier, damage, distance };
}
