import type { HitType } from '../combat/damage';
import type { DelayTable } from '../data/delays';
import type { HitTable } from '../data/hit';
import type { PilotId } from '../data/pilots';
import type { TankId } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import type { TankBody } from '../physics/tankBody';

export type Difficulty = 'easy' | 'normal' | 'hard';
export type Controller = 'human' | 'ai' | 'dummy';
export type BattleMode = 'vsAi' | 'practice';

export interface UnitSetup {
  tankId: TankId;
  team: number;
  controller: Controller;
  difficulty?: Difficulty;
  name: string;
  pilotId?: PilotId;
  tankLimitBreak?: number;
  pilotLimitBreak?: number;
}

export interface BattleSetup {
  seed: number;
  stageId: string;
  mode: BattleMode;
  units: UnitSetup[];
  delays?: Partial<DelayTable>;
  hit?: Partial<HitTable>;
}

export interface UnitStats {
  damageDealt: number;
  damageTaken: number;
  shots: number;
  hits: number;
  perfectHits: number;
  terrainDestroyed: number;
  kills: number;
}

export interface TankState extends TankBody {
  id: number;
  defId: TankId;
  pilotId?: PilotId;
  team: number;
  name: string;
  controller: Controller;
  difficulty?: Difficulty;
  facing: 1 | -1;
  angle: number;
  power: number;
  weaponId: WeaponId;
  hp: number;
  maxHp: number;
  alive: boolean;
  deathCause?: 'hp' | 'fall';
  nextTime: number;
  lastActSeq: number;
  moveUsed: number;
  stats: UnitStats;
  /** 直前の射撃（HUDの前回マーカー用） */
  lastShot?: { angle: number; power: number };
}

export type BattleCommand =
  | { type: 'aim'; angle: number }
  | { type: 'power'; power: number }
  | { type: 'weapon'; weaponId: WeaponId }
  | { type: 'face'; facing: 1 | -1 }
  | { type: 'move'; dir: -1 | 0 | 1 }
  | { type: 'fire' }
  | { type: 'endTurn' };

export interface RecordedCommand {
  tick: number;
  unitId: number;
  cmd: BattleCommand;
}

export type Phase = 'aiming' | 'flight' | 'settling' | 'over';
export type BattleResult = 'victory' | 'defeat';

export type BattleEvent =
  | { type: 'turnStart'; tick: number; unitId: number; wind: number; turn: number }
  | {
      type: 'fire';
      tick: number;
      unitId: number;
      weaponId: WeaponId;
      x: number;
      y: number;
      angle: number;
      power: number;
      facing: 1 | -1;
    }
  | { type: 'projectileSpawn'; tick: number; projId: number; parentId?: number; x: number; y: number; weaponId: WeaponId; generation: number }
  | { type: 'split'; tick: number; projId: number; x: number; y: number; weaponId: WeaponId }
  | {
      type: 'explosion';
      tick: number;
      projId: number;
      ownerId: number;
      x: number;
      y: number;
      weaponId: WeaponId;
      generation: number;
      blastRadius: number;
      craterRadius: number;
      removed: number;
      removedByMaterial: number[];
      directTankId?: number;
    }
  | { type: 'projectileLost'; tick: number; projId: number; x: number; y: number }
  | { type: 'damage'; tick: number; unitId: number; sourceId: number; amount: number; hitType: HitType; x: number; y: number; hpAfter: number }
  | { type: 'destroyed'; tick: number; unitId: number; cause: 'hp' | 'fall'; x: number; y: number }
  | { type: 'turnEnd'; tick: number; unitId: number; delay: number; nextTime: number; fired: boolean }
  | { type: 'battleEnd'; tick: number; result: BattleResult };
