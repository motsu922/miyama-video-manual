/** 8bit風パレット（チーム色など） */
export interface TeamPalette {
  dark: string;
  mid: string;
  light: string;
  hi: string;
  accent: string;
  neon: number;
}

export const TEAM_PALETTES: TeamPalette[] = [
  { dark: '#1d3a78', mid: '#2f63c4', light: '#4f9cf0', hi: '#a6e1ff', accent: '#4dfcff', neon: 0x4dfcff },
  { dark: '#6e1c25', mid: '#b4313a', light: '#ee5a4a', hi: '#ffb59a', accent: '#ffd24d', neon: 0xff5a6a },
  { dark: '#4a2a6e', mid: '#7a42b8', light: '#a874e8', hi: '#e2c4ff', accent: '#ff7af5', neon: 0xd77bff },
];

export const OUTLINE = '#0e0e18';
export const TREAD_DARK = '#23232e';
export const TREAD_MID = '#4b4b5e';
export const WHEEL = '#9a9ab2';
export const METAL_DARK = '#3a3a48';
export const METAL = '#6c6c80';
export const METAL_HI = '#b8b8cc';
