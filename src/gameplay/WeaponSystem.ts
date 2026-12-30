import { Vector3 } from 'three';
import { THROW, TIME, WEAPONS } from '../config.ts';
import type { EventBus } from '../engine/EventBus.ts';
import type { Rng } from '../engine/Rng.ts';
import type { ItemType, WeaponType } from '../levels/types.ts';
import { isWeaponType, type ItemManager, type WorldItem } from './Items.ts';
import type { ExplosionCallback, ProjectileManager } from './ProjectileManager.ts';

export interface WeaponActionCallbacks {
  triggerSpike(level: number): void;
  onPlayerFire(weapon: WeaponType): void;
  onPlayerMelee(weapon: WeaponType | 'punch'): void;
  onPlayerThrow(): void;
  onPlayerGrab?(type: ItemType): void;
  onIncomingThrow(ox: number, oy: number, oz: number, vx: number, vy: number, vz: number): void;
  onPlayerShotRay?(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void;
  onExplosion?: ExplosionCallback;
  findMeleeTarget(origin: Vector3, forward: Vector3, range: number, halfArcRad: number): number;
  onPunchEnemy(enemyId: number, dir: Vector3): void;
  onKatanaHitEnemy(enemyId: number, dir: Vector3): void;
}

const _dir = new Vector3();

function isItemUsable(it: WorldItem): boolean {
  if (isWeaponType(it.type) && it.type !== 'katana') {
    return it.ammo > 0;
  }
  return true;
}

export class WeaponSystem {
  heldItem: WorldItem | null = null;
  cooldown = 0; // world seconds
  burstRemaining = 0;
  burstTimer = 0;
  dualSide: -1 | 1 = 1;
  private rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
  }

  reset(items: ItemManager, startingWeapon: WeaponType | null): void {
    this.cooldown = 0;
    this.burstRemaining = 0;
    this.burstTimer = 0;
    this.dualSide = 1;
    if (startingWeapon) {
      const it = items.spawn(startingWeapon, 0, -10, 0, 'held_player');
      it.ownerId = 0;
      this.heldItem = it;
    } else {
      this.heldItem = null;
    }
  }

  get heldType(): ItemType | null {
    return this.heldItem ? this.heldItem.type : null;
  }

  get heldAmmo(): number {
    return this.heldItem ? this.heldItem.ammo : 0;
  }

  get isEmptyGun(): boolean {
    if (!this.heldItem) return false;
    return isWeaponType(this.heldItem.type) && this.heldItem.type !== 'katana' && this.heldItem.ammo <= 0;
  }

  stepWorld(
    dt: number,
    eye: Vector3,
    forward: Vector3,
    projectiles: ProjectileManager,
    events: EventBus
  ): void {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.burstRemaining > 0 && this.heldItem && this.heldItem.type === 'smg') {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        if (this.heldItem.ammo > 0) {
          this.fireGunPellet(eye, forward, 'smg', projectiles, events, false);
          this.heldItem.ammo--;
          this.burstRemaining--;
          this.burstTimer = WEAPONS.smg.burstInterval;
        } else {
          this.burstRemaining = 0;
        }
      }
    }
  }

  private equipItem(it: WorldItem, isCatch: boolean, events: EventBus, cb: WeaponActionCallbacks): void {
    it.state = 'held_player';
    it.ownerId = 0;
    it.airborne = false;
    it.vel.set(0, 0, 0);
    this.heldItem = it;
    cb.triggerSpike(TIME.spikeGrab);
    cb.onPlayerGrab?.(it.type);
    events.emit(isCatch ? 'catch' : 'pickup', { itemId: it.id });
  }

  /**
   * Right Mouse Button (RMB):
   * - Unarmed: Pick up or catch the best loose item in view (never blocked by punch cooldown)
   * - Armed: Throw held weapon/object to stagger & disarm enemies
   */
  grabOrThrow(
    eye: Vector3,
    forward: Vector3,
    items: ItemManager,
    projectiles: ProjectileManager,
    events: EventBus,
    cb: WeaponActionCallbacks
  ): boolean {
    if (this.heldItem) {
      if (this.heldItem.type === 'shuriken' && this.heldItem.ammo > 0) {
        if (this.cooldown > 0) return false;
        const count = Math.min(3, this.heldItem.ammo);
        const angles = count === 3 ? [-7, 0, 7] : count === 2 ? [-4, 4] : [0];
        cb.triggerSpike(0.55);
        cb.onPlayerFire('shuriken');
        for (let i = 0; i < angles.length; i++) {
          this.fireGunPellet(eye, forward, 'shuriken', projectiles, events, false, i === 0, angles[i]);
        }
        this.heldItem.ammo -= count;
        this.cooldown = WEAPONS.shuriken.cooldown * 1.35;
        if (this.heldItem.ammo <= 0) {
          this.heldItem.state = 'broken';
          this.heldItem = null;
        }
        cb.onPlayerShotRay?.(eye.x, eye.y, eye.z, forward.x, forward.y, forward.z);
        return true;
      }
      return this.throwHeld(eye, forward, items, events, cb);
    }

    const caught = this.findLookItem(eye, forward, items, THROW.catchDist, THROW.catchAngleDeg, true, false);
    if (caught) {
      this.equipItem(caught, true, events, cb);
      return true;
    }

    const pickup = this.findLookItem(eye, forward, items, THROW.pickupDist, THROW.pickupAngleDeg, false, false);
    if (pickup) {
      this.equipItem(pickup, false, events, cb);
      return true;
    }

    return false;
  }

  /** Hold-to-fire support for automatic weapons (AK-47, Akimbo Auto-9) */
  primaryHold(
    eye: Vector3,
    forward: Vector3,
    items: ItemManager,
    projectiles: ProjectileManager,
    events: EventBus,
    cb: WeaponActionCallbacks
  ): boolean {
    if (!this.heldItem || (this.heldItem.type !== 'ak47' && this.heldItem.type !== 'dual')) return false;
    if (this.cooldown > 0 || this.heldItem.ammo <= 0) return false;
    return this.primaryAction(eye, forward, items, projectiles, events, cb);
  }

  /**
   * Left Mouse Button (LMB):
   * - Gun / RPG: Fire (or dryFire click if empty)
   * - Katana: Slash (kills enemies + deflects enemy bullets/detonates rockets in arc)
   * - Bottle / Monitor: Throw
   * - Unarmed: Prioritizes Punch if an enemy is within melee range; else tight-aim pickup of a usable item; else Punch
   */
  primaryAction(
    eye: Vector3,
    forward: Vector3,
    items: ItemManager,
    projectiles: ProjectileManager,
    events: EventBus,
    cb: WeaponActionCallbacks
  ): boolean {
    if (!this.heldItem) {
      if (this.cooldown > 0) return false;

      const enemyInRange = cb.findMeleeTarget(eye, forward, THROW.punchCheckRange, (55 * Math.PI) / 180);
      if (enemyInRange < 0) {
        const directUsable = this.findLookItem(
          eye,
          forward,
          items,
          THROW.lmbPickupDist,
          THROW.lmbPickupAngleDeg,
          false,
          true
        );
        if (directUsable) {
          this.equipItem(directUsable, directUsable.airborne, events, cb);
          return true;
        }
      }

      this.cooldown = THROW.punchCooldown;
      cb.triggerSpike(TIME.spikeMelee);
      cb.onPlayerMelee('punch');
      const targetId = cb.findMeleeTarget(eye, forward, THROW.punchRange, (55 * Math.PI) / 180);
      if (targetId >= 0) {
        cb.onPunchEnemy(targetId, forward);
        events.emit('punch', { x: eye.x + forward.x, y: eye.y + forward.y, z: eye.z + forward.z, hit: true });
      } else {
        events.emit('punch', { x: eye.x + forward.x, y: eye.y + forward.y, z: eye.z + forward.z, hit: false });
      }
      return true;
    }

    const type = this.heldItem.type;
    if (type === 'bottle' || type === 'monitor') {
      return this.throwHeld(eye, forward, items, events, cb);
    }

    if (type !== 'katana' && this.heldItem.ammo <= 0) {
      events.emit('dryFire', {});
      this.cooldown = 0.16;
      return false;
    }

    if (this.cooldown > 0) return false;

    if (type === 'katana') {
      this.cooldown = WEAPONS.katana.cooldown;
      cb.triggerSpike(TIME.spikeMelee);
      cb.onPlayerMelee('katana');
      events.emit('katanaSlash', { x: eye.x, y: eye.y, z: eye.z });
      const halfArc = (WEAPONS.katana.arcDeg * 0.5 * Math.PI) / 180;
      projectiles.destroyBulletsInArc(eye, forward, WEAPONS.katana.range + 0.5, halfArc, events, cb.onExplosion);
      const targetId = cb.findMeleeTarget(eye, forward, WEAPONS.katana.range, halfArc);
      if (targetId >= 0) {
        cb.onKatanaHitEnemy(targetId, forward);
      }
      return true;
    }

    if (type === 'rpg') {
      cb.triggerSpike(TIME.spikeThrow);
      cb.onPlayerFire('rpg');
      this.fireGunPellet(eye, forward, 'rpg', projectiles, events, true);
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.rpg.cooldown;
      cb.onPlayerShotRay?.(eye.x, eye.y, eye.z, forward.x, forward.y, forward.z);
      return true;
    }

    if (type === 'railgun') {
      cb.triggerSpike(TIME.spikeThrow);
      cb.onPlayerFire('railgun');
      this.fireGunPellet(eye, forward, 'railgun', projectiles, events, false);
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.railgun.cooldown;
      cb.onPlayerShotRay?.(eye.x, eye.y, eye.z, forward.x, forward.y, forward.z);
      return true;
    }

    if (type === 'shuriken') {
      cb.triggerSpike(0.42);
      cb.onPlayerFire('shuriken');
      this.fireGunPellet(eye, forward, 'shuriken', projectiles, events, false);
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.shuriken.cooldown;
      if (this.heldItem.ammo <= 0) {
        this.heldItem.state = 'broken';
        this.heldItem = null;
      }
      cb.onPlayerShotRay?.(eye.x, eye.y, eye.z, forward.x, forward.y, forward.z);
      return true;
    }

    cb.triggerSpike(TIME.spikeFire);
    cb.onPlayerFire(type);

    if (type === 'pistol') {
      this.fireGunPellet(eye, forward, 'pistol', projectiles, events, false);
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.pistol.cooldown;
    } else if (type === 'revolver') {
      this.fireGunPellet(eye, forward, 'revolver', projectiles, events, false);
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.revolver.cooldown;
    } else if (type === 'shotgun') {
      for (let p = 0; p < WEAPONS.shotgun.pellets; p++) {
        this.fireGunPellet(eye, forward, 'shotgun', projectiles, events, false, p === 0);
      }
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.shotgun.cooldown;
    } else if (type === 'smg') {
      this.fireGunPellet(eye, forward, 'smg', projectiles, events, false);
      this.heldItem.ammo--;
      this.burstRemaining = Math.min(WEAPONS.smg.burstCount - 1, this.heldItem.ammo);
      this.burstTimer = WEAPONS.smg.burstInterval;
      this.cooldown = WEAPONS.smg.cooldown;
    } else if (type === 'dual') {
      this.dualSide = this.dualSide === 1 ? -1 : 1;
      this.fireGunPellet(eye, forward, 'dual', projectiles, events, false, true, 0, this.dualSide);
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.dual.cooldown;
    } else if (type === 'ak47') {
      this.fireGunPellet(eye, forward, 'ak47', projectiles, events, false);
      this.heldItem.ammo--;
      this.cooldown = WEAPONS.ak47.cooldown;
    }

    cb.onPlayerShotRay?.(eye.x, eye.y, eye.z, forward.x, forward.y, forward.z);
    return true;
  }

  throwHeld(
    eye: Vector3,
    forward: Vector3,
    items: ItemManager,
    events: EventBus,
    cb: WeaponActionCallbacks
  ): boolean {
    if (!this.heldItem) return false;
    const it = this.heldItem;
    this.heldItem = null;
    this.burstRemaining = 0;

    const ox = eye.x + forward.x * 0.55;
    const oy = eye.y + forward.y * 0.55 - 0.08;
    const oz = eye.z + forward.z * 0.55;
    const vx = forward.x * THROW.speed;
    const vy = forward.y * THROW.speed + THROW.upBoost;
    const vz = forward.z * THROW.speed;

    items.throwItem(it, ox, oy, oz, vx, vy, vz, 0);
    cb.triggerSpike(TIME.spikeThrow);
    cb.onPlayerThrow();
    cb.onIncomingThrow(ox, oy, oz, vx, vy, vz);
    events.emit('throw', { x: ox, y: oy, z: oz });
    return true;
  }

  private fireGunPellet(
    eye: Vector3,
    forward: Vector3,
    weapon: WeaponType,
    projectiles: ProjectileManager,
    events: EventBus,
    isRocket: boolean,
    emitFX = true,
    yawOffsetDeg = 0,
    sideSign = 1
  ): void {
    const spreadDeg =
      weapon === 'shotgun'
        ? WEAPONS.shotgun.spreadDeg
        : weapon === 'smg'
          ? WEAPONS.smg.spreadDeg
          : weapon === 'dual'
            ? WEAPONS.dual.spreadDeg
            : weapon === 'ak47'
              ? WEAPONS.ak47.spreadDeg
              : weapon === 'revolver'
                ? WEAPONS.revolver.spreadDeg
                : weapon === 'railgun'
                  ? WEAPONS.railgun.spreadDeg
                  : weapon === 'shuriken'
                    ? WEAPONS.shuriken.spreadDeg
                    : weapon === 'rpg'
                      ? 0.25
                      : WEAPONS.pistol.spreadDeg;
    const spreadRad = (spreadDeg * Math.PI) / 180;
    const sx = (this.rng.next() * 2 - 1) * spreadRad + (yawOffsetDeg * Math.PI) / 180;
    const sy = (this.rng.next() * 2 - 1) * spreadRad;

    let rx = -forward.z;
    let rz = forward.x;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen;
    rz /= rLen;
    const ux = -forward.y * rz;
    const uy = forward.z * rx - forward.x * rz;
    const uz = forward.y * rx;

    _dir.set(
      forward.x + rx * sx + ux * sy,
      forward.y + uy * sy,
      forward.z + rz * sx + uz * sy
    ).normalize();

    const sideOff = weapon === 'dual' ? 0.22 * sideSign : 0.14;
    const mx = eye.x + forward.x * (isRocket ? 0.85 : 0.55) + rx * sideOff - ux * 0.08;
    const my = eye.y + forward.y * (isRocket ? 0.85 : 0.55) - uy * 0.08;
    const mz = eye.z + forward.z * (isRocket ? 0.85 : 0.55) + rz * sideOff - uz * 0.08;

    const projStyle =
      isRocket || weapon === 'rpg'
        ? 'rocket'
        : weapon === 'railgun'
          ? 'rail'
          : weapon === 'revolver'
            ? 'revolver'
            : weapon === 'shuriken'
              ? 'shuriken'
              : 'bullet';

    projectiles.spawn(mx, my, mz, _dir.x, _dir.y, _dir.z, true, 0, events, isRocket, projStyle);
    if (emitFX) {
      if (weapon === 'railgun') {
        events.emit('railShock', { x: mx, y: my, z: mz, dx: _dir.x, dy: _dir.y, dz: _dir.z });
      }
      if (weapon !== 'shuriken') {
        events.emit('muzzleFlash', {
          x: mx,
          y: my,
          z: mz,
          dx: _dir.x,
          dy: _dir.y,
          dz: _dir.z,
          weapon,
          fromPlayer: true,
        });
      }
      if (!isRocket && weapon !== 'railgun' && weapon !== 'shuriken') {
        events.emit('shellEjected', {
          x: eye.x + forward.x * 0.35 + rx * (0.24 * sideSign) - ux * 0.12,
          y: eye.y + forward.y * 0.35 - uy * 0.12,
          z: eye.z + forward.z * 0.35 + rz * (0.24 * sideSign) - uz * 0.12,
          vx: rx * sideSign * (2.6 + this.rng.next() * 1.1) + forward.x * 0.6,
          vy: 2.3 + this.rng.next() * 1.2,
          vz: rz * sideSign * (2.6 + this.rng.next() * 1.1) + forward.z * 0.6,
        });
      }
    }
  }

  findLookItem(
    eye: Vector3,
    forward: Vector3,
    items: ItemManager,
    maxDist: number,
    maxAngleDeg: number,
    airborneOnly: boolean,
    usableOnly = false
  ): WorldItem | null {
    const cosLimit = Math.cos((maxAngleDeg * Math.PI) / 180);
    let best: WorldItem | null = null;
    let bestScore = -Infinity;
    for (let i = 0; i < items.items.length; i++) {
      const it = items.items[i];
      if (it.state !== 'loose') continue;
      if (airborneOnly && !it.airborne) continue;
      const usable = isItemUsable(it);
      if (usableOnly && !usable) continue;
      const dx = it.pos.x - eye.x;
      const dy = it.pos.y - eye.y;
      const dz = it.pos.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist || dist < 1e-4) continue;
      const dot = (dx * forward.x + dy * forward.y + dz * forward.z) / dist;
      if (dot < cosLimit) continue;
      const score = dot - dist * 0.08 + (usable ? 0.35 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = it;
      }
    }
    return best;
  }
}
