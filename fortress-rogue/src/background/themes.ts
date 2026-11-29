import type { BackgroundThemeId } from '../data/stages';

export interface ThemeDef {
  skyTop: number;
  skyHorizon: number;
  skyBottom: number;
  sunColor: number;
  sunDir: [number, number, number];
  sunSize: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  sunLight: number;
  sunIntensity: number;
  mountain: [number, number, number]; // 低・中・高（雪）
  rock: [number, number];
  cloud: number;
  stars: boolean;
  canyon: boolean;
  waterfall: boolean;
  islands: number;
  structure: 'none' | 'tower' | 'ring' | 'colossus';
  moons: boolean;
}

export const THEMES: Record<BackgroundThemeId, ThemeDef> = {
  sunsetCanyon: {
    skyTop: 0x2a1d5c,
    skyHorizon: 0xf07a40,
    skyBottom: 0x5a2a3a,
    sunColor: 0xffb060,
    sunDir: [0.35, 0.06, -1],
    sunSize: 1,
    fog: 0xb05a4a,
    fogNear: 180,
    fogFar: 1300,
    hemiSky: 0xffb38a,
    hemiGround: 0x3a2030,
    sunLight: 0xffa060,
    sunIntensity: 2.2,
    mountain: [0x5a3040, 0x8a4a48, 0xe8b0a0],
    rock: [0x8a4030, 0xb86a48],
    cloud: 0xffb090,
    stars: false,
    canyon: true,
    waterfall: true,
    islands: 2,
    structure: 'colossus',
    moons: false,
  },
  skyRuins: {
    skyTop: 0x1a4a9a,
    skyHorizon: 0x9ad8ff,
    skyBottom: 0x2a4a7a,
    sunColor: 0xfff2d0,
    sunDir: [-0.4, 0.35, -1],
    sunSize: 0.7,
    fog: 0x8ab8e0,
    fogNear: 140,
    fogFar: 1000,
    hemiSky: 0xcfe8ff,
    hemiGround: 0x2a3a5a,
    sunLight: 0xfff0d0,
    sunIntensity: 2.4,
    mountain: [0x3a5a7a, 0x5a7a9a, 0xeaf4ff],
    rock: [0x6a6a7a, 0x9a9aaa],
    cloud: 0xffffff,
    stars: false,
    canyon: false,
    waterfall: true,
    islands: 7,
    structure: 'ring',
    moons: false,
  },
  twilightHighland: {
    skyTop: 0x0a0a2a,
    skyHorizon: 0x7a4aa0,
    skyBottom: 0x1a1030,
    sunColor: 0xff70c0,
    sunDir: [0.5, 0.02, -1],
    sunSize: 1.3,
    fog: 0x4a3070,
    fogNear: 100,
    fogFar: 850,
    hemiSky: 0x8a70d0,
    hemiGround: 0x150f25,
    sunLight: 0xd080ff,
    sunIntensity: 1.6,
    mountain: [0x1e1838, 0x3a2a5a, 0xb8a8e0],
    rock: [0x3a3050, 0x5a4a70],
    cloud: 0xa080d0,
    stars: true,
    canyon: false,
    waterfall: false,
    islands: 3,
    structure: 'tower',
    moons: true,
  },
};
