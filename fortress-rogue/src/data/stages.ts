export type BackgroundThemeId = 'sunsetCanyon' | 'skyRuins' | 'twilightHighland';

export interface StageDef {
  id: string;
  name: string;
  nameEn: string;
  theme: BackgroundThemeId;
  width: number;
  height: number;
  terrainSeed: number;
  surfaceBase: number; // 地表の基準y
  surfaceAmp: number; // 起伏の振幅
  surfaceScale: number; // 起伏の横スケール(px)
  thicknessMin: number;
  thicknessMax: number;
  edgeTaper: number; // 陸地端の下面のすぼまり幅
  /** 空白（谷・裂け目）。ここに落ちるとステージ外 */
  gaps: { x: number; w: number }[];
  /** 浮遊足場 */
  islands: { x: number; y: number; w: number; h: number }[];
  rockDensity: number; // 0〜1
  /** 出撃位置x: [プレイヤー, 敵1, 敵2, ...] */
  spawns: number[];
}

export const STAGES: StageDef[] = [
  {
    id: 'canyon',
    name: '夕焼けの渓谷',
    nameEn: 'SUNSET CANYON',
    theme: 'sunsetCanyon',
    width: 1200,
    height: 440,
    terrainSeed: 1201,
    surfaceBase: 270,
    surfaceAmp: 55,
    surfaceScale: 170,
    thicknessMin: 60,
    thicknessMax: 120,
    edgeTaper: 70,
    gaps: [{ x: 575, w: 56 }],
    islands: [{ x: 603, y: 175, w: 70, h: 20 }],
    rockDensity: 0.32,
    spawns: [170, 1010, 820],
  },
  {
    id: 'sky',
    name: '浮遊島の遺跡',
    nameEn: 'SKY RUINS',
    theme: 'skyRuins',
    width: 1200,
    height: 440,
    terrainSeed: 777,
    surfaceBase: 260,
    surfaceAmp: 40,
    surfaceScale: 130,
    thicknessMin: 36,
    thicknessMax: 80,
    edgeTaper: 90,
    gaps: [
      { x: 0, w: 36 },
      { x: 380, w: 70 },
      { x: 770, w: 70 },
      { x: 1164, w: 36 },
    ],
    islands: [
      { x: 414, y: 160, w: 60, h: 18 },
      { x: 805, y: 150, w: 60, h: 18 },
    ],
    rockDensity: 0.2,
    spawns: [190, 1000, 610],
  },
  {
    id: 'highland',
    name: '黄昏の高原',
    nameEn: 'TWILIGHT HIGHLAND',
    theme: 'twilightHighland',
    width: 1200,
    height: 440,
    terrainSeed: 4242,
    surfaceBase: 250,
    surfaceAmp: 80,
    surfaceScale: 220,
    thicknessMin: 70,
    thicknessMax: 150,
    edgeTaper: 60,
    gaps: [
      { x: 0, w: 24 },
      { x: 1176, w: 24 },
    ],
    islands: [],
    rockDensity: 0.45,
    spawns: [200, 980, 640],
  },
];

export function getStage(id: string): StageDef {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}
