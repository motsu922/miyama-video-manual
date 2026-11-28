import type { Rng } from '../core/rng';
import { GACHA } from '../data/gacha';
import type { BannerId } from '../data/gacha';
import { PILOT_LIST } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { TANK_LIST } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { LIMIT_BREAK_MAX } from '../combat/loadout';
import type { SaveData } from './collection';

export interface PullResult {
  banner: BannerId;
  id: TankId | PilotId;
  rarity: Rarity;
  isNew: boolean;
  /** 重複時：限界突破後の段階（0〜4）。上限超過なら null */
  limitBreak: number | null;
  refund: number;
  pity: boolean; // 天井で確定した
}

export function poolOf(banner: BannerId): { id: TankId | PilotId; rarity: Rarity }[] {
  return banner === 'pilot' ? PILOT_LIST.map((p) => ({ id: p.id, rarity: p.rarity })) : TANK_LIST.map((t) => ({ id: t.id, rarity: t.rarity }));
}

function rollRarity(rng: Rng, minSR: boolean): Rarity {
  const r = rng.next();
  if (r < GACHA.rates.SSR) return 'SSR';
  if (minSR) return 'SR';
  if (r < GACHA.rates.SSR + GACHA.rates.SR) return 'SR';
  return 'R';
}

/**
 * ガチャを引く（所持データを更新する）。乱数は注入するため決定論的にテスト可能。
 * @returns 結果。コイン不足なら null
 */
export function pull(save: SaveData, banner: BannerId, count: 1 | 10, rng: Rng): PullResult[] | null {
  const cost = count === 10 ? GACHA.costTen : GACHA.costSingle * count;
  if (save.coins < cost) return null;
  save.coins -= cost;
  const pool = poolOf(banner);
  const results: PullResult[] = [];
  for (let i = 0; i < count; i++) {
    const pityHit = save.pity[banner] + 1 >= GACHA.pity;
    const guaranteeSR = count === 10 && GACHA.tenGuaranteeSR && i === count - 1 && !results.some((r) => r.rarity !== 'R');
    let rarity: Rarity = pityHit ? 'SSR' : rollRarity(rng, guaranteeSR);
    const candidates = pool.filter((p) => p.rarity === rarity);
    if (candidates.length === 0) rarity = 'R';
    const item = rng.pick(candidates.length ? candidates : pool.filter((p) => p.rarity === 'R'));
    save.pity[banner] = rarity === 'SSR' ? 0 : save.pity[banner] + 1;
    save.totalPulls++;
    const store = (banner === 'pilot' ? save.pilots : save.tanks) as Record<string, number | undefined>;
    const prev = store[item.id] ?? 0;
    let limitBreak: number | null = null;
    let refund = 0;
    if (prev === 0) {
      store[item.id] = 1;
    } else if (prev - 1 < LIMIT_BREAK_MAX) {
      store[item.id] = prev + 1;
      limitBreak = prev; // 新しい段階
    } else {
      refund = GACHA.duplicateRefund[item.rarity];
      save.coins += refund;
    }
    results.push({ banner, id: item.id, rarity: item.rarity, isNew: prev === 0, limitBreak, refund, pity: pityHit });
  }
  return results;
}
