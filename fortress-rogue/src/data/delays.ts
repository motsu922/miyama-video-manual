import raw from './json/delays.json';

export interface DelayTable {
  moveOnly: number;
  normalShot: number;
  splitShot: number;
  terrainShot: number;
  doubleShot: number;
  special: number;
  movePerPx: number;
}

export type DelayKey = Exclude<keyof DelayTable, 'movePerPx'>;

export const DEFAULT_DELAYS: DelayTable = {
  moveOnly: raw.moveOnly,
  normalShot: raw.normalShot,
  splitShot: raw.splitShot,
  terrainShot: raw.terrainShot,
  doubleShot: raw.doubleShot,
  special: raw.special,
  movePerPx: raw.movePerPx,
};
