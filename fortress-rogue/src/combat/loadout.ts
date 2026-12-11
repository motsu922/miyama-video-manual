import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { TANKS } from '../data/tanks';
import type { TankDef, TankId } from '../data/tanks';

/** 限界突破1段階ごとのHP・火力上昇（最大4段階）。性能差が勝敗を支配しないよう小さく設定 */
export const LIMIT_BREAK_STEP = 0.01;
export const LIMIT_BREAK_MAX = 4;

/**
 * 機体＋パイロット＋限界突破から、戦闘で使う実効性能を作る（純粋関数）。
 */
export function effectiveTankDef(tankId: TankId, pilotId?: PilotId, tankLimitBreak = 0, pilotLimitBreak = 0): TankDef {
  const base = TANKS[tankId];
  const m = pilotId ? PILOTS[pilotId].mods : {};
  const lb = 1 + Math.min(LIMIT_BREAK_MAX, Math.max(0, tankLimitBreak)) * LIMIT_BREAK_STEP;
  const plb = 1 + Math.min(LIMIT_BREAK_MAX, Math.max(0, pilotLimitBreak)) * LIMIT_BREAK_STEP * (pilotId ? 1 : 0);
  return {
    ...base,
    maxHp: Math.round(base.maxHp * (m.hpMult ?? 1) * lb * plb),
    firepower: base.firepower * (m.firepowerMult ?? 1) * lb,
    delayMult: base.delayMult * (m.delayMult ?? 1),
    moveRange: Math.round(base.moveRange * (m.moveRangeMult ?? 1)),
    craterMult: base.craterMult * (m.craterMult ?? 1),
    windScale: (base.windScale ?? 1) * (m.windScale ?? 1),
    weakPointBonus: (base.weakPointBonus ?? 0) + (m.weakPointBonus ?? 0),
  };
}
