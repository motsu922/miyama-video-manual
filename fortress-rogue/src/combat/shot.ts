import { FIXED_DT } from '../data/balance';
import { WEAPONS } from '../data/weapons';
import type { WarheadDef } from '../data/weapons';
import { stepProjectile } from '../physics/projectile';
import type { Collision, PhysicsEnv, Projectile } from '../physics/projectile';
import { BEHAVIORS } from './weaponBehaviors';

export interface ImpactEvent {
  projectile: Projectile;
  collision: Collision;
}

export interface AdvanceResult {
  impacts: ImpactEvent[];
  spawned: { parent: Projectile; children: Projectile[] }[];
}

/**
 * 飛翔中の全弾を1固定ステップ進める。戦闘本体とAIシミュレーションの双方がこの関数を使う
 * （AIに特別な物理を与えないため）。
 */
export function advanceProjectiles(
  list: Projectile[],
  env: PhysicsEnv,
  allocId: () => number,
  dt = FIXED_DT,
): AdvanceResult {
  const result: AdvanceResult = { impacts: [], spawned: [] };
  const next: Projectile[] = [];
  for (const p of list) {
    if (!p.alive) continue;
    const weapon = WEAPONS[p.weaponId];
    const col = stepProjectile(p, weapon, env, dt);
    if (col) {
      p.alive = false;
      result.impacts.push({ projectile: p, collision: col });
      continue;
    }
    const behavior = BEHAVIORS[weapon.behavior];
    const replaced = behavior.afterStep?.(p, { weapon, allocId }) ?? null;
    if (replaced) {
      p.alive = false;
      result.spawned.push({ parent: p, children: replaced });
      next.push(...replaced);
    } else {
      next.push(p);
    }
  }
  list.length = 0;
  list.push(...next);
  return result;
}

export interface TracedImpact {
  x: number;
  y: number;
  kind: Collision['kind'];
  tankId?: number;
  warhead: WarheadDef;
  time: number;
}

export interface TraceResult {
  impacts: TracedImpact[];
  /** 各弾の軌跡（練習モードの予測線用）。recordPath=true の時のみ */
  paths: { x: number; y: number }[][];
  apexY: number;
}

/**
 * 地形を変更せずに射撃を最後まで予測する（AI評価・練習モードの予測弾道）。
 */
export function simulateShot(env: PhysicsEnv, initial: Projectile, recordPath = false, pathStride = 3): TraceResult {
  let idSeq = 1_000_000;
  const list: Projectile[] = [{ ...initial }];
  const impacts: TracedImpact[] = [];
  const pathById = new Map<number, { x: number; y: number }[]>();
  const paths: { x: number; y: number }[][] = [];
  let apexY = initial.y;
  if (recordPath) {
    const first = [{ x: initial.x, y: initial.y }];
    pathById.set(initial.id, first);
    paths.push(first);
  }
  let step = 0;
  while (list.length > 0 && step < 5000) {
    step++;
    const r = advanceProjectiles(list, env, () => idSeq++);
    for (const s of r.spawned) {
      if (recordPath) {
        for (const c of s.children) {
          const path = [{ x: c.x, y: c.y }];
          pathById.set(c.id, path);
          paths.push(path);
        }
      }
    }
    for (const im of r.impacts) {
      if (recordPath) pathById.get(im.projectile.id)?.push({ x: im.collision.x, y: im.collision.y });
      impacts.push({
        x: im.collision.x,
        y: im.collision.y,
        kind: im.collision.kind,
        tankId: im.collision.kind === 'tank' ? im.collision.tankId : undefined,
        warhead: im.projectile.warhead,
        time: im.projectile.t,
      });
    }
    for (const p of list) {
      if (p.y < apexY) apexY = p.y;
      if (recordPath && step % pathStride === 0) pathById.get(p.id)?.push({ x: p.x, y: p.y });
    }
  }
  return { impacts, paths, apexY };
}
