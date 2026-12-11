import { planAiAction } from '../ai/ai';
import type { ShotCandidate } from '../ai/ai';
import type { Battle } from '../core/battle';
import type { BattleCommand } from '../core/types';

type Stage = 'wait' | 'move' | 'aim' | 'fire' | 'done';

/**
 * AIの行動を、プレイヤーと同じコマンド経由で段階的に実行する（思考→移動→照準→発射）。
 * 照準は見た目のために少しずつ動かす。
 */
export class AiController {
  private battle: Battle;
  private unitId = -1;
  private stage: Stage = 'done';
  private timer = 0;
  private target: ShotCandidate | null = null;
  private moveTarget: number | null = null;
  private moveStuck = 0;
  private lastX = 0;
  lastThinkMs = 0;
  thinking = false;

  constructor(battle: Battle) {
    this.battle = battle;
  }

  begin(unitId: number) {
    this.unitId = unitId;
    this.stage = 'wait';
    this.timer = 0.7;
    this.target = null;
    this.moveTarget = null;
    this.thinking = true;
  }

  private cmd(c: BattleCommand) {
    this.battle.apply(c);
  }

  /** 実時間 dt（秒）で進める */
  update(dt: number) {
    const b = this.battle;
    if (this.stage === 'done' || b.phase !== 'aiming' || b.activeId !== this.unitId) return;
    const me = b.tanks[this.unitId];
    if (me.controller === 'dummy') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.thinking = false;
        this.stage = 'done';
        this.cmd({ type: 'endTurn' });
      }
      return;
    }
    const difficulty = me.difficulty ?? 'normal';
    switch (this.stage) {
      case 'wait': {
        this.timer -= dt;
        if (this.timer > 0) return;
        const plan = planAiAction(b, this.unitId, difficulty, b.aiRng, true);
        this.lastThinkMs = plan.thinkMs;
        if (plan.moveTargetX !== null) {
          this.moveTarget = plan.moveTargetX;
          this.stage = 'move';
          this.lastX = me.x;
          this.moveStuck = 0;
          this.cmd({ type: 'move', dir: plan.moveTargetX > me.x ? 1 : -1 });
        } else {
          this.target = plan.shot;
          this.beginAim();
        }
        return;
      }
      case 'move': {
        const def = b.defOf(me);
        const dx = (this.moveTarget ?? me.x) - me.x;
        if (Math.abs(me.x - this.lastX) < 0.01) this.moveStuck += dt;
        else this.moveStuck = 0;
        this.lastX = me.x;
        if (Math.abs(dx) < 1.2 || me.moveUsed >= def.moveRange - 0.01 || this.moveStuck > 0.3 || Math.sign(dx) !== b.moveInput) {
          this.cmd({ type: 'move', dir: 0 });
          if (!me.grounded) return;
          const plan = planAiAction(b, this.unitId, difficulty, b.aiRng, false);
          this.lastThinkMs += plan.thinkMs;
          this.target = plan.shot;
          this.beginAim();
        }
        return;
      }
      case 'aim': {
        const t = this.target;
        if (!t) {
          this.stage = 'done';
          this.thinking = false;
          this.cmd({ type: 'endTurn' });
          return;
        }
        const da = t.angle - me.angle;
        const dp = t.power - me.power;
        const stepA = Math.sign(da) * Math.min(Math.abs(da), 70 * dt);
        const stepP = Math.sign(dp) * Math.min(Math.abs(dp), 90 * dt);
        if (Math.abs(da) > 0.05) this.cmd({ type: 'aim', angle: Math.abs(da) <= 70 * dt ? t.angle : me.angle + stepA });
        if (Math.abs(dp) > 0.05) this.cmd({ type: 'power', power: Math.abs(dp) <= 90 * dt ? t.power : me.power + stepP });
        if (Math.abs(t.angle - me.angle) < 0.06 && Math.abs(t.power - me.power) < 0.06) {
          this.stage = 'fire';
          this.timer = 0.35;
        }
        return;
      }
      case 'fire':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.stage = 'done';
          this.cmd({ type: 'fire' });
        }
        return;
    }
  }

  private beginAim() {
    const t = this.target;
    this.thinking = false;
    this.stage = 'aim';
    if (!t) return;
    this.cmd({ type: 'weapon', weaponId: t.weaponId });
    if (this.battle.tanks[this.unitId].facing !== t.facing) this.cmd({ type: 'face', facing: t.facing });
  }
}
