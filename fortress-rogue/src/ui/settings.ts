export interface Settings {
  quality: 'high' | 'low';
  sfx: boolean;
  bgm: boolean;
  shake: boolean;
  showFps: boolean;
  /** パワー操作：'charge' = 発射ボタン長押しで溜めて離して撃つ / 'numeric' = 数値を指定して撃つ */
  powerMode: 'charge' | 'numeric';
}

const KEY = 'fortress-rogue.settings.v1';
const DEFAULTS: Settings = { quality: 'high', sfx: true, bgm: true, shake: true, showFps: false, powerMode: 'charge' };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* ストレージ不可でも既定値で動作 */
  }
  const lowEnd = typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent) && (navigator.hardwareConcurrency ?? 8) <= 4;
  return { ...DEFAULTS, quality: lowEnd ? 'low' : 'high' };
}

export const settings: Settings = load();

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* noop */
  }
}
