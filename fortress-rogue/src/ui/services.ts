import type { Background3D } from '../background/background3d';
import type { BattleMode, Difficulty } from '../core/types';
import type { PilotId } from '../data/pilots';
import type { TankId } from '../data/tanks';

/** シーン間で共有するサービス */
export const services: { bg: Background3D | null } = { bg: null };

export interface BattleConfig {
  mode: BattleMode;
  playerTank: TankId;
  pilotId: PilotId;
  difficulty: Difficulty;
  enemyCount: number;
  stageId: string; // 'random' 可
  seed?: number;
}

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;
