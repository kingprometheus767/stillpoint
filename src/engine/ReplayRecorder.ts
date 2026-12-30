import type { ItemType, ProjStyle, WeaponType } from '../levels/types.ts';
import type { ShatterKind } from './EventBus.ts';

export const POSE_PARAM_COUNT = 10;

export interface ReplayEnemySnap {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  alive: boolean;
  weapon: WeaponType | null;
  pose: number[];
}

export interface ReplayItemSnap {
  id: number;
  type: ItemType;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  visible: boolean;
}

export interface ReplayBulletSnap {
  id: number;
  x: number;
  y: number;
  z: number;
  fromPlayer: boolean;
  isRocket?: boolean;
  style?: ProjStyle;
}

export interface ReplayFrame {
  time: number;
  px: number;
  py: number;
  pz: number;
  pqx: number;
  pqy: number;
  pqz: number;
  pqw: number;
  held: ItemType | null;
  enemies: ReplayEnemySnap[];
  items: ReplayItemSnap[];
  bullets: ReplayBulletSnap[];
}

export type ReplayEvent =
  | {
      time: number;
      type: 'shatter';
      seed: number;
      ox: number;
      oy: number;
      oz: number;
      ix: number;
      iy: number;
      iz: number;
      kind: ShatterKind;
    }
  | { time: number; type: 'glass'; id: string }
  | { time: number; type: 'hazard'; id: string }
  | { time: number; type: 'muzzle'; x: number; y: number; z: number; dx: number; dy: number; dz: number; weapon: WeaponType }
  | { time: number; type: 'telegraph'; mx: number; my: number; mz: number; tx: number; ty: number; tz: number; duration: number }
  | { time: number; type: 'explosion'; x: number; y: number; z: number; radius: number; seed: number };

const SAMPLE_INTERVAL = 1 / 60;

export class ReplayRecorder {
  readonly frames: ReplayFrame[] = [];
  readonly events: ReplayEvent[] = [];
  private nextSampleTime = 0;

  reset(): void {
    this.frames.length = 0;
    this.events.length = 0;
    this.nextSampleTime = 0;
  }

  recordEvent(ev: ReplayEvent): void {
    this.events.push(ev);
  }

  maybeSample(worldTime: number, buildFrame: () => ReplayFrame): void {
    if (worldTime < this.nextSampleTime) return;
    this.nextSampleTime = worldTime + SAMPLE_INTERVAL;
    this.frames.push(buildFrame());
  }

  forceSample(buildFrame: () => ReplayFrame): void {
    this.frames.push(buildFrame());
  }

  duration(): number {
    if (this.frames.length === 0) return 0;
    return this.frames[this.frames.length - 1].time;
  }
}
