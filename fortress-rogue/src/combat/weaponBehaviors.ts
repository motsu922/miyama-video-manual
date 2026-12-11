import type { BehaviorId, WeaponDef } from '../data/weapons';
import type { Projectile } from '../physics/projectile';

/**
 * 弾の振る舞い拡張ポイント。
 * 将来の貫通弾・跳弾・電撃弾・重力弾・メテオ弾は、ここに BehaviorId と処理を追加し、
 * WeaponDef.behavior で参照するだけで追加できる。
 */
export interface BehaviorContext {
  weapon: WeaponDef;
  allocId: () => number;
}

export interface WeaponBehavior {
  /** 物理ステップ後（衝突なし時）に呼ばれる。返した配列で弾を置き換える（分裂など）。null なら変化なし */
  afterStep?(p: Projectile, ctx: BehaviorContext): Projectile[] | null;
}

const standard: WeaponBehavior = {};

const split: WeaponBehavior = {
  afterStep(p, { weapon, allocId }) {
    const s = weapon.split;
    if (!s || p.generation !== 0) return null;
    const trigger = s.trigger === 'apex' ? p.prevVy < 0 && p.vy >= 0 : p.t >= s.triggerTime;
    if (!trigger) return null;
    const base = Math.atan2(p.vy, p.vx);
    const speed = Math.hypot(p.vx, p.vy) * s.speedScale;
    const spread = (s.spreadDeg * Math.PI) / 180;
    const children: Projectile[] = [];
    for (let i = 0; i < s.count; i++) {
      const f = s.count === 1 ? 0 : i / (s.count - 1) - 0.5;
      const a = base + f * spread;
      children.push({
        id: allocId(),
        ownerId: p.ownerId,
        weaponId: p.weaponId,
        generation: 1,
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        t: p.t,
        prevVy: Math.sin(a) * speed,
        warhead: s.child,
        alive: true,
        windScale: p.windScale,
      });
    }
    return children;
  },
};

export const BEHAVIORS: Record<BehaviorId, WeaponBehavior> = { standard, split };
