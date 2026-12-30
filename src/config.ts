export const COLORS = {
  worldWhite: 0xf4f6f9,
  concrete: 0xdfe4ea,
  trimDark: 0x2b3038,
  edgeLine: 0x3a404a,
  fogBg: 0xeef1f5,
  enemyMaroon: 0x8e1126,
  enemyDeepMaroon: 0x3a040d,
  enemyCoreRuby: 0xff2947,
  bulletCrimson: 0xff3322,
  bulletHot: 0xff7b54,
  weaponObsidian: 0x0a0c10,
  weaponEdge: 0x8a96a8,
  glassTint: 0xd8eaf6,
  hemiSky: 0xdfe9ff,
  hemiGround: 0xcfc8bc,
  sunColor: 0xfff4e6,
} as const;

export const FIXED_DT = 1 / 120;
export const MAX_FRAME_DT = 0.1;
export const MAX_STEPS_PER_FRAME = 10;

export const TIME = {
  idle: 0.025,
  max: 1.0,
  lookMin: 0.04,
  lookMax: 0.08,
  lookSpeedFactor: 0.00025,
  airborneFloor: 0.55,
  spikeFire: 0.85,
  spikeMelee: 0.75,
  spikeThrow: 1.0,
  spikeGrab: 0.28,
  spikeHold: 0.12,
  spikeDecay: 0.2,
  omegaRise: 19,
  omegaFall: 13.5,
} as const;

export const PLAYER = {
  radius: 0.35,
  height: 1.8,
  eyeHeight: 1.62,
  walkSpeed: 5.8,
  groundAccel: 76,
  groundFriction: 19,
  airAccel: 20,
  gravity: 17,
  floatGravityScale: 0.32,
  floatMaxFallSpeed: 1.9,
  jumpVel: 5.8,
  coyoteTime: 0.12,
  jumpBuffer: 0.12,
  stepHeight: 0.45,
  baseSens: 0.0022,
} as const;

export const WEAPONS = {
  pistol: { name: 'PISTOL', ammo: 6, cooldown: 0.3, pellets: 1, spreadDeg: 0.6 },
  revolver: { name: '.50 MAGNUM', ammo: 6, cooldown: 0.44, pellets: 1, spreadDeg: 0.15 },
  shotgun: { name: 'SHOTGUN', ammo: 2, cooldown: 0.65, pellets: 7, spreadDeg: 5.0 },
  smg: { name: 'SMG', ammo: 24, burstCount: 3, burstInterval: 0.08, cooldown: 0.4, pellets: 1, spreadDeg: 2.2 },
  dual: { name: 'AKIMBO AUTO-9', ammo: 28, cooldown: 0.075, pellets: 1, spreadDeg: 2.1, auto: true },
  ak47: { name: 'AK-47', ammo: 30, cooldown: 0.11, pellets: 1, spreadDeg: 1.4, auto: true },
  railgun: { name: 'HYPERION RAIL', ammo: 3, cooldown: 0.92, pellets: 1, spreadDeg: 0.0, pierce: 4 },
  rpg: { name: 'RPG-7', ammo: 2, cooldown: 1.15, blastRadius: 4.8, outerStaggerRadius: 6.8, selfDamageRadius: 2.1 },
  katana: { name: 'KATANA', ammo: 0, cooldown: 0.32, arcDeg: 110, range: 2.3 },
  shuriken: { name: 'SHURIKEN', ammo: 5, cooldown: 0.22, pellets: 1, spreadDeg: 0.3 },
} as const;

export const PROJECTILES = {
  enemySpeed: 24,
  playerSpeed: 70,
  revolverSpeed: 96,
  railgunSpeed: 155,
  shurikenSpeed: 54,
  playerRocketSpeed: 34,
  enemyRocketSpeed: 17,
  rocketClashRadius: 0.34,
  poolSize: 256,
  bulletClashRadius: 0.15,
  nearMissRadius: 1.2,
  glassSpeedKeep: 0.85,
} as const;

export const THROW = {
  speed: 18,
  upBoost: 2.0,
  catchDist: 2.8,
  catchAngleDeg: 30,
  pickupDist: 2.8,
  pickupAngleDeg: 24,
  lmbPickupDist: 2.3,
  lmbPickupAngleDeg: 11,
  punchRange: 1.9,
  punchCheckRange: 2.3,
  punchCooldown: 0.28,
} as const;

export type Quality = 'low' | 'medium' | 'high';

export interface GameSettings {
  sensitivity: number;
  fov: number;
  quality: Quality;
  volume: number;
}

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  fov: 85,
  quality: 'high',
  volume: 0.75,
};
