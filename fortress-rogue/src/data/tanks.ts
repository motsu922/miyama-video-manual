import type { WeaponId } from './weapons';

export type TankId = 'storm' | 'vulcan' | 'phantom';

export interface LocalRect {
  /** 機体ローカル座標。x: 前方が正（向きで反転）, y: 接地点を0とし上が負 */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface TankDef {
  id: TankId;
  name: string;
  nameEn: string;
  role: string;
  description: string;
  maxHp: number;
  firepower: number; // 与ダメージ倍率
  armor: number; // 被ダメージ倍率（1未満で軽減）
  craterMult: number; // 地形破壊半径倍率
  moveRange: number; // 1行動あたりの移動可能距離(px)
  moveSpeed: number; // px/s
  climbMaxDeg: number; // 登坂可能角度
  delayMult: number; // ディレイ倍率
  initiative: number; // 初期ディレイ
  weapons: WeaponId[];
  hitbox: { w: number; h: number };
  weakPoints: LocalRect[];
  barrel: { pivotX: number; pivotY: number; length: number };
  /** UI表示用の評価値(1〜5) */
  ratings: { hp: number; power: number; mobility: number; delay: number };
  delayTrait: string;
}

export const TANKS: Record<TankId, TankDef> = {
  storm: {
    id: 'storm',
    name: 'ストームタンク',
    nameEn: 'STORM',
    role: 'バランス型',
    description: '標準的な火力と移動力を備えた扱いやすい主力戦車。初心者向け。',
    maxHp: 1000,
    firepower: 1,
    armor: 1,
    craterMult: 1,
    moveRange: 120,
    moveSpeed: 48,
    climbMaxDeg: 50,
    delayMult: 1,
    initiative: 20,
    weapons: ['normal', 'split', 'terrain'],
    hitbox: { w: 26, h: 16 },
    weakPoints: [{ x: -5, y: -17, w: 11, h: 4, label: '砲塔ハッチ' }],
    barrel: { pivotX: 2, pivotY: -14, length: 13 },
    ratings: { hp: 3, power: 3, mobility: 3, delay: 3 },
    delayTrait: '標準 ×1.00',
  },
  vulcan: {
    id: 'vulcan',
    name: 'バルカンキャノン',
    nameEn: 'VULCAN',
    role: '重砲撃型',
    description: '高火力・高耐久の重戦車。動きは鈍く行動間隔も長いが、地形を大きく抉る。',
    maxHp: 1100,
    firepower: 1.15,
    armor: 1,
    craterMult: 1.3,
    moveRange: 70,
    moveSpeed: 30,
    climbMaxDeg: 42,
    delayMult: 1.22,
    initiative: 45,
    weapons: ['normal', 'split', 'terrain'],
    hitbox: { w: 32, h: 19 },
    weakPoints: [{ x: -16, y: -19, w: 7, h: 6, label: '後部機関' }],
    barrel: { pivotX: 4, pivotY: -16, length: 16 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.22',
  },
  phantom: {
    id: 'phantom',
    name: 'ファントム',
    nameEn: 'PHANTOM',
    role: '軽戦車型',
    description: '高機動・低ディレイの軽戦車。耐久は低いが、位置取りと連続行動で翻弄する。',
    maxHp: 820,
    firepower: 0.92,
    armor: 1,
    craterMult: 0.9,
    moveRange: 190,
    moveSpeed: 72,
    climbMaxDeg: 58,
    delayMult: 0.76,
    initiative: 0,
    weapons: ['normal', 'split', 'terrain'],
    hitbox: { w: 24, h: 13 },
    weakPoints: [{ x: -2, y: -14, w: 7, h: 4, label: 'センサー' }],
    barrel: { pivotX: 2, pivotY: -11, length: 15 },
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '俊敏 ×0.76',
  },
};

export const TANK_LIST: TankDef[] = Object.values(TANKS);
