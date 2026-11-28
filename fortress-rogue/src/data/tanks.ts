import type { WeaponId } from './weapons';

export type ChassisId = 'storm' | 'vulcan' | 'phantom';
export type TankId =
  | ChassisId
  | 'storm_blaze'
  | 'vulcan_titan'
  | 'phantom_mirage'
  | 'storm_zenith'
  | 'vulcan_meteor'
  | 'phantom_nocturne';
export type Rarity = 'R' | 'SR' | 'SSR';

/** 機体固有の配色（プレイヤー機に適用）。未指定ならチーム色 */
export interface TankPaletteDef {
  dark: string;
  mid: string;
  light: string;
  hi: string;
  accent: string;
  neon: number;
}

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
  /** 車体形状（ドット絵の元になる基本機体） */
  chassis: ChassisId;
  rarity: Rarity;
  palette?: TankPaletteDef;
  /** 自弾への風の影響倍率（パイロット補正用、既定1） */
  windScale?: number;
  /** 弱点精密命中の倍率加算（パイロット補正用、既定0） */
  weakPointBonus?: number;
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

const BASE: Record<ChassisId, TankDef> = {
  storm: {
    id: 'storm',
    chassis: 'storm',
    rarity: 'R',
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
    chassis: 'vulcan',
    rarity: 'R',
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
    chassis: 'phantom',
    rarity: 'R',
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

function variant(base: ChassisId, d: Partial<TankDef> & Pick<TankDef, 'id' | 'name' | 'nameEn' | 'rarity' | 'description'>): TankDef {
  const b = BASE[base];
  return { ...b, ...d, chassis: base, ratings: { ...b.ratings, ...d.ratings } };
}

/** ガチャで入手できる派生機体（性能差は控えめ。腕前で覆せる範囲に留める） */
const VARIANTS: TankDef[] = [
  variant('storm', {
    id: 'storm_blaze',
    name: 'ストーム・ブレイズ',
    nameEn: 'STORM BLAZE',
    rarity: 'SR',
    role: '攻撃型',
    description: '砲身を強化したストームの攻撃仕様。火力がわずかに高い。',
    firepower: 1.05,
    maxHp: 980,
    ratings: { hp: 3, power: 4, mobility: 3, delay: 3 },
    palette: { dark: '#7a2a10', mid: '#c4501f', light: '#f08a3a', hi: '#ffd0a0', accent: '#ffe14d', neon: 0xff9a3d },
  }),
  variant('vulcan', {
    id: 'vulcan_titan',
    name: 'バルカン・タイタン',
    nameEn: 'VULCAN TITAN',
    rarity: 'SR',
    role: '要塞型',
    description: '追加装甲を施したバルカン。さらに打たれ強いが、さらに鈍重。',
    maxHp: 1200,
    delayMult: 1.25,
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.25',
    palette: { dark: '#2a3a2a', mid: '#4a6a3a', light: '#7a9a4a', hi: '#c8e08a', accent: '#ffd24d', neon: 0xb8f060 },
  }),
  variant('phantom', {
    id: 'phantom_mirage',
    name: 'ファントム・ミラージュ',
    nameEn: 'PHANTOM MIRAGE',
    rarity: 'SR',
    role: '偵察型',
    description: '軽量化で移動力を伸ばしたファントム。戦場を縦横に駆ける。',
    moveRange: 220,
    moveSpeed: 80,
    maxHp: 790,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    palette: { dark: '#14505a', mid: '#1f8a8a', light: '#3ac8c0', hi: '#b0fff0', accent: '#ffffff', neon: 0x5affe0 },
  }),
  variant('storm', {
    id: 'storm_zenith',
    name: 'ストーム・ゼニス',
    nameEn: 'STORM ZENITH',
    rarity: 'SSR',
    role: '万能型',
    description: '全性能を一段引き上げた黄金のストーム。癖がなく誰でも強い。',
    maxHp: 1040,
    firepower: 1.03,
    delayMult: 0.97,
    moveRange: 130,
    ratings: { hp: 4, power: 4, mobility: 3, delay: 4 },
    delayTrait: '軽快 ×0.97',
    palette: { dark: '#6a4a10', mid: '#b88a20', light: '#f0c840', hi: '#fff4b0', accent: '#ffffff', neon: 0xffd84d },
  }),
  variant('vulcan', {
    id: 'vulcan_meteor',
    name: 'バルカン・メテオ',
    nameEn: 'VULCAN METEOR',
    rarity: 'SSR',
    role: '殲滅型',
    description: '地殻破砕砲を積んだバルカン。着弾地点を大きく消し飛ばし、敵を奈落へ落とす。',
    craterMult: 1.55,
    firepower: 1.12,
    maxHp: 1080,
    ratings: { hp: 4, power: 5, mobility: 1, delay: 1 },
    palette: { dark: '#2a1040', mid: '#5a2080', light: '#9a40c0', hi: '#e0a0ff', accent: '#ff5a3d', neon: 0xd060ff },
  }),
  variant('phantom', {
    id: 'phantom_nocturne',
    name: 'ファントム・ノクターン',
    nameEn: 'PHANTOM NOCTURNE',
    rarity: 'SSR',
    role: '強襲型',
    description: '夜間強襲用のファントム。行動間隔がさらに短く、連続行動で畳みかける。',
    delayMult: 0.72,
    maxHp: 800,
    moveRange: 200,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '迅速 ×0.72',
    palette: { dark: '#101020', mid: '#24243a', light: '#3a3a5a', hi: '#8a8ab0', accent: '#ff3d6a', neon: 0xff4d8a },
  }),
];

export const TANKS: Record<TankId, TankDef> = {
  ...BASE,
  ...Object.fromEntries(VARIANTS.map((v) => [v.id, v])),
} as Record<TankId, TankDef>;

export const TANK_LIST: TankDef[] = Object.values(TANKS);
/** 基本3機体（敵機・タイトル表示用） */
export const BASE_TANKS: TankDef[] = [BASE.storm, BASE.vulcan, BASE.phantom];
