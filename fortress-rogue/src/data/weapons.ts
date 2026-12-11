import type { DelayKey } from './delays';

export type WeaponId = 'normal' | 'split' | 'terrain';
/** 地形破壊形状。新しい形状は terrain/terrain.ts の carve に追加する。 */
export type CraterShape = 'circle' | 'drill' | 'wide';
/** 弾の振る舞い。新武器（貫通・跳弾・重力弾など）は combat/weaponBehaviors.ts に登録して追加する。 */
export type BehaviorId = 'standard' | 'split';

export interface WarheadDef {
  damage: number;
  blastRadius: number; // ダメージ半径
  craterRadius: number; // 地形破壊半径
  craterShape: CraterShape;
  /** 岩盤を掘る力（0〜1）。1で岩も土と同様に削る */
  rockPower: number;
}

export interface SplitDef {
  count: number;
  spreadDeg: number; // 全体の拡散角
  /** 'apex' = 最高点で分裂, 'time' = 発射からtriggerTime秒後に分裂 */
  trigger: 'apex' | 'time';
  triggerTime: number;
  speedScale: number;
  child: WarheadDef;
}

export interface WeaponFx {
  color: number; // 弾の発光色
  trailColor: number;
  explosionScale: number;
  shake: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  short: string;
  description: string;
  delayKey: DelayKey;
  behavior: BehaviorId;
  muzzleSpeed: number; // パワー100時の初速 px/s
  mass: number; // 風の影響を質量で割る
  gravityScale: number;
  windFactor: number;
  warhead: WarheadDef;
  split?: SplitDef;
  fx: WeaponFx;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  normal: {
    id: 'normal',
    name: '通常弾',
    short: 'NORMAL',
    description: '標準的な放物線弾。安定した火力と地形破壊。',
    delayKey: 'normalShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 260, blastRadius: 34, craterRadius: 22, craterShape: 'circle', rockPower: 0.55 },
    fx: { color: 0xffd36b, trailColor: 0xffa040, explosionScale: 1, shake: 6 },
  },
  split: {
    id: 'split',
    name: '分裂弾',
    short: 'SPLIT',
    description: '最高点で5発に分裂し広範囲を制圧。風の影響を受けやすい。',
    delayKey: 'splitShot',
    behavior: 'split',
    muzzleSpeed: 520,
    mass: 0.8,
    gravityScale: 1,
    windFactor: 1.15,
    warhead: { damage: 90, blastRadius: 22, craterRadius: 12, craterShape: 'circle', rockPower: 0.4 },
    split: {
      count: 5,
      spreadDeg: 34,
      trigger: 'apex',
      triggerTime: 1.2,
      speedScale: 1,
      child: { damage: 105, blastRadius: 24, craterRadius: 13, craterShape: 'circle', rockPower: 0.4 },
    },
    fx: { color: 0x7dfcff, trailColor: 0x40c8ff, explosionScale: 0.7, shake: 4 },
  },
  terrain: {
    id: 'terrain',
    name: '地形破壊弾',
    short: 'DRILL',
    description: '大きく深く地形を抉る。敵の足場を崩して落下させる戦術向け。',
    delayKey: 'terrainShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1.4,
    gravityScale: 1.05,
    windFactor: 0.7,
    warhead: { damage: 110, blastRadius: 30, craterRadius: 40, craterShape: 'drill', rockPower: 1 },
    fx: { color: 0xff5cf0, trailColor: 0xb04dff, explosionScale: 1.35, shake: 9 },
  },
};

export const WEAPON_LIST: WeaponDef[] = Object.values(WEAPONS);
