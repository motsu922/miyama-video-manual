import { newSave, sanitizeSave } from './collection';
import type { SaveData } from './collection';

const KEY = 'fortress-rogue.save.v1';

/** 所持データの保存先（ブラウザの localStorage。使えない環境ではメモリ上のみ） */
function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return sanitizeSave(JSON.parse(raw));
  } catch {
    /* noop */
  }
  return newSave();
}

export const save: SaveData = load();

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* 保存不可でもプレイは継続 */
  }
}

export function resetSave(): void {
  Object.assign(save, newSave());
  persist();
}
