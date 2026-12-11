import { computeHit } from '../combat/damage';
import { effectiveTankDef } from '../combat/loadout';
import { advanceProjectiles } from '../combat/shot';
import { ANGLE_MAX, ANGLE_MIN, FIXED_DT, POWER_MAX, POWER_MIN, WIND_MAX, WIND_MAX_CHANGE } from '../data/balance';
import { DEFAULT_DELAYS } from '../data/delays';
import type { DelayTable } from '../data/delays';
import { DEFAULT_HIT } from '../data/hit';
import type { HitTable } from '../data/hit';
import { getStage } from '../data/stages';
import type { StageDef } from '../data/stages';
import { TANKS } from '../data/tanks';
import type { TankDef } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import type { WeaponDef } from '../data/weapons';
import { launchVelocity } from '../physics/projectile';
import type { Collision, HitboxView, PhysicsEnv, Projectile } from '../physics/projectile';
import { dropToGround, moveStep, settleStep } from '../physics/tankBody';
import { generateTerrain } from '../terrain/generate';
import type { Terrain } from '../terrain/terrain';
import { computeDelay, forecast, pickNext } from '../turn/delayQueue';
import type { ForecastEntry } from '../turn/delayQueue';
import { Rng } from './rng';
import type {
  BattleCommand,
  BattleEvent,
  BattleResult,
  BattleSetup,
  Phase,
  RecordedCommand,
  TankState,
} from './types';

const MIN_SETTLE_TICKS = Math.round(0.45 / FIXED_DT);
export const PLAYER_TEAM = 0;

/** 砲身の支点と砲口のワールド座標（ロジック・描画で共通） */
export function barrelGeometry(t: TankState, def: TankDef = TANKS[t.defId]) {
  const px = def.barrel.pivotX * t.facing;
  const py = def.barrel.pivotY;
  const c = Math.cos(t.slope);
  const s = Math.sin(t.slope);
  const pivotX = t.x + px * c - py * s;
  const pivotY = t.y + px * s + py * c;
  const a = (t.angle * Math.PI) / 180;
  return {
    pivotX,
    pivotY,
    muzzleX: pivotX + Math.cos(a) * def.barrel.length * t.facing,
    muzzleY: pivotY - Math.sin(a) * def.barrel.length,
  };
}

export function hitboxOf(t: TankState): HitboxView {
  const def = TANKS[t.defId];
  return { id: t.id, x: t.x, y: t.y, w: def.hitbox.w, h: def.hitbox.h, alive: t.alive };
}

/**
 * 戦闘のゲーム状態とルール。描画に依存せず、固定タイムステップ step() で進行する。
 * 同じ setup と同じコマンド列（tick付き）から、同じ結果が再現される。
 */
export class Battle {
  readonly setup: BattleSetup;
  readonly stage: StageDef;
  readonly terrain: Terrain;
  readonly delays: DelayTable;
  readonly hit: HitTable;
  readonly rng: Rng;
  /** AI専用の乱数系列（戦闘本体の乱数と干渉しない） */
  readonly aiRng: Rng;
  tanks: TankState[] = [];
  /** ユニットごとの実効性能（機体＋パイロット＋限界突破） */
  readonly defs: TankDef[] = [];
  projectiles: Projectile[] = [];
  wind = 0;
  tick = 0;
  turn = 0;
  phase: Phase = 'aiming';
  activeId = -1;
  result: BattleResult | null = null;
  moveInput: -1 | 0 | 1 = 0;
  readonly commandLog: RecordedCommand[] = [];
  readonly eventLog: BattleEvent[] = [];
  private pending: BattleEvent[] = [];
  private projSeq = 1;
  private actSeq = 0;
  private settleTicks = 0;
  private actionFired = false;
  private actionHitEnemy = false;

  constructor(setup: BattleSetup) {
    this.setup = setup;
    this.stage = getStage(setup.stageId);
    this.delays = { ...DEFAULT_DELAYS, ...setup.delays };
    this.hit = { ...DEFAULT_HIT, ...setup.hit };
    this.rng = new Rng(setup.seed);
    this.aiRng = new Rng((setup.seed ^ 0xa5a5a5a5) >>> 0);
    this.terrain = generateTerrain(this.stage, (this.stage.terrainSeed * 31 + (setup.seed % 9973)) >>> 0);
    const W = this.stage.width;
    setup.units.forEach((u, i) => {
      const def = effectiveTankDef(u.tankId, u.pilotId, u.tankLimitBreak ?? 0, u.pilotLimitBreak ?? 0);
      this.defs.push(def);
      let x = this.stage.spawns[i] ?? (W * (i + 1)) / (setup.units.length + 1);
      x += this.rng.int(-16, 16);
      const t: TankState = {
        id: i,
        defId: u.tankId,
        pilotId: u.pilotId,
        team: u.team,
        name: u.name,
        controller: u.controller,
        difficulty: u.difficulty,
        x,
        y: 0,
        vy: 0,
        grounded: false,
        slope: 0,
        halfSpan: Math.max(3, Math.floor(def.hitbox.w / 2) - 3),
        fellOut: false,
        facing: x < W / 2 ? 1 : -1,
        angle: 45,
        power: 60,
        weaponId: def.weapons[0],
        hp: def.maxHp,
        maxHp: def.maxHp,
        alive: true,
        nextTime: def.initiative + this.rng.int(0, 9),
        lastActSeq: 0,
        moveUsed: 0,
        stats: { damageDealt: 0, damageTaken: 0, shots: 0, hits: 0, perfectHits: 0, terrainDestroyed: 0, kills: 0 },
      };
      dropToGround(t, this.terrain);
      this.tanks.push(t);
    });
    this.wind = this.rng.int(-5, 5);
    this.startTurn(true);
  }

  // ---------- 参照系 ----------
  get active(): TankState | undefined {
    return this.tanks[this.activeId];
  }
  defOf(t: TankState): TankDef {
    return this.defs[t.id] ?? TANKS[t.defId];
  }
  /** 攻撃者の弱点倍率補正を反映した命中テーブル */
  hitTableFor(attacker: TankState): HitTable {
    const bonus = this.defOf(attacker).weakPointBonus ?? 0;
    return bonus ? { ...this.hit, weakPoint: this.hit.weakPoint + bonus } : this.hit;
  }
  weaponOf(t: TankState): WeaponDef {
    return WEAPONS[t.weaponId];
  }
  env(): PhysicsEnv {
    return { terrain: this.terrain, tanks: this.tanks.map(hitboxOf), wind: this.wind };
  }
  enemiesOf(t: TankState): TankState[] {
    return this.tanks.filter((o) => o.alive && o.team !== t.team);
  }
  /** 行動ごとのディレイ（移動距離込み） */
  delayFor(t: TankState, fired: boolean, weapon: WeaponDef = this.weaponOf(t), moved = t.moveUsed): number {
    const base = fired ? this.delays[weapon.delayKey] : this.delays.moveOnly;
    return computeDelay(base, moved, this.delays.movePerPx, this.defOf(t).delayMult);
  }
  /** HUD用：今後 n 回の行動順予測 */
  forecast(n = 5): ForecastEntry[] {
    const cur = this.phase === 'over' ? null : this.activeId;
    return forecast(
      this.tanks,
      n,
      (id, isCurrent) => {
        const t = this.tanks[id];
        if (isCurrent) return this.delayFor(t, this.phase === 'aiming' || this.actionFired);
        return this.delayFor(t, true, this.weaponOf(t), 0);
      },
      cur,
    );
  }

  // ---------- 入力 ----------
  /** 行動中ユニットへのコマンド。受理されたら記録して true */
  apply(cmd: BattleCommand): boolean {
    const t = this.active;
    if (!t || !t.alive || this.phase !== 'aiming') return false;
    const def = this.defOf(t);
    switch (cmd.type) {
      case 'aim':
        t.angle = Math.round(Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, cmd.angle)) * 10) / 10;
        break;
      case 'power':
        t.power = Math.round(Math.max(POWER_MIN, Math.min(POWER_MAX, cmd.power)) * 10) / 10;
        break;
      case 'weapon':
        if (!def.weapons.includes(cmd.weaponId)) return false;
        t.weaponId = cmd.weaponId;
        break;
      case 'face':
        t.facing = cmd.facing;
        break;
      case 'move':
        this.moveInput = cmd.dir;
        if (cmd.dir !== 0) t.facing = cmd.dir;
        break;
      case 'fire':
        if (!t.grounded) return false;
        this.fire(t);
        break;
      case 'endTurn':
        this.moveInput = 0;
        this.actionFired = false;
        this.phase = 'settling';
        this.settleTicks = MIN_SETTLE_TICKS;
        break;
    }
    this.commandLog.push({ tick: this.tick, unitId: t.id, cmd });
    return true;
  }

  private fire(t: TankState): void {
    const weapon = this.weaponOf(t);
    const g = barrelGeometry(t);
    const v = launchVelocity(weapon, t.angle, t.power, t.facing);
    const p: Projectile = {
      id: this.projSeq++,
      ownerId: t.id,
      weaponId: weapon.id,
      generation: 0,
      x: g.muzzleX,
      y: g.muzzleY,
      vx: v.vx,
      vy: v.vy,
      t: 0,
      prevVy: v.vy,
      warhead: weapon.warhead,
      alive: true,
      windScale: this.defOf(t).windScale ?? 1,
    };
    this.projectiles.push(p);
    t.stats.shots++;
    t.lastShot = { angle: t.angle, power: t.power };
    this.moveInput = 0;
    this.actionFired = true;
    this.actionHitEnemy = false;
    this.phase = 'flight';
    this.emit({ type: 'fire', tick: this.tick, unitId: t.id, weaponId: weapon.id, x: p.x, y: p.y, angle: t.angle, power: t.power, facing: t.facing });
    this.emit({ type: 'projectileSpawn', tick: this.tick, projId: p.id, x: p.x, y: p.y, weaponId: weapon.id, generation: 0 });
  }

  // ---------- 進行 ----------
  step(): void {
    if (this.phase === 'over') return;
    this.tick++;
    const a = this.active;
    if (this.phase === 'aiming' && a && a.alive && this.moveInput !== 0) {
      const def = this.defOf(a);
      const remaining = def.moveRange - a.moveUsed;
      if (remaining > 0) {
        const speed = Math.min(def.moveSpeed, remaining / FIXED_DT);
        a.moveUsed += moveStep(a, this.terrain, this.moveInput, { speed, climbMaxDeg: def.climbMaxDeg }, FIXED_DT);
      }
    }
    for (const t of this.tanks) {
      if (!t.alive) continue;
      if (settleStep(t, this.terrain, FIXED_DT)) this.destroy(t, 'fall');
    }
    if (this.phase === 'flight') {
      const env = this.env();
      const res = advanceProjectiles(this.projectiles, env, () => this.projSeq++);
      for (const s of res.spawned) {
        this.emit({ type: 'split', tick: this.tick, projId: s.parent.id, x: s.parent.x, y: s.parent.y, weaponId: s.parent.weaponId });
        for (const c of s.children) {
          this.emit({ type: 'projectileSpawn', tick: this.tick, projId: c.id, parentId: s.parent.id, x: c.x, y: c.y, weaponId: c.weaponId, generation: c.generation });
        }
      }
      for (const im of res.impacts) this.resolveImpact(im.projectile, im.collision);
      if (this.projectiles.length === 0) {
        this.phase = 'settling';
        this.settleTicks = 0;
      }
    } else if (this.phase === 'aiming' && a && !a.alive) {
      // 移動中に落下撃破された
      this.phase = 'settling';
      this.settleTicks = 0;
    }
    if (this.phase === 'settling') {
      this.settleTicks++;
      const settled = this.tanks.every((t) => !t.alive || t.grounded);
      if (settled && this.settleTicks >= MIN_SETTLE_TICKS) this.finishAction();
    }
  }

  private resolveImpact(p: Projectile, col: Collision): void {
    if (col.kind === 'out') {
      this.emit({ type: 'projectileLost', tick: this.tick, projId: p.id, x: col.x, y: col.y });
      return;
    }
    const owner = this.tanks[p.ownerId];
    const ownerDef = this.defOf(owner);
    const wh = p.warhead;
    const craterR = wh.craterRadius * ownerDef.craterMult;
    const carve = this.terrain.carve(col.x, col.y, craterR, wh.craterShape, wh.rockPower);
    owner.stats.terrainDestroyed += carve.removed;
    const directTankId = col.kind === 'tank' ? col.tankId : undefined;
    this.emit({
      type: 'explosion',
      tick: this.tick,
      projId: p.id,
      ownerId: owner.id,
      x: col.x,
      y: col.y,
      weaponId: p.weaponId,
      generation: p.generation,
      blastRadius: wh.blastRadius,
      craterRadius: craterR,
      removed: carve.removed,
      removedByMaterial: [...carve.removedByMaterial],
      directTankId,
    });
    for (const t of this.tanks) {
      if (!t.alive) continue;
      const r = computeHit(
        { id: t.id, x: t.x, y: t.y, facing: t.facing, def: this.defOf(t) },
        { x: col.x, y: col.y, directTankId },
        wh,
        ownerDef.firepower,
        this.hitTableFor(owner),
      );
      if (!r) continue;
      t.hp = Math.max(0, t.hp - r.damage);
      t.stats.damageTaken += r.damage;
      if (t.team !== owner.team) {
        owner.stats.damageDealt += r.damage;
        if (r.hitType === 'weak') owner.stats.perfectHits++;
        if (!this.actionHitEnemy) {
          this.actionHitEnemy = true;
          owner.stats.hits++;
        }
      }
      this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: owner.id, amount: r.damage, hitType: r.hitType, x: col.x, y: col.y, hpAfter: t.hp });
      if (t.hp <= 0) {
        if (t.team !== owner.team) owner.stats.kills++;
        this.destroy(t, 'hp');
      }
    }
  }

  private destroy(t: TankState, cause: 'hp' | 'fall'): void {
    if (!t.alive) return;
    t.alive = false;
    t.deathCause = cause;
    if (cause === 'fall') {
      t.hp = 0;
      // 落下撃破は直前の攻撃者（行動中ユニット）の撃破として扱う
      const a = this.active;
      if (a && a.team !== t.team) a.stats.kills++;
    }
    this.emit({ type: 'destroyed', tick: this.tick, unitId: t.id, cause, x: t.x, y: t.y });
  }

  private finishAction(): void {
    const t = this.active;
    if (t) {
      const delay = this.delayFor(t, this.actionFired);
      t.nextTime += delay;
      t.lastActSeq = ++this.actSeq;
      this.emit({ type: 'turnEnd', tick: this.tick, unitId: t.id, delay, nextTime: t.nextTime, fired: this.actionFired });
    }
    const playerAlive = this.tanks.some((u) => u.alive && u.team === PLAYER_TEAM);
    const enemyAlive = this.tanks.some((u) => u.alive && u.team !== PLAYER_TEAM);
    if (!playerAlive || !enemyAlive) {
      this.result = playerAlive ? 'victory' : 'defeat';
      this.phase = 'over';
      this.emit({ type: 'battleEnd', tick: this.tick, result: this.result });
      return;
    }
    this.startTurn(false);
  }

  private startTurn(first: boolean): void {
    const next = pickNext(this.tanks);
    if (!next) return;
    this.activeId = next.id;
    this.turn++;
    if (!first) {
      // 行動開始時に風を更新（射撃中は変化しない）
      if (this.rng.next() < 0.15) this.wind = this.rng.int(-WIND_MAX, WIND_MAX);
      else this.wind = Math.max(-WIND_MAX, Math.min(WIND_MAX, this.wind + this.rng.int(-WIND_MAX_CHANGE, WIND_MAX_CHANGE)));
    }
    const t = this.tanks[next.id];
    t.moveUsed = 0;
    this.moveInput = 0;
    this.actionFired = false;
    this.phase = 'aiming';
    this.emit({ type: 'turnStart', tick: this.tick, unitId: t.id, wind: this.wind, turn: this.turn });
  }

  private emit(e: BattleEvent): void {
    this.eventLog.push(e);
    this.pending.push(e);
  }

  /** 前回呼び出し以降の新しいイベント（描画・演出用） */
  drainEvents(): BattleEvent[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  /** 状態の同一性チェック用ハッシュ */
  stateHash(): string {
    const parts: (string | number)[] = [this.tick, this.turn, this.wind, this.phase, this.terrain.hash()];
    for (const t of this.tanks) {
      parts.push(t.x.toFixed(3), t.y.toFixed(3), t.hp, t.alive ? 1 : 0, t.nextTime);
    }
    return parts.join('|');
  }

  /** シード・入力・状態の記録（将来のリプレイ/オンライン同期用） */
  record() {
    return {
      setup: this.setup,
      commands: [...this.commandLog],
      events: [...this.eventLog],
      finalHash: this.stateHash(),
      terrain: this.terrain.serialize(),
    };
  }

  /** 記録されたコマンド列から戦闘を再現する */
  static replay(setup: BattleSetup, commands: readonly RecordedCommand[], untilTick: number): Battle {
    const b = new Battle(setup);
    let ci = 0;
    while (b.tick < untilTick && b.phase !== 'over') {
      while (ci < commands.length && commands[ci].tick === b.tick) {
        b.apply(commands[ci].cmd);
        ci++;
      }
      b.step();
    }
    return b;
  }
}
