import { Quaternion, Vector3 } from 'three';
import { WEAPONS } from '../config.ts';
import type { EventBus } from '../engine/EventBus.ts';
import { InterpTransform } from '../engine/Interp.ts';
import { RAY_MASK_BULLET, createRayHit, type PhysicsWorld } from '../engine/Physics.ts';
import type { ItemType, WeaponType } from '../levels/types.ts';

export type ItemState = 'held_player' | 'held_enemy' | 'loose' | 'thrown' | 'broken';

export interface WorldItem {
  id: number;
  type: ItemType;
  state: ItemState;
  pos: Vector3;
  vel: Vector3;
  quat: Quaternion;
  angVel: Vector3;
  ammo: number;
  ownerId: number; // -1 none, 0 player, >0 enemy id
  airborne: boolean;
  throwAge: number;
  transform: InterpTransform;
}

export function isWeaponType(t: ItemType): t is WeaponType {
  return (
    t === 'pistol' ||
    t === 'revolver' ||
    t === 'shotgun' ||
    t === 'smg' ||
    t === 'dual' ||
    t === 'ak47' ||
    t === 'railgun' ||
    t === 'rpg' ||
    t === 'katana' ||
    t === 'shuriken'
  );
}

export function defaultAmmo(t: ItemType): number {
  if (t === 'pistol') return WEAPONS.pistol.ammo;
  if (t === 'revolver') return WEAPONS.revolver.ammo;
  if (t === 'shotgun') return WEAPONS.shotgun.ammo;
  if (t === 'smg') return WEAPONS.smg.ammo;
  if (t === 'dual') return WEAPONS.dual.ammo;
  if (t === 'ak47') return WEAPONS.ak47.ammo;
  if (t === 'railgun') return WEAPONS.railgun.ammo;
  if (t === 'rpg') return WEAPONS.rpg.ammo;
  if (t === 'shuriken') return WEAPONS.shuriken.ammo;
  return 0;
}

const ITEM_RADIUS = 0.2;
const ITEM_GRAVITY = 14.5;
const _tmpQuat = new Quaternion();
const _axis = new Vector3();

export class ItemManager {
  readonly items: WorldItem[] = [];
  private nextId = 1;
  private hit = createRayHit();
  private seedCounter = 1000;

  clear(): void {
    this.items.length = 0;
    this.nextId = 1;
  }

  spawn(type: ItemType, x: number, y: number, z: number, state: ItemState = 'loose', ammo?: number): WorldItem {
    const item: WorldItem = {
      id: this.nextId++,
      type,
      state,
      pos: new Vector3(x, y, z),
      vel: new Vector3(),
      quat: new Quaternion(),
      angVel: new Vector3(),
      ammo: ammo ?? defaultAmmo(type),
      ownerId: -1,
      airborne: false,
      throwAge: 0,
      transform: new InterpTransform(),
    };
    item.transform.teleport(item.pos, item.quat);
    this.items.push(item);
    return item;
  }

  snapshotAll(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].transform.snapshot();
    }
  }

  throwItem(item: WorldItem, ox: number, oy: number, oz: number, vx: number, vy: number, vz: number, ownerId: number): void {
    item.state = 'thrown';
    item.ownerId = ownerId;
    item.pos.set(ox, oy, oz);
    item.vel.set(vx, vy, vz);
    item.angVel.set(11, 4, 6);
    item.airborne = true;
    item.throwAge = 0;
    item.transform.teleport(item.pos, item.quat);
  }

  dropFromEnemy(item: WorldItem, x: number, y: number, z: number, awayX: number, awayZ: number, strongPop: boolean): void {
    item.state = 'loose';
    item.ownerId = -1;
    item.pos.set(x, y, z);
    const len = Math.hypot(awayX, awayZ) || 1;
    const hSpeed = strongPop ? 2.6 : 1.3;
    item.vel.set((awayX / len) * hSpeed, strongPop ? 5.2 : 2.6, (awayZ / len) * hSpeed);
    item.angVel.set(7, 5, 4);
    item.airborne = true;
    item.throwAge = 0;
    item.transform.teleport(item.pos, item.quat);
  }

  step(
    dt: number,
    physics: PhysicsWorld,
    events: EventBus,
    onThrownHitEnemy: (item: WorldItem, enemyId: number) => void,
    enemyHitTest: (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      radius: number
    ) => number,
    onGlassBroken?: (id: string) => void,
    onHazardHit?: (id: string) => void
  ): void {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.state !== 'loose' && it.state !== 'thrown') continue;
      if (!it.airborne && it.vel.lengthSq() < 1e-4) continue;

      const prevX = it.pos.x;
      const prevY = it.pos.y;
      const prevZ = it.pos.z;

      it.vel.y -= ITEM_GRAVITY * dt;
      it.pos.x += it.vel.x * dt;
      it.pos.y += it.vel.y * dt;
      it.pos.z += it.vel.z * dt;

      if (it.state === 'thrown') {
        it.throwAge += dt;
        const hitEnemyId = enemyHitTest(prevX, prevY, prevZ, it.pos.x, it.pos.y, it.pos.z, 0.32);
        if (hitEnemyId >= 0) {
          onThrownHitEnemy(it, hitEnemyId);
          const isEmptyGun = isWeaponType(it.type) && it.type !== 'katana' && it.ammo <= 0;
          if (it.type === 'bottle' || it.type === 'monitor' || isEmptyGun) {
            it.state = 'broken';
            events.emit('itemShattered', {
              seed: ++this.seedCounter,
              ox: it.pos.x,
              oy: it.pos.y,
              oz: it.pos.z,
              ix: it.vel.x * 0.45,
              iy: 2.5,
              iz: it.vel.z * 0.45,
              kind: it.type === 'bottle' ? 'bottle' : 'monitor',
            });
            continue;
          }
          // Bounce weapon off enemy slightly upward so player could catch it
          it.state = 'loose';
          it.vel.x *= -0.25;
          it.vel.z *= -0.25;
          it.vel.y = 4.2;
          it.ownerId = -1;
        }
      }

      // Swept collision with world/glass
      const dx = it.pos.x - prevX;
      const dy = it.pos.y - prevY;
      const dz = it.pos.z - prevZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 1e-7) {
        const hit = physics.raycast(
          prevX,
          prevY,
          prevZ,
          dx / dist,
          dy / dist,
          dz / dist,
          dist + ITEM_RADIUS,
          RAY_MASK_BULLET,
          this.hit
        );
        if (hit) {
          if (this.hit.box && this.hit.box.kind === 'glass') {
            const broken = physics.breakGlass(this.hit.box.id);
            if (broken) {
              events.emit('glassBroken', {
                id: broken.id,
                seed: ++this.seedCounter,
                ox: this.hit.x,
                oy: this.hit.y,
                oz: this.hit.z,
                ix: dx / dist * 7,
                iy: 1.5,
                iz: dz / dist * 7,
              });
              onGlassBroken?.(broken.id);
            }
            if (it.type === 'bottle' || it.type === 'monitor') {
              it.state = 'broken';
              events.emit('itemShattered', {
                seed: ++this.seedCounter,
                ox: this.hit.x,
                oy: this.hit.y,
                oz: this.hit.z,
                ix: dx / dist * 4,
                iy: 2.0,
                iz: dz / dist * 4,
                kind: it.type,
              });
              continue;
            }
            it.vel.multiplyScalar(0.72);
          } else {
            if (it.state === 'thrown' && this.hit.box?.isHazard) {
              onHazardHit?.(this.hit.box.id);
            }
            const speed = it.vel.length();
            const isEmptyGun = isWeaponType(it.type) && it.type !== 'katana' && it.ammo <= 0;
            if (it.state === 'thrown' && (it.type === 'bottle' || it.type === 'monitor' || isEmptyGun) && speed > 5.0) {
              it.state = 'broken';
              events.emit('itemShattered', {
                seed: ++this.seedCounter,
                ox: this.hit.x,
                oy: this.hit.y,
                oz: this.hit.z,
                ix: this.hit.nx * 3 + it.vel.x * 0.25,
                iy: 2.2,
                iz: this.hit.nz * 3 + it.vel.z * 0.25,
                kind: it.type === 'bottle' ? 'bottle' : 'monitor',
              });
              continue;
            }

            // Bounce response
            it.pos.set(
              this.hit.x + this.hit.nx * ITEM_RADIUS,
              this.hit.y + this.hit.ny * ITEM_RADIUS,
              this.hit.z + this.hit.nz * ITEM_RADIUS
            );
            const vn = it.vel.x * this.hit.nx + it.vel.y * this.hit.ny + it.vel.z * this.hit.nz;
            if (vn < 0) {
              it.vel.x -= 1.38 * vn * this.hit.nx;
              it.vel.y -= 1.38 * vn * this.hit.ny;
              it.vel.z -= 1.38 * vn * this.hit.nz;
              it.vel.multiplyScalar(0.68);
              it.angVel.multiplyScalar(0.6);
            }
            if (it.state === 'thrown') {
              it.state = 'loose';
              it.ownerId = -1;
            }
            if (this.hit.ny > 0.65 && it.vel.lengthSq() < 0.7) {
              it.vel.set(0, 0, 0);
              it.angVel.set(0, 0, 0);
              it.airborne = false;
            }
          }
        }
      }

      // Spin integration
      const angSpeed = it.angVel.length();
      if (angSpeed > 0.01) {
        _axis.copy(it.angVel).divideScalar(angSpeed);
        _tmpQuat.setFromAxisAngle(_axis, angSpeed * dt);
        it.quat.premultiply(_tmpQuat).normalize();
      }

      // Floor safety clamp
      if (it.pos.y < ITEM_RADIUS) {
        it.pos.y = ITEM_RADIUS;
        if (it.vel.y < 0) it.vel.y *= -0.35;
        const fDrag = Math.exp(-dt * 38);
        it.vel.x *= fDrag;
        it.vel.z *= fDrag;
        if (it.vel.lengthSq() < 0.5) {
          it.vel.set(0, 0, 0);
          it.angVel.set(0, 0, 0);
          it.airborne = false;
          if (it.state === 'thrown') it.state = 'loose';
        }
      }

      // Kinetic launch pads bounce loose/thrown items upward for mid-air catches
      if (physics.jumpPads.length > 0 && it.vel.y <= 2.0) {
        for (let pi = 0; pi < physics.jumpPads.length; pi++) {
          const pad = physics.jumpPads[pi];
          const hw = (pad.size ? pad.size[0] : 1.9) * 0.5;
          const hd = (pad.size ? pad.size[1] : 1.9) * 0.5;
          if (
            Math.abs(it.pos.x - pad.pos[0]) <= hw &&
            Math.abs(it.pos.z - pad.pos[2]) <= hd &&
            Math.abs(it.pos.y - pad.pos[1]) <= 0.45
          ) {
            it.vel.set(pad.boost[0] * 0.55, Math.max(6.8, pad.boost[1] * 0.72), pad.boost[2] * 0.55);
            it.angVel.set(8, 5, 6);
            it.airborne = true;
            break;
          }
        }
      }

      it.transform.currPos.copy(it.pos);
      it.transform.currQuat.copy(it.quat);
    }
  }
}
