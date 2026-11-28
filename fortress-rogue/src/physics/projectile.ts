import {
  COLLISION_SUBSTEP,
  GRAVITY,
  PROJECTILE_MAX_TIME,
  PROJECTILE_SIDE_MARGIN,
  SELF_HIT_ARM_TIME,
  WIND_ACCEL_PER_UNIT,
} from '../data/balance';
import type { WarheadDef, WeaponDef } from '../data/weapons';
import type { Terrain } from '../terrain/terrain';

export interface Projectile {
  id: number;
  ownerId: number;
  weaponId: WeaponDef['id'];
  generation: number; // 0 = 発射弾, 1 = 分裂子弾
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  prevVy: number;
  warhead: WarheadDef;
  alive: boolean;
  /** 発射者（パイロット）による風の影響倍率。既定1 */
  windScale?: number;
}

/** 衝突判定に必要な戦車の矩形情報（読み取り専用ビュー） */
export interface HitboxView {
  id: number;
  x: number; // 接地中心
  y: number; // 接地y
  w: number;
  h: number;
  alive: boolean;
}

export interface PhysicsEnv {
  terrain: Terrain;
  tanks: readonly HitboxView[];
  wind: number;
}

export type Collision =
  | { kind: 'terrain'; x: number; y: number }
  | { kind: 'tank'; x: number; y: number; tankId: number }
  | { kind: 'out'; x: number; y: number };

export function pointInHitbox(t: HitboxView, px: number, py: number): boolean {
  return px >= t.x - t.w / 2 && px <= t.x + t.w / 2 && py >= t.y - t.h && py <= t.y;
}

export function accelerationOf(weapon: WeaponDef, wind: number, windScale = 1): { ax: number; ay: number } {
  return {
    ax: (wind * WIND_ACCEL_PER_UNIT * weapon.windFactor * windScale) / weapon.mass,
    ay: GRAVITY * weapon.gravityScale,
  };
}

/** 発射初速。角度は水平からの仰角(度)、facingで左右。 */
export function launchVelocity(weapon: WeaponDef, angleDeg: number, power: number, facing: 1 | -1) {
  const speed = (weapon.muzzleSpeed * power) / 100;
  const a = (angleDeg * Math.PI) / 180;
  return { vx: Math.cos(a) * speed * facing, vy: -Math.sin(a) * speed };
}

/**
 * 弾を固定タイムステップ dt だけ進める（半陰的オイラー法）。
 * 1ステップの移動線分を COLLISION_SUBSTEP 以下に分割して判定するため、高速弾でもすり抜けない。
 */
export function stepProjectile(p: Projectile, weapon: WeaponDef, env: PhysicsEnv, dt: number): Collision | null {
  const { ax, ay } = accelerationOf(weapon, env.wind, p.windScale ?? 1);
  p.prevVy = p.vy;
  p.vx += ax * dt;
  p.vy += ay * dt;
  const x0 = p.x;
  const y0 = p.y;
  const dx = p.vx * dt;
  const dy = p.vy * dt;
  const len = Math.hypot(dx, dy);
  const n = Math.max(1, Math.ceil(len / COLLISION_SUBSTEP));
  const armed = p.t >= SELF_HIT_ARM_TIME;
  p.t += dt;
  const terrain = env.terrain;
  for (let i = 1; i <= n; i++) {
    const sx = x0 + (dx * i) / n;
    const sy = y0 + (dy * i) / n;
    for (const tank of env.tanks) {
      if (!tank.alive) continue;
      if (!armed && tank.id === p.ownerId) continue;
      if (pointInHitbox(tank, sx, sy)) {
        p.x = sx;
        p.y = sy;
        return { kind: 'tank', x: sx, y: sy, tankId: tank.id };
      }
    }
    if (terrain.isSolid(sx, sy)) {
      p.x = sx;
      p.y = sy;
      return { kind: 'terrain', x: sx, y: sy };
    }
    if (sy > terrain.height + 40 || sx < -PROJECTILE_SIDE_MARGIN || sx > terrain.width + PROJECTILE_SIDE_MARGIN) {
      p.x = sx;
      p.y = sy;
      return { kind: 'out', x: sx, y: sy };
    }
  }
  p.x = x0 + dx;
  p.y = y0 + dy;
  if (p.t > PROJECTILE_MAX_TIME) return { kind: 'out', x: p.x, y: p.y };
  return null;
}
