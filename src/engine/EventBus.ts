import type { ProjStyle, WeaponType } from '../levels/types.ts';

export type ShatterKind = 'enemy' | 'challenger' | 'glass' | 'bottle' | 'monitor';

export interface GameEvents {
  bulletSpawned: { id: number; x: number; y: number; z: number; fromPlayer: boolean; isRocket?: boolean; style?: ProjStyle };
  bulletRemoved: { id: number; x: number; y: number; z: number; reason: 'hit' | 'clash' | 'expire' };
  explosion: { x: number; y: number; z: number; radius: number; fromPlayer: boolean; seed: number };
  shellEjected: { x: number; y: number; z: number; vx: number; vy: number; vz: number };
  enemyKilled: {
    enemyId: number;
    seed: number;
    ox: number;
    oy: number;
    oz: number;
    ix: number;
    iy: number;
    iz: number;
  };
  enemySpawned: { enemyId: number };
  glassBroken: { id: string; seed: number; ox: number; oy: number; oz: number; ix: number; iy: number; iz: number };
  hazardDetonated: { id: string; x: number; y: number; z: number };
  jumpPadTriggered: { id: string; x: number; y: number; z: number };
  bulletRicochet: { id: number; x: number; y: number; z: number; nx: number; ny: number; nz: number };
  itemShattered: { seed: number; ox: number; oy: number; oz: number; ix: number; iy: number; iz: number; kind: ShatterKind };
  itemDropped: { itemId: number; x: number; y: number; z: number };
  muzzleFlash: { x: number; y: number; z: number; dx: number; dy: number; dz: number; weapon: WeaponType; fromPlayer: boolean; enemyId?: number };
  telegraph: { enemyId: number; mx: number; my: number; mz: number; tx: number; ty: number; tz: number; duration: number; melee: boolean };
  playerDied: { reason: string };
  punch: { x: number; y: number; z: number; hit: boolean };
  katanaSlash: { x: number; y: number; z: number };
  throw: { x: number; y: number; z: number };
  catch: { itemId: number };
  pickup: { itemId: number };
  dryFire: {};
  bulletDeflected: { x: number; y: number; z: number };
  nearMiss: { x: number; y: number; z: number };
  impactSpark: { x: number; y: number; z: number; nx: number; ny: number; nz: number };
  disarm: { enemyId: number };
  railShock: { x: number; y: number; z: number; dx: number; dy: number; dz: number };
  callout: { text: string; tone: 'cyan' | 'red' | 'gold' };
  levelCleared: {};
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<keyof GameEvents, Set<Handler<unknown>>>();

  on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as Handler<unknown>);
    return () => set!.delete(handler as Handler<unknown>);
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const h of set) {
      h(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
