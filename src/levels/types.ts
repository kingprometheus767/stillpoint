export type WeaponType =
  | 'pistol'
  | 'revolver'
  | 'shotgun'
  | 'smg'
  | 'dual'
  | 'ak47'
  | 'railgun'
  | 'rpg'
  | 'katana'
  | 'shuriken';
export type ProjStyle = 'bullet' | 'rocket' | 'rail' | 'revolver' | 'shuriken';
export type ItemType = WeaponType | 'bottle' | 'monitor';
export type Role = 'suppressor' | 'flanker' | 'pressurer';
export type V3 = [number, number, number];

export type BoxKind = 'wall' | 'floor' | 'pillar' | 'cover' | 'trim' | 'glass' | 'beam' | 'ricochet';
export type Finish = 'white' | 'concrete' | 'dark';

export interface BoxDef {
  min: V3;
  max: V3;
  kind: BoxKind;
  finish?: Finish;
  id?: string;
}

export interface RampDef {
  min: [number, number];
  max: [number, number];
  y0: number;
  y1: number;
  axis: 'x' | 'z';
}

export interface HazardDef {
  id: string;
  pos: V3; // base center [x, y, z]
  blastRadius?: number; // default 5.2
}

export interface JumpPadDef {
  id: string;
  pos: V3; // floor surface center [x, y, z]
  size?: [number, number]; // XZ footprint, default [1.9, 1.9]
  boost: V3; // launch velocity [vx, vy, vz]
}

export interface MoverDef {
  id: string;
  size: V3; // [width, height, depth]
  from: V3; // center [x, y, z] at t=0
  to: V3; // center [x, y, z] at t=1
  period: number; // world seconds per cycle
  phase?: number; // 0..1 offset
  mode: 'pingpong' | 'loop';
  finish?: Finish;
  lethal?: boolean;
  rideable?: boolean;
}

export interface EnemySpawn {
  pos: V3;
  weapon: WeaponType | null;
  roleHint?: Role;
}

export interface LevelDef {
  id: number;
  name: string;
  subtitle: string;
  bounds: { min: V3; max: V3 };
  boxes: BoxDef[];
  ramps: RampDef[];
  hazards?: HazardDef[];
  jumpPads?: JumpPadDef[];
  movers?: MoverDef[];
  playerSpawn: { pos: V3; yaw: number };
  playerWeapon: WeaponType | null;
  enemies: EnemySpawn[];
  reinforcements?: { afterKills: number; spawns: EnemySpawn[] };
  items: { type: ItemType; pos: V3 }[];
  sunDir: V3;
  maxFireTokens?: number;
}
