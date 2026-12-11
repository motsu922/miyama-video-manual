import type { Rarity } from './tanks';

export type BannerId = 'pilot' | 'tank';

/** ガチャ設定（データ駆動。値を変えるだけで調整可能） */
export const GACHA = {
  costSingle: 100,
  costTen: 900,
  rates: { SSR: 0.03, SR: 0.17, R: 0.8 } as Record<Rarity, number>,
  /** 10連の最後の1枠は SR 以上確定 */
  tenGuaranteeSR: true,
  /** この回数 SSR が出なければ次は SSR 確定（天井） */
  pity: 60,
  /** 限界突破の上限を超えた重複のコア変換量 */
  duplicateRefund: { R: 20, SR: 60, SSR: 200 } as Record<Rarity, number>,
  /** 初期所持 */
  startCoins: 1500,
};

/** 戦闘報酬（AI対戦のみ。練習モードは報酬なし） */
export const REWARDS = {
  victory: 250,
  defeat: 60,
  difficultyMult: { easy: 1, normal: 1.5, hard: 2.2 },
  perEnemyExtra: 0.5, // 敵が2体なら +50%
  perPerfect: 20,
  perKill: 40,
};

export const BANNERS: Record<BannerId, { name: string; nameEn: string; description: string }> = {
  pilot: { name: 'パイロット招集', nameEn: 'PILOT RECRUIT', description: '機体に搭乗し、能力を少し引き上げるパイロットを招集する。' },
  tank: { name: '機体開発', nameEn: 'TANK FORGE', description: '新たな戦車を開発する。派生機体は配色と性能が異なる。' },
};
