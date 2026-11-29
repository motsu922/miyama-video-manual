import { GACHA } from '../data/gacha';
import type { BannerId } from '../data/gacha';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { LIMIT_BREAK_MAX } from '../combat/loadout';

/** プレイヤーの所持状況（シリアライズ可能なプレーンオブジェクト） */
export interface SaveData {
  version: 1;
  coins: number;
  tanks: Partial<Record<TankId, number>>; // 所持数（1 = 入手, 2以上 = 限界突破）
  pilots: Partial<Record<PilotId, number>>;
  pity: Record<BannerId, number>;
  selectedTank: TankId;
  selectedPilot: PilotId;
  totalPulls: number;
  battlesWon: number;
}

export function newSave(): SaveData {
  return {
    version: 1,
    coins: GACHA.startCoins,
    tanks: { storm: 1 },
    pilots: { hal: 1 },
    pity: { pilot: 0, tank: 0 },
    selectedTank: 'storm',
    selectedPilot: 'hal',
    totalPulls: 0,
    battlesWon: 0,
  };
}

/** 壊れた/古いデータでも安全に読み込む */
export function sanitizeSave(raw: unknown): SaveData {
  const base = newSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  const tanks: SaveData['tanks'] = {};
  for (const [k, v] of Object.entries(r.tanks ?? {})) if (k in TANKS && num(v, 0) > 0) tanks[k as TankId] = num(v, 0);
  const pilots: SaveData['pilots'] = {};
  for (const [k, v] of Object.entries(r.pilots ?? {})) if (k in PILOTS && num(v, 0) > 0) pilots[k as PilotId] = num(v, 0);
  if (!tanks.storm) tanks.storm = 1;
  if (!pilots.hal) pilots.hal = 1;
  const selectedTank = r.selectedTank && tanks[r.selectedTank] ? r.selectedTank : 'storm';
  const selectedPilot = r.selectedPilot && pilots[r.selectedPilot] ? r.selectedPilot : 'hal';
  return {
    version: 1,
    coins: num(r.coins, base.coins),
    tanks,
    pilots,
    pity: { pilot: num(r.pity?.pilot, 0), tank: num(r.pity?.tank, 0) },
    selectedTank,
    selectedPilot,
    totalPulls: num(r.totalPulls, 0),
    battlesWon: num(r.battlesWon, 0),
  };
}

export function limitBreakOf(count: number | undefined): number {
  return Math.max(0, Math.min(LIMIT_BREAK_MAX, (count ?? 0) - 1));
}
