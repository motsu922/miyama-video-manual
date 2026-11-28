import type { Rarity } from './tanks';

export type PilotId = 'hal' | 'mina' | 'gou' | 'sora' | 'rei' | 'kagura' | 'jin' | 'artemis' | 'crow' | 'elena';

/** パイロットによる機体補正（いずれも控えめな値。腕前を上回らない範囲） */
export interface PilotMods {
  hpMult?: number;
  firepowerMult?: number;
  delayMult?: number;
  moveRangeMult?: number;
  craterMult?: number;
  windScale?: number; // 自弾が受ける風の影響（1未満で軽減）
  weakPointBonus?: number; // 弱点精密命中の倍率加算
}

/** ドット絵の顔グラフィック生成パラメータ */
export interface PortraitDef {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'long' | 'spiky' | 'bob' | 'helmet' | 'pony';
  eye: string;
  suit: string;
  accessory?: 'goggles' | 'scar' | 'headset' | 'visor' | 'eyepatch';
}

export interface PilotDef {
  id: PilotId;
  name: string;
  title: string;
  rarity: Rarity;
  skillName: string;
  skillText: string;
  quote: string;
  mods: PilotMods;
  portrait: PortraitDef;
}

export const PILOTS: Record<PilotId, PilotDef> = {
  hal: {
    id: 'hal',
    name: 'ハル',
    title: '新米パイロット',
    rarity: 'R',
    skillName: '若さの機動',
    skillText: '移動力 +6%',
    quote: '初出撃です！ 精一杯がんばります！',
    mods: { moveRangeMult: 1.06 },
    portrait: { skin: '#f2c8a0', hair: '#5a3a20', hairStyle: 'short', eye: '#3a6ad0', suit: '#2f63c4' },
  },
  mina: {
    id: 'mina',
    name: 'ミナ',
    title: '整備士あがり',
    rarity: 'R',
    skillName: '応急装甲',
    skillText: 'HP +6%',
    quote: '機体のことなら任せて。壊させないよ。',
    mods: { hpMult: 1.06 },
    portrait: { skin: '#f6d2b0', hair: '#d07a3a', hairStyle: 'pony', eye: '#3a8a4a', suit: '#c4802f', accessory: 'goggles' },
  },
  gou: {
    id: 'gou',
    name: 'ゴウ',
    title: '叩き上げの砲術兵',
    rarity: 'R',
    skillName: '砲術の心得',
    skillText: '火力 +4%',
    quote: '弾は嘘をつかねぇ。撃てば分かる。',
    mods: { firepowerMult: 1.04 },
    portrait: { skin: '#c89070', hair: '#202020', hairStyle: 'spiky', eye: '#5a3a20', suit: '#5a6a3a', accessory: 'scar' },
  },
  sora: {
    id: 'sora',
    name: 'ソラ',
    title: '気象観測員',
    rarity: 'R',
    skillName: '風読み',
    skillText: '自弾が受ける風の影響 -15%',
    quote: '今日の風は…西から、少し強め。',
    mods: { windScale: 0.85 },
    portrait: { skin: '#f8dcc0', hair: '#a8c8f0', hairStyle: 'bob', eye: '#4a8ad0', suit: '#4a7ab0', accessory: 'headset' },
  },
  rei: {
    id: 'rei',
    name: 'レイ',
    title: '沈黙の狙撃手',
    rarity: 'SR',
    skillName: '急所射抜き',
    skillText: '弱点精密命中の倍率 +0.2',
    quote: '…一発で十分。',
    mods: { weakPointBonus: 0.2 },
    portrait: { skin: '#f0d0b8', hair: '#e8e8f0', hairStyle: 'long', eye: '#d03a5a', suit: '#2a2a3a', accessory: 'visor' },
  },
  kagura: {
    id: 'kagura',
    name: 'カグラ',
    title: '爆破工兵',
    rarity: 'SR',
    skillName: '発破術',
    skillText: '地形破壊範囲 +20%',
    quote: '足場ごと吹っ飛ばせば当たったも同然でしょ？',
    mods: { craterMult: 1.2 },
    portrait: { skin: '#f2c8a0', hair: '#c02a3a', hairStyle: 'spiky', eye: '#f0a020', suit: '#8a3a2a', accessory: 'goggles' },
  },
  jin: {
    id: 'jin',
    name: 'ジン',
    title: '突撃隊長',
    rarity: 'SR',
    skillName: '電光石火',
    skillText: 'ディレイ -5%',
    quote: '考えるより先に撃て。次の手番はすぐ来る。',
    mods: { delayMult: 0.95 },
    portrait: { skin: '#d8a880', hair: '#3a2a5a', hairStyle: 'short', eye: '#f0d040', suit: '#3a3a6a', accessory: 'headset' },
  },
  artemis: {
    id: 'artemis',
    name: 'アルテミス',
    title: '蒼穹のエース',
    rarity: 'SSR',
    skillName: '必中の女神',
    skillText: '火力 +5% / 弱点倍率 +0.15',
    quote: '軌道はもう見えている。終わりにしましょう。',
    mods: { firepowerMult: 1.05, weakPointBonus: 0.15 },
    portrait: { skin: '#fae0c8', hair: '#f0d060', hairStyle: 'long', eye: '#40c8f0', suit: '#f0f0ff', accessory: 'headset' },
  },
  crow: {
    id: 'crow',
    name: 'クロウ',
    title: '伝説の傭兵',
    rarity: 'SSR',
    skillName: '戦場の支配者',
    skillText: 'ディレイ -6% / 移動力 +12%',
    quote: '先手を取った者が戦場を決める。覚えておけ。',
    mods: { delayMult: 0.94, moveRangeMult: 1.12 },
    portrait: { skin: '#c8987a', hair: '#181820', hairStyle: 'long', eye: '#e04040', suit: '#1a1a24', accessory: 'eyepatch' },
  },
  elena: {
    id: 'elena',
    name: 'エレナ',
    title: '天才技術者',
    rarity: 'SSR',
    skillName: '最適化チューン',
    skillText: 'HP +7% / 地形破壊 +12% / 風 -10%',
    quote: '機体の性能？ 私がいれば120%出せるわ。',
    mods: { hpMult: 1.07, craterMult: 1.12, windScale: 0.9 },
    portrait: { skin: '#f8dcc8', hair: '#7a40d0', hairStyle: 'bob', eye: '#40f0a0', suit: '#5a2a8a', accessory: 'goggles' },
  },
};

export const PILOT_LIST: PilotDef[] = Object.values(PILOTS);
