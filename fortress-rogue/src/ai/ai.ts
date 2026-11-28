import { computeHit } from '../combat/damage';
import { simulateShot } from '../combat/shot';
import type { TracedImpact } from '../combat/shot';
import { barrelGeometry, hitboxOf } from '../core/battle';
import type { Battle } from '../core/battle';
import type { Rng } from '../core/rng';
import type { Difficulty, TankState } from '../core/types';
import { FIXED_DT } from '../data/balance';
import { TANKS } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import type { WeaponId } from '../data/weapons';
import type { TankDef } from '../data/tanks';
import { launchVelocity } from '../physics/projectile';
import type { PhysicsEnv, Projectile } from '../physics/projectile';
import { moveStep, settleStep } from '../physics/tankBody';
import type { Terrain } from '../terrain/terrain';

export interface AiProfile {
  angleStep: number;
  powerStep: number;
  aimErrorAngle: number; // 標準偏差(度)
  aimErrorPower: number;
  /** 移動候補（移動力に対する割合） */
  moveOptions: number[];
  moveOnlyIfBlocked: boolean;
  delayWeight: number; // 次回行動順（ディレイ）をどれだけ重視するか
  safetyWeight: number;
  fallKillCheck: boolean;
  robustness: boolean; // 命中可能性（近傍の安定性）を評価
  pickFromTop: number;
}

/** 難易度ごとのAI設定（データ駆動で調整可能） */
export const AI_PROFILES: Record<Difficulty, AiProfile> = {
  easy: {
    angleStep: 6,
    powerStep: 6,
    aimErrorAngle: 4.5,
    aimErrorPower: 6,
    moveOptions: [],
    moveOnlyIfBlocked: true,
    delayWeight: 0,
    safetyWeight: 0,
    fallKillCheck: false,
    robustness: false,
    pickFromTop: 6,
  },
  normal: {
    angleStep: 4,
    powerStep: 4,
    aimErrorAngle: 1.3,
    aimErrorPower: 1.8,
    moveOptions: [-0.6, 0.6],
    moveOnlyIfBlocked: true,
    delayWeight: 0.25,
    safetyWeight: 0.5,
    fallKillCheck: true,
    robustness: true,
    pickFromTop: 2,
  },
  hard: {
    angleStep: 3,
    powerStep: 3,
    aimErrorAngle: 0.35,
    aimErrorPower: 0.5,
    moveOptions: [-1, -0.5, 0.5, 1],
    moveOnlyIfBlocked: false,
    delayWeight: 0.6,
    safetyWeight: 1,
    fallKillCheck: true,
    robustness: true,
    pickFromTop: 1,
  },
};

export interface ShotCandidate {
  weaponId: WeaponId;
  facing: 1 | -1;
  angle: number;
  power: number;
  score: number;
  expectedDamage: number;
  selfDamage: number;
  fallKill: boolean;
}

export interface AiPlan {
  moveTargetX: number | null;
  shot: ShotCandidate | null;
  thinkMs: number;
}

/** 戦車ステートの軽量コピー（読み取り専用の評価用） */
function cloneTank(t: TankState): TankState {
  return { ...t, stats: { ...t.stats } };
}

/** 移動をシミュレーション（戦闘本体と同じ moveStep / settleStep を使用） */
export function simulateMove(terrain: Terrain, tank: TankState, targetDx: number, def: TankDef = TANKS[tank.defId]): { x: number; y: number; ok: boolean; moved: number } {
  const b = cloneTank(tank);
  const dir: 1 | -1 = targetDx >= 0 ? 1 : -1;
  const limit = Math.min(Math.abs(targetDx), def.moveRange - tank.moveUsed);
  let moved = 0;
  let stuck = 0;
  for (let i = 0; i < 4000 && moved < limit - 0.01; i++) {
    const speed = Math.min(def.moveSpeed, (limit - moved) / FIXED_DT);
    const d = moveStep(b, terrain, dir, { speed, climbMaxDeg: def.climbMaxDeg }, FIXED_DT);
    moved += d;
    if (settleStep(b, terrain, FIXED_DT)) return { x: b.x, y: b.y, ok: false, moved };
    if (d === 0 && b.grounded) {
      if (++stuck > 10) break;
    } else stuck = 0;
  }
  for (let i = 0; i < 600 && !b.grounded; i++) {
    if (settleStep(b, terrain, FIXED_DT)) return { x: b.x, y: b.y, ok: false, moved };
  }
  return { x: b.x, y: b.y, ok: b.grounded, moved };
}

/** 位置の安全性：近くに奈落（下に地面の無い列）や薄い足場があるほど低い */
export function positionSafety(terrain: Terrain, x: number, y: number): number {
  let danger = 0;
  for (let dx = -60; dx <= 60; dx += 3) {
    const c = Math.floor(x + dx);
    if (c < 0 || c >= terrain.width) continue;
    const g = terrain.firstSolidBelow(c, y - 16);
    let thickness = 0;
    if (g >= 0) {
      for (let yy = g; yy < terrain.height && terrain.isSolid(c, yy); yy++) thickness++;
    }
    const w = 1 - Math.abs(dx) / 66;
    if (g < 0 || g > y + 60) danger += 1.2 * w;
    else if (thickness < 18) danger += 0.4 * w;
  }
  return -danger;
}

function makeProjectile(t: TankState, weaponId: WeaponId, angle: number, power: number, facing: 1 | -1, windScale = 1): Projectile {
  const weapon = WEAPONS[weaponId];
  const g = barrelGeometry({ ...t, angle, facing });
  const v = launchVelocity(weapon, angle, power, facing);
  return { id: 1, ownerId: t.id, weaponId, generation: 0, x: g.muzzleX, y: g.muzzleY, vx: v.vx, vy: v.vy, t: 0, prevVy: v.vy, warhead: weapon.warhead, alive: true, windScale };
}

interface Evaluation {
  score: number;
  expectedDamage: number;
  selfDamage: number;
  impacts: TracedImpact[];
}

/** 着弾リストを評価（ダメージ計算は戦闘本体と同じ computeHit） */
function evaluateImpacts(battle: Battle, shooter: TankState, tanks: TankState[], impacts: TracedImpact[]): Evaluation {
  const def = battle.defOf(shooter);
  const table = battle.hitTableFor(shooter);
  let enemyDmg = 0;
  let selfDmg = 0;
  let killBonus = 0;
  const dmgByTank = new Map<number, number>();
  for (const im of impacts) {
    if (im.kind === 'out') continue;
    for (const t of tanks) {
      if (!t.alive) continue;
      const r = computeHit({ id: t.id, x: t.x, y: t.y, facing: t.facing, def: battle.defOf(t) }, { x: im.x, y: im.y, directTankId: im.tankId }, im.warhead, def.firepower, table);
      if (!r) continue;
      dmgByTank.set(t.id, (dmgByTank.get(t.id) ?? 0) + r.damage);
    }
  }
  for (const [id, d] of dmgByTank) {
    const t = tanks[id];
    if (t.team === shooter.team) selfDmg += d;
    else {
      enemyDmg += Math.min(d, t.hp);
      if (d >= t.hp) killBonus += 500;
    }
  }
  return { score: enemyDmg + killBonus - selfDmg * 1.6, expectedDamage: enemyDmg, selfDamage: selfDmg, impacts };
}

/** 着弾後に敵が奈落へ落ちるか（地形を複製して実際に削り、落下をシミュレーション） */
function checkFallKill(battle: Battle, shooter: TankState, impacts: TracedImpact[]): { kills: number; undermined: number } {
  const def = battle.defOf(shooter);
  const terrain = battle.terrain.clone();
  for (const im of impacts) {
    if (im.kind === 'out') continue;
    terrain.carve(im.x, im.y, im.warhead.craterRadius * def.craterMult, im.warhead.craterShape, im.warhead.rockPower);
  }
  let kills = 0;
  let undermined = 0;
  for (const e of battle.enemiesOf(shooter)) {
    const b = cloneTank(e);
    const y0 = b.y;
    for (let i = 0; i < 480; i++) {
      if (settleStep(b, terrain, FIXED_DT)) {
        kills++;
        break;
      }
      if (b.grounded && i > 2) break;
    }
    if (!b.fellOut) undermined += Math.max(0, b.y - y0);
  }
  return { kills, undermined };
}

function searchShots(battle: Battle, shooter: TankState, profile: AiProfile, rng: Rng): ShotCandidate[] {
  const def = battle.defOf(shooter);
  const ws = def.windScale ?? 1;
  const tanks = battle.tanks.map(cloneTank);
  const me = tanks[shooter.id];
  me.x = shooter.x;
  me.y = shooter.y;
  me.slope = shooter.slope;
  const env: PhysicsEnv = { terrain: battle.terrain, tanks: tanks.map(hitboxOf), wind: battle.wind };
  const enemies = tanks.filter((t) => t.alive && t.team !== shooter.team);
  if (enemies.length === 0) return [];
  const nearest = enemies.reduce((a, b) => (Math.abs(a.x - me.x) < Math.abs(b.x - me.x) ? a : b));
  const facing: 1 | -1 = nearest.x >= me.x ? 1 : -1;
  const all: (ShotCandidate & { impacts: TracedImpact[] })[] = [];
  const angleJitter = rng.range(0, profile.angleStep);
  for (const weaponId of def.weapons) {
    for (let angle = 8 + angleJitter; angle <= 88; angle += profile.angleStep) {
      for (let power = 25; power <= 100; power += profile.powerStep) {
        const tr = simulateShot(env, makeProjectile(me, weaponId, angle, power, facing, ws));
        const ev = evaluateImpacts(battle, me, tanks, tr.impacts);
        all.push({ weaponId, facing, angle, power, score: ev.score, expectedDamage: ev.expectedDamage, selfDamage: ev.selfDamage, fallKill: false, impacts: tr.impacts });
      }
    }
  }
  // 着弾点が敵に近いものを優先して上位候補を詳細評価
  const proximity = (c: { impacts: TracedImpact[] }) => {
    let best = Infinity;
    for (const im of c.impacts) for (const e of enemies) best = Math.min(best, Math.hypot(im.x - e.x, im.y - (e.y - 6)));
    return best;
  };
  for (const c of all) if (c.score <= 0) c.score = -proximity(c) * 0.05 - c.selfDamage * 1.6;
  all.sort((a, b) => b.score - a.score);
  const top = all.slice(0, 14);
  for (const c of top) {
    const weapon = WEAPONS[c.weaponId];
    if (profile.fallKillCheck) {
      const fk = checkFallKill(battle, me, c.impacts);
      if (fk.kills > 0) {
        c.fallKill = true;
        c.score += 900 * fk.kills;
      }
      c.score += Math.min(60, fk.undermined) * 2; // 地形破壊効果（敵の足場を崩す）
    }
    if (profile.robustness) {
      // 命中可能性：角度・パワーの微小なズレに対する期待値の安定性
      let sum = 0;
      let n = 0;
      for (const [da, dp] of [[-1, 0], [1, 0], [0, -1.5], [0, 1.5]] as const) {
        const tr = simulateShot(env, makeProjectile(me, c.weaponId, c.angle + da, c.power + dp, c.facing, ws));
        sum += evaluateImpacts(battle, me, tanks, tr.impacts).score;
        n++;
      }
      c.score = c.score * 0.55 + (sum / n) * 0.45;
    }
    // 次回行動順：ディレイが大きい武器ほど割り引く
    const delay = battle.delayFor(me, true, weapon);
    c.score *= Math.pow(200 / delay, profile.delayWeight);
  }
  top.sort((a, b) => b.score - a.score);
  return top.map(({ impacts: _i, ...rest }) => rest);
}

/** 細かい角度・パワーで最良候補の周辺を再探索 */
function refine(battle: Battle, shooter: TankState, c: ShotCandidate, step: number): ShotCandidate {
  const tanks = battle.tanks.map(cloneTank);
  const env: PhysicsEnv = { terrain: battle.terrain, tanks: tanks.map(hitboxOf), wind: battle.wind };
  let best = c;
  let bestScore = -Infinity;
  for (let da = -step; da <= step; da += step / 3) {
    for (let dp = -step; dp <= step; dp += step / 3) {
      const angle = Math.max(0, Math.min(90, c.angle + da));
      const power = Math.max(5, Math.min(100, c.power + dp));
      const tr = simulateShot(env, makeProjectile(shooter, c.weaponId, angle, power, c.facing, battle.defOf(shooter).windScale ?? 1));
      const ev = evaluateImpacts(battle, shooter, tanks, tr.impacts);
      if (ev.score > bestScore) {
        bestScore = ev.score;
        best = { ...c, angle, power, expectedDamage: ev.expectedDamage, selfDamage: ev.selfDamage };
      }
    }
  }
  return bestScore > 0 ? best : c;
}

/**
 * AIの行動決定。複数の角度・パワー・武器（・移動位置）を同じ物理でシミュレーションし、
 * 期待ダメージ・命中可能性・地形破壊・落下撃破・自爆リスク・次回行動順・移動後の安全性で評価する。
 */
export function planAiAction(battle: Battle, unitId: number, difficulty: Difficulty, rng: Rng, allowMove = true): AiPlan {
  const start = typeof performance !== 'undefined' ? performance.now() : 0;
  const profile = AI_PROFILES[difficulty];
  const me = battle.tanks[unitId];
  const evalAt = (x: number, y: number) => {
    const clone = cloneTank(me);
    clone.x = x;
    clone.y = y;
    const shots = searchShots(battle, clone, profile, rng);
    const safety = positionSafety(battle.terrain, x, y) * 40 * profile.safetyWeight;
    return { shots, safety, bestScore: (shots[0]?.score ?? -100) + safety };
  };
  const here = evalAt(me.x, me.y);
  let bestX: number | null = null;
  let best = here;
  const def = battle.defOf(me);
  const blocked = (here.shots[0]?.expectedDamage ?? 0) < 1;
  if (allowMove && profile.moveOptions.length > 0 && (!profile.moveOnlyIfBlocked || blocked)) {
    for (const f of profile.moveOptions) {
      const sim = simulateMove(battle.terrain, me, f * def.moveRange, def);
      if (!sim.ok || sim.moved < 8) continue;
      const r = evalAt(sim.x, sim.y);
      // 移動は少しディレイが増えるのでわずかに割り引く
      const adj = r.bestScore - sim.moved * battle.delays.movePerPx * profile.delayWeight * 0.5;
      if (adj > best.bestScore + 15) {
        best = { ...r, bestScore: adj };
        bestX = sim.x;
      }
    }
  }
  let shot: ShotCandidate | null = null;
  if (best.shots.length > 0) {
    const pool = best.shots.slice(0, Math.max(1, profile.pickFromTop));
    shot = pool[Math.floor(rng.next() * pool.length)];
    if (bestX === null) shot = refine(battle, me, shot, profile.angleStep / 2);
  }
  if (shot) {
    shot = {
      ...shot,
      angle: Math.round(Math.max(0, Math.min(90, shot.angle + rng.gaussian() * profile.aimErrorAngle)) * 10) / 10,
      power: Math.round(Math.max(5, Math.min(100, shot.power + rng.gaussian() * profile.aimErrorPower)) * 10) / 10,
    };
  }
  const end = typeof performance !== 'undefined' ? performance.now() : 0;
  return { moveTargetX: bestX, shot, thinkMs: end - start };
}
