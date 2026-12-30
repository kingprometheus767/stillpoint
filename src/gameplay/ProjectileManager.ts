import { Vector3 } from 'three';
import { PLAYER, PROJECTILES } from '../config.ts';
import type { EventBus } from '../engine/EventBus.ts';
import {
  RAY_MASK_BULLET,
  createRayHit,
  segmentCapsuleHit,
  segmentSphereHit,
  type PhysicsWorld,
} from '../engine/Physics.ts';
import type { ProjStyle } from '../levels/types.ts';

export interface Bullet {
  id: number;
  alive: boolean;
  fromPlayer: boolean;
  isRocket: boolean;
  style: ProjStyle;
  ownerId: number;
  pos: Vector3;
  prevPos: Vector3;
  vel: Vector3;
  age: number;
  maxAge: number;
  bounces: number;
  wallBounceLeft: number;
  pierceLeft: number;
  hitEnemyIds: number[];
  nearMissed: boolean;
  smokeDistAcc: number;
}

export interface EnemyHitQuery {
  hitSegment(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): { enemyId: number; t: number; part: 'head' | 'chest' | 'pelvis' | 'legs' } | null;
  onBulletHit(enemyId: number, ix: number, iy: number, iz: number): void;
}

export type ExplosionCallback = (
  x: number,
  y: number,
  z: number,
  fromPlayer: boolean,
  ownerId: number
) => void;

export class ProjectileManager {
  readonly pool: Bullet[] = [];
  private nextId = 1;
  private hit = createRayHit();
  private seedCounter = 5000;

  constructor() {
    for (let i = 0; i < PROJECTILES.poolSize; i++) {
      this.pool.push({
        id: 0,
        alive: false,
        fromPlayer: false,
        isRocket: false,
        style: 'bullet',
        ownerId: -1,
        pos: new Vector3(),
        prevPos: new Vector3(),
        vel: new Vector3(),
        age: 0,
        maxAge: 3.5,
        bounces: 0,
        wallBounceLeft: 0,
        pierceLeft: 0,
        hitEnemyIds: [],
        nearMissed: false,
        smokeDistAcc: 0,
      });
    }
  }

  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].alive = false;
    }
    this.nextId = 1;
  }

  spawn(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    fromPlayer: boolean,
    ownerId: number,
    events: EventBus,
    isRocket = false,
    style?: ProjStyle
  ): Bullet | null {
    let slot: Bullet | null = null;
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].alive) {
        slot = this.pool[i];
        break;
      }
    }
    if (!slot) return null;
    const effStyle: ProjStyle = style ?? (isRocket ? 'rocket' : 'bullet');
    const effRocket = isRocket || effStyle === 'rocket';
    const len = Math.hypot(dx, dy, dz) || 1;
    const speed = effRocket
      ? fromPlayer
        ? PROJECTILES.playerRocketSpeed
        : PROJECTILES.enemyRocketSpeed
      : effStyle === 'rail'
        ? PROJECTILES.railgunSpeed
        : effStyle === 'revolver'
          ? PROJECTILES.revolverSpeed
          : effStyle === 'shuriken'
            ? PROJECTILES.shurikenSpeed
            : fromPlayer
              ? PROJECTILES.playerSpeed
              : PROJECTILES.enemySpeed;

    slot.id = this.nextId++;
    slot.alive = true;
    slot.fromPlayer = fromPlayer;
    slot.isRocket = effRocket;
    slot.style = effStyle;
    slot.ownerId = ownerId;
    slot.pos.set(ox, oy, oz);
    slot.prevPos.set(ox, oy, oz);
    slot.vel.set((dx / len) * speed, (dy / len) * speed, (dz / len) * speed);
    slot.age = 0;
    slot.maxAge = effRocket ? 5.0 : effStyle === 'rail' ? 1.5 : effStyle === 'shuriken' ? 3.2 : fromPlayer ? 1.8 : 4.2;
    slot.bounces = 0;
    slot.wallBounceLeft = effStyle === 'revolver' ? 1 : 0;
    slot.pierceLeft = effStyle === 'rail' ? 3 : 0;
    slot.hitEnemyIds.length = 0;
    slot.nearMissed = false;
    slot.smokeDistAcc = 0;
    events.emit('bulletSpawned', { id: slot.id, x: ox, y: oy, z: oz, fromPlayer, isRocket: effRocket, style: effStyle });
    return slot;
  }

  destroyBulletsInArc(
    origin: Vector3,
    forward: Vector3,
    range: number,
    halfArcRad: number,
    events: EventBus,
    onExplosion?: ExplosionCallback
  ): number {
    const cosLimit = Math.cos(halfArcRad);
    let count = 0;
    for (let i = 0; i < this.pool.length; i++) {
      const b = this.pool[i];
      if (!b.alive || b.fromPlayer) continue;
      const dx = b.pos.x - origin.x;
      const dy = b.pos.y - origin.y;
      const dz = b.pos.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > range || dist < 1e-4) continue;
      const dot = (dx * forward.x + dy * forward.y + dz * forward.z) / dist;
      if (dot >= cosLimit) {
        b.alive = false;
        count++;
        events.emit('bulletDeflected', { x: b.pos.x, y: b.pos.y, z: b.pos.z });
        events.emit('bulletRemoved', { id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, reason: 'clash' });
        if (b.isRocket) {
          onExplosion?.(b.pos.x, b.pos.y, b.pos.z, b.fromPlayer, b.ownerId);
        }
      }
    }
    return count;
  }

  step(
    dt: number,
    physics: PhysicsWorld,
    playerPos: Vector3,
    playerEye: Vector3,
    playerAlive: boolean,
    playerGod: boolean,
    enemies: EnemyHitQuery,
    events: EventBus,
    onPlayerHit: () => void,
    onGlassBroken?: (id: string) => void,
    onExplosion?: ExplosionCallback,
    onHazardHit?: (id: string, fromPlayer: boolean) => void,
    aimAssistBounce?: (hx: number, hy: number, hz: number, vel: Vector3) => void
  ): void {
    for (let i = 0; i < this.pool.length; i++) {
      const b = this.pool[i];
      if (!b.alive) continue;

      b.prevPos.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.alive = false;
        events.emit('bulletRemoved', { id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, reason: 'expire' });
        if (b.isRocket) {
          onExplosion?.(b.pos.x, b.pos.y, b.pos.z, b.fromPlayer, b.ownerId);
        }
        continue;
      }

      const ax = b.prevPos.x;
      const ay = b.prevPos.y;
      const az = b.prevPos.z;
      const bx = b.pos.x;
      const by = b.pos.y;
      const bz = b.pos.z;

      // Bullet vs bullet/rocket clash (player bullet destroys enemy bullet or detonates rocket mid-air)
      if (b.fromPlayer) {
        let clashed = false;
        for (let j = 0; j < this.pool.length; j++) {
          const other = this.pool[j];
          if (!other.alive || other.fromPlayer) continue;
          const r = other.isRocket ? PROJECTILES.rocketClashRadius : PROJECTILES.bulletClashRadius;
          const t = segmentSphereHit(ax, ay, az, bx, by, bz, other.pos.x, other.pos.y, other.pos.z, r);
          if (t >= 0) {
            const cx = ax + (bx - ax) * t;
            const cy = ay + (by - ay) * t;
            const cz = az + (bz - az) * t;
            other.alive = false;
            events.emit('bulletDeflected', { x: cx, y: cy, z: cz });
            events.emit('bulletRemoved', {
              id: other.id,
              x: other.pos.x,
              y: other.pos.y,
              z: other.pos.z,
              reason: 'clash',
            });
            if (other.isRocket) {
              onExplosion?.(other.pos.x, other.pos.y, other.pos.z, other.fromPlayer, other.ownerId);
            }
            // Railgun slugs & shurikens slice straight through enemy bullets
            if (b.style !== 'rail' && b.style !== 'shuriken') {
              b.alive = false;
              events.emit('bulletRemoved', { id: b.id, x: cx, y: cy, z: cz, reason: 'clash' });
              clashed = true;
              break;
            }
          }
        }
        if (clashed) continue;
      }

      // World raycast
      const dx = bx - ax;
      const dy = by - ay;
      const dz = bz - az;
      const segLen = Math.hypot(dx, dy, dz);
      let worldT = Infinity;
      if (segLen > 1e-7) {
        const hitWorld = physics.raycast(
          ax,
          ay,
          az,
          dx / segLen,
          dy / segLen,
          dz / segLen,
          segLen,
          RAY_MASK_BULLET,
          this.hit
        );
        if (hitWorld) {
          if (this.hit.box && this.hit.box.kind === 'glass') {
            const broken = physics.breakGlass(this.hit.box.id);
            if (broken) {
              events.emit('glassBroken', {
                id: broken.id,
                seed: ++this.seedCounter,
                ox: this.hit.x,
                oy: this.hit.y,
                oz: this.hit.z,
                ix: b.vel.x * 0.35,
                iy: 1.0,
                iz: b.vel.z * 0.35,
              });
              onGlassBroken?.(broken.id);
            }
            // Projectiles smash through glass panes (rockets retain 90% speed)
            b.vel.multiplyScalar(b.isRocket ? 0.9 : PROJECTILES.glassSpeedKeep);
          } else {
            worldT = this.hit.dist / segLen;
          }
        }
      }

      // Enemy hits (only player projectiles directly hit enemies)
      if (b.fromPlayer) {
        const eHit = enemies.hitSegment(ax, ay, az, bx, by, bz);
        if (eHit && eHit.t < worldT && !b.hitEnemyIds.includes(eHit.enemyId)) {
          const hx = ax + dx * eHit.t;
          const hy = ay + dy * eHit.t;
          const hz = az + dz * eHit.t;
          b.hitEnemyIds.push(eHit.enemyId);
          if (b.isRocket) {
            b.alive = false;
            events.emit('bulletRemoved', { id: b.id, x: hx, y: hy, z: hz, reason: 'hit' });
            onExplosion?.(hx, hy, hz, true, b.ownerId);
            continue;
          }
          const inv = 1 / Math.max(1e-4, Math.hypot(b.vel.x, b.vel.y, b.vel.z));
          const knock = b.style === 'rail' ? 14.5 : b.style === 'revolver' ? 12.0 : 9.5;
          enemies.onBulletHit(eHit.enemyId, b.vel.x * inv * knock, b.vel.y * inv * knock + 1.5, b.vel.z * inv * knock);
          if (b.bounces > 0) {
            events.emit('callout', { text: 'RICOCHET KILL', tone: 'cyan' });
          } else if (b.hitEnemyIds.length >= 2 && b.style === 'rail') {
            events.emit('callout', { text: `RAIL PIERCE ×${b.hitEnemyIds.length}`, tone: 'cyan' });
          }
          if (b.pierceLeft > 0) {
            b.pierceLeft--;
          } else {
            b.alive = false;
            events.emit('bulletRemoved', { id: b.id, x: hx, y: hy, z: hz, reason: 'hit' });
            continue;
          }
        }
      } else if (playerAlive) {
        // Enemy projectile vs player capsule
        const pT = segmentCapsuleHit(
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          playerPos.x,
          playerPos.y + 0.15,
          playerPos.y + PLAYER.height - 0.05,
          playerPos.z,
          PLAYER.radius * (b.isRocket ? 1.05 : 0.85)
        );
        if (pT >= 0 && pT < worldT) {
          const hx = ax + dx * pT;
          const hy = ay + dy * pT;
          const hz = az + dz * pT;
          b.alive = false;
          events.emit('bulletRemoved', { id: b.id, x: hx, y: hy, z: hz, reason: 'hit' });
          if (b.isRocket) {
            onExplosion?.(hx, hy, hz, false, b.ownerId);
          } else if (!playerGod) {
            onPlayerHit();
          }
          continue;
        }

        // Near miss whoosh & aberration pulse
        if (!b.nearMissed) {
          const nm = segmentSphereHit(
            ax,
            ay,
            az,
            bx,
            by,
            bz,
            playerEye.x,
            playerEye.y,
            playerEye.z,
            b.isRocket ? PROJECTILES.nearMissRadius * 1.6 : PROJECTILES.nearMissRadius
          );
          if (nm >= 0) {
            b.nearMissed = true;
            events.emit('nearMiss', { x: b.pos.x, y: b.pos.y, z: b.pos.z });
          }
        }
      }

      if (worldT <= 1.0) {
        if (this.hit.box?.isHazard) {
          b.alive = false;
          events.emit('bulletRemoved', { id: b.id, x: this.hit.x, y: this.hit.y, z: this.hit.z, reason: 'hit' });
          onHazardHit?.(this.hit.box.id, b.fromPlayer);
          continue;
        }
        const isRicochetWall = this.hit.box?.kind === 'ricochet';
        const canBounce = !b.isRocket && ((isRicochetWall && b.bounces < 2) || (b.wallBounceLeft > 0 && b.bounces < 2));
        if (canBounce) {
          const nx = this.hit.nx;
          const ny = this.hit.ny;
          const nz = this.hit.nz;
          const vn = b.vel.x * nx + b.vel.y * ny + b.vel.z * nz;
          b.vel.x -= 2 * vn * nx;
          b.vel.y -= 2 * vn * ny;
          b.vel.z -= 2 * vn * nz;
          if (b.fromPlayer && aimAssistBounce) {
            aimAssistBounce(this.hit.x, this.hit.y, this.hit.z, b.vel);
          }
          const remDt = dt * (1 - worldT);
          b.pos.set(
            this.hit.x + nx * 0.025 + b.vel.x * remDt,
            this.hit.y + ny * 0.025 + b.vel.y * remDt,
            this.hit.z + nz * 0.025 + b.vel.z * remDt
          );
          if (!isRicochetWall && b.wallBounceLeft > 0) b.wallBounceLeft--;
          b.bounces++;
          events.emit('bulletRicochet', { id: b.id, x: this.hit.x, y: this.hit.y, z: this.hit.z, nx, ny, nz });
          continue;
        }

        b.alive = false;
        if (b.isRocket) {
          events.emit('bulletRemoved', { id: b.id, x: this.hit.x, y: this.hit.y, z: this.hit.z, reason: 'hit' });
          onExplosion?.(
            this.hit.x + this.hit.nx * 0.12,
            this.hit.y + this.hit.ny * 0.12,
            this.hit.z + this.hit.nz * 0.12,
            b.fromPlayer,
            b.ownerId
          );
        } else {
          events.emit('impactSpark', {
            x: this.hit.x,
            y: this.hit.y,
            z: this.hit.z,
            nx: this.hit.nx,
            ny: this.hit.ny,
            nz: this.hit.nz,
          });
          events.emit('bulletRemoved', { id: b.id, x: this.hit.x, y: this.hit.y, z: this.hit.z, reason: 'hit' });
        }
      }
    }
  }
}
