import { Vector3 } from 'three';
import { PROJECTILES, WEAPONS } from '../config.ts';
import type { EventBus } from '../engine/EventBus.ts';
import { InterpTransform } from '../engine/Interp.ts';
import { RAY_MASK_SOLID, createRayHit, segmentSphereHit, type PhysicsWorld } from '../engine/Physics.ts';
import { POSE_PARAM_COUNT } from '../engine/ReplayRecorder.ts';
import type { Rng } from '../engine/Rng.ts';
import type { ItemManager, WorldItem } from '../gameplay/Items.ts';
import type { ProjectileManager } from '../gameplay/ProjectileManager.ts';
import type { Role, WeaponType } from '../levels/types.ts';
import type { CoverChoice, CoverEvaluator } from './CoverEvaluator.ts';
import type { NavGrid, NavNode } from './NavGrid.ts';
import { checkPlayerLOS, isPlayerAimingAt } from './Perception.ts';
import type { AgentRoleView, TacticalDirector } from './TacticalDirector.ts';

export type EnemyState =
  | 'IDLE'
  | 'FLANK'
  | 'TAKE_COVER'
  | 'PEEK_FIRE'
  | 'SUPPRESS'
  | 'EVADE_THREAT'
  | 'SCAVENGE_WEAPON'
  | 'MELEE_RUSH'
  | 'STAGGERED'
  | 'DEAD';

// Pose indices: 0 stridePhase, 1 speedBlend, 2 crouch, 3 lean, 4 aimPitch, 5 armedBlend, 6 recoil, 7 stagger, 8 meleePhase, 9 telegraph
export const POSE_STRIDE = 0;
export const POSE_SPEED = 1;
export const POSE_CROUCH = 2;
export const POSE_LEAN = 3;
export const POSE_AIM_PITCH = 4;
export const POSE_ARMED_BLEND = 5;
export const POSE_RECOIL = 6;
export const POSE_STAGGER = 7;
export const POSE_MELEE = 8;
export const POSE_TELEGRAPH = 9;

export interface EnemyContext {
  worldTime: number;
  physics: PhysicsWorld;
  nav: NavGrid;
  coverEval: CoverEvaluator;
  director: TacticalDirector;
  items: ItemManager;
  projectiles: ProjectileManager;
  events: EventBus;
  rng: Rng;
  playerPos: Vector3;
  playerEye: Vector3;
  playerFwd: Vector3;
  playerAlive: boolean;
  playerGod: boolean;
  samplePlayerHistory: (t: number, outPos: Vector3, outVel: Vector3) => void;
  allAgents: EnemyAgent[];
  onPlayerKilled: (reason: string) => void;
}

const _histPos = new Vector3();
const _histVel = new Vector3();
const _zeroVec = new Vector3();
const _fwdXZ = { x: 0, z: -1 };
const ENEMY_RADIUS = 0.36;
const ENEMY_HEIGHT = 1.85;

export class EnemyAgent implements AgentRoleView {
  readonly id: number;
  readonly index: number;
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  readonly transform = new InterpTransform();
  readonly prevPose = new Float32Array(POSE_PARAM_COUNT);
  readonly currPose = new Float32Array(POSE_PARAM_COUNT);

  yaw = 0;
  prevYaw = 0;
  alive = true;
  weapon: WeaponType | null;
  heldItem: WorldItem | null = null;
  role: Role;
  roleLockedUntil = 0;
  flankSide: -1 | 1;
  state: EnemyState = 'IDLE';
  private readonly rpgRayHit = createRayHit();

  // AI blackboard & timers
  hasLOS = false;
  aimedAtTimer = 0;
  staggerTimer = 0;
  evadeCooldown = 0;
  evadeTimer = 0;
  evadeDirX = 0;
  evadeDirZ = 0;
  incomingThreatTimer = 0;
  thinkTimer = 0;
  fireCooldown = 0;
  telegraphTimer = 0;
  telegraphActive = false;
  telegraphAimX = 0;
  telegraphAimY = 0;
  telegraphAimZ = 0;
  telegraphPreFire = false;
  telegraphSuppress = false;
  burstLeft = 0;
  burstTimer = 0;
  peekActive = false;
  peekTimer = 0;
  meleeWindup = 0;
  meleeActive = false;
  meleeCooldown = 0;
  zigzagPhase = 0;
  reactionDelay: number;

  // Navigation & cover
  path: Vector3[] = [];
  pathIndex = 0;
  coverChoice: CoverChoice | null = null;
  claimedWeaponId = -1;
  private pathRepathTimer = 0;
  private stuckCheckTimer = 0;
  private stuckOriginX = 0;
  private stuckOriginZ = 0;
  private stuckCount = 0;
  private readonly blacklist = new Map<number, number>();
  private stridePhase = 0;
  private recoilAmt = 0;
  private seedCounter: number;

  // Debug metrics
  debugScore = 0;
  debugHasToken = false;

  constructor(
    id: number,
    index: number,
    x: number,
    y: number,
    z: number,
    weapon: WeaponType | null,
    roleHint: Role | undefined,
    rng: Rng
  ) {
    this.id = id;
    this.index = index;
    this.weapon = weapon;
    this.role = roleHint ?? (weapon === 'shotgun' || weapon === 'katana' || weapon === null ? 'pressurer' : 'suppressor');
    this.flankSide = index % 2 === 0 ? 1 : -1;
    this.pos.set(x, y, z);
    this.transform.teleportXYZ(x, y, z);
    this.thinkTimer = (index % 5) * 0.04;
    this.reactionDelay = 0.18 + rng.next() * 0.12;
    this.zigzagPhase = rng.next() * Math.PI * 2;
    this.seedCounter = 9000 + id * 131;
    this.currPose.fill(0);
    this.currPose[POSE_ARMED_BLEND] = weapon !== null && weapon !== 'katana' ? 1 : 0;
    this.prevPose.set(this.currPose);
  }

  snapshot(): void {
    this.transform.snapshot();
    this.prevYaw = this.yaw;
    this.prevPose.set(this.currPose);
  }

  eyeY(): number {
    const crouch = this.currPose[POSE_CROUCH];
    return this.pos.y + 1.56 - crouch * 0.56;
  }

  chestY(): number {
    const crouch = this.currPose[POSE_CROUCH];
    return this.pos.y + 1.24 - crouch * 0.35;
  }

  onIncomingThrow(ctx: EnemyContext): void {
    if (!this.alive || this.state === 'STAGGERED') return;
    this.incomingThreatTimer = 0.7;
    if (this.evadeCooldown <= 0) {
      this.enterEvade(ctx, true);
    }
  }

  onIncomingShot(ctx: EnemyContext): void {
    if (!this.alive || this.state === 'STAGGERED' || this.state === 'EVADE_THREAT') return;
    if (this.evadeCooldown <= 0) {
      this.enterEvade(ctx, false);
    }
  }

  disarm(awayX: number, awayZ: number, ctx: EnemyContext): void {
    if (!this.alive) return;
    if (this.heldItem) {
      ctx.items.dropFromEnemy(this.heldItem, this.pos.x, this.pos.y + 1.25, this.pos.z, awayX, awayZ, true);
      this.heldItem = null;
      this.weapon = null;
      ctx.events.emit('disarm', { enemyId: this.id });
    } else if (this.weapon) {
      const it = ctx.items.spawn(this.weapon, this.pos.x, this.pos.y + 1.25, this.pos.z, 'loose');
      ctx.items.dropFromEnemy(it, this.pos.x, this.pos.y + 1.25, this.pos.z, awayX, awayZ, true);
      this.weapon = null;
      ctx.events.emit('disarm', { enemyId: this.id });
    }
    this.cancelTelegraph(ctx);
    this.meleeActive = false;
    this.meleeWindup = 0;
    this.staggerTimer = 1.2;
    this.state = 'STAGGERED';
    this.path = [];
    // Nudge backward slightly
    this.vel.x = awayX * 2.5;
    this.vel.z = awayZ * 2.5;
  }

  kill(ix: number, iy: number, iz: number, ctx: EnemyContext): void {
    if (!this.alive) return;
    this.alive = false;
    this.state = 'DEAD';
    this.cancelTelegraph(ctx);
    ctx.director.onAgentKilled(this.id);

    if (this.heldItem) {
      ctx.items.dropFromEnemy(this.heldItem, this.pos.x, this.pos.y + 1.2, this.pos.z, ix, iz, false);
      this.heldItem = null;
    } else if (this.weapon) {
      const it = ctx.items.spawn(this.weapon, this.pos.x, this.pos.y + 1.2, this.pos.z, 'loose');
      ctx.items.dropFromEnemy(it, this.pos.x, this.pos.y + 1.2, this.pos.z, ix, iz, false);
    }
    this.weapon = null;

    ctx.events.emit('enemyKilled', {
      enemyId: this.id,
      seed: ++this.seedCounter,
      ox: this.pos.x,
      oy: this.pos.y,
      oz: this.pos.z,
      ix,
      iy,
      iz,
    });
  }

  cancelTelegraph(ctx: EnemyContext): void {
    this.burstLeft = 0;
    if (this.telegraphActive) {
      this.telegraphActive = false;
      this.telegraphTimer = 0;
      ctx.director.releaseFireToken(this.id, ctx.worldTime, 0.25);
    }
  }

  private enterEvade(ctx: EnemyContext, fromThrow: boolean): void {
    this.cancelTelegraph(ctx);
    this.evadeCooldown = 2.5;
    const toPlayerX = ctx.playerPos.x - this.pos.x;
    const toPlayerZ = ctx.playerPos.z - this.pos.z;
    const len = Math.hypot(toPlayerX, toPlayerZ) || 1;
    const nx = toPlayerX / len;
    const nz = toPlayerZ / len;
    // Perpendicular sidestep direction: pick walkable side
    const lx = -nz;
    const lz = nx;
    const leftClear = ctx.physics.hasClearance(this.pos.x + lx * 1.6, this.pos.y, this.pos.z + lz * 1.6, 0.35, 1.7, true);
    const rightClear = ctx.physics.hasClearance(this.pos.x - lx * 1.6, this.pos.y, this.pos.z - lz * 1.6, 0.35, 1.7, true);
    let side = ctx.rng.next() < 0.5 ? 1 : -1;
    if (leftClear && !rightClear) side = 1;
    else if (rightClear && !leftClear) side = -1;

    this.evadeDirX = lx * side;
    this.evadeDirZ = lz * side;
    this.evadeTimer = 0.42;
    this.state = 'EVADE_THREAT';

    // 40% pre-fire response if armed (not RPG/katana), ready, and not from throw
    if (
      !fromThrow &&
      this.weapon &&
      this.weapon !== 'katana' &&
      this.weapon !== 'rpg' &&
      this.fireCooldown <= 0 &&
      ctx.rng.next() < 0.4
    ) {
      if (ctx.director.requestFireToken(this.id, ctx.worldTime, 0.5)) {
        this.startTelegraph(ctx, 0.22, false, true);
      }
    }
  }

  private checkRpgSafety(ctx: EnemyContext, tx: number, ty: number, tz: number): boolean {
    const mx = this.pos.x;
    const my = this.eyeY() - 0.12;
    const mz = this.pos.z;
    const dx = tx - mx;
    const dy = ty - my;
    const dz = tz - mz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 5.5) return false;

    // Raycast to actual impact point so cover desks between RPG and player don't cause early blast on teammates
    const inv = 1 / dist;
    const hitObs = ctx.physics.raycast(mx, my, mz, dx * inv, dy * inv, dz * inv, dist, RAY_MASK_SOLID, this.rpgRayHit);
    if (hitObs && this.rpgRayHit.dist < 3.5) {
      return false;
    }
    const ix = hitObs ? this.rpgRayHit.x : tx;
    const iy = hitObs ? this.rpgRayHit.y : ty;
    const iz = hitObs ? this.rpgRayHit.z : tz;
    const impactDist = hitObs ? this.rpgRayHit.dist : dist;

    // Never fire an RPG if a living teammate (now or predicted over flight time) is within blast radius of impact
    const flightT = Math.min(2.2, impactDist / PROJECTILES.enemyRocketSpeed);
    for (let i = 0; i < ctx.allAgents.length; i++) {
      const other = ctx.allAgents[i];
      if (!other.alive || other.id === this.id) continue;
      const dNow = Math.hypot(other.pos.x - ix, other.pos.y + 1.0 - iy, other.pos.z - iz);
      const px = other.pos.x + other.vel.x * flightT;
      const pz = other.pos.z + other.vel.z * flightT;
      const dPred = Math.hypot(px - ix, other.pos.y + 1.0 - iy, pz - iz);
      if (dNow < WEAPONS.rpg.blastRadius + 1.0 || dPred < WEAPONS.rpg.blastRadius + 1.35) return false;
      if (segmentSphereHit(mx, my, mz, ix, iy, iz, other.pos.x, other.pos.y + 1.0, other.pos.z, 1.3) >= 0) return false;
    }
    return true;
  }

  private checkHazardSafety(ctx: EnemyContext, tx: number, ty: number, tz: number): boolean {
    if (ctx.physics.hazardById.size === 0) return true;
    const mx = this.pos.x;
    const my = this.eyeY() - 0.12;
    const mz = this.pos.z;
    for (const h of ctx.physics.hazardById.values()) {
      if (!h.alive) continue;
      const hx = (h.minX + h.maxX) * 0.5;
      const hy = h.minY + 0.6;
      const hz = (h.minZ + h.maxZ) * 0.5;
      const blastR = h.blastRadius ?? 5.2;
      const rayHits = segmentSphereHit(mx, my, mz, tx, ty, tz, hx, hy, hz, 0.72) >= 0;
      const rpgNear =
        this.weapon === 'rpg' && Math.hypot(tx - hx, ty - hy, tz - hz) < blastR + 1.5;
      if (rayHits || rpgNear) {
        for (let i = 0; i < ctx.allAgents.length; i++) {
          const other = ctx.allAgents[i];
          if (!other.alive) continue;
          if (Math.hypot(other.pos.x - hx, other.pos.y + 1.0 - hy, other.pos.z - hz) < blastR + 0.8) {
            return false;
          }
        }
      }
    }
    return true;
  }

  private startTelegraph(ctx: EnemyContext, duration: number, suppress: boolean, preFire: boolean): boolean {
    const aim = this.computeAimTarget(ctx, suppress);
    if (!aim) return false;
    if (!this.checkFriendlyClearance(ctx, aim.x, aim.y, aim.z)) return false;
    if (!this.checkHazardSafety(ctx, aim.x, aim.y, aim.z)) return false;
    if (this.weapon === 'rpg' && !this.checkRpgSafety(ctx, aim.x, aim.y, aim.z)) return false;

    this.telegraphActive = true;
    this.telegraphTimer = duration;
    this.telegraphAimX = aim.x;
    this.telegraphAimY = aim.y;
    this.telegraphAimZ = aim.z;
    this.telegraphSuppress = suppress;
    this.telegraphPreFire = preFire;

    const mx = this.pos.x;
    const my = this.eyeY() - 0.12;
    const mz = this.pos.z;
    ctx.events.emit('telegraph', {
      enemyId: this.id,
      mx,
      my,
      mz,
      tx: aim.x,
      ty: aim.y,
      tz: aim.z,
      duration,
      melee: false,
    });
    return true;
  }

  private computeAimTarget(ctx: EnemyContext, suppress: boolean): Vector3 | null {
    if (suppress) {
      // RPG splash corner-flushing: aim slightly laterally & at floor near cover edge
      if (this.weapon === 'rpg') {
        const lx = ctx.director.lastKnownPos.x + (ctx.rng.next() < 0.5 ? -1.2 : 1.2);
        const ly = Math.max(0.2, ctx.director.lastKnownPos.y - 1.1);
        const lz = ctx.director.lastKnownPos.z + (ctx.rng.next() - 0.5) * 1.1;
        return new Vector3(lx, ly, lz);
      }
      const lx = ctx.director.lastKnownPos.x + (ctx.rng.next() - 0.5) * 1.4;
      const ly = ctx.director.lastKnownPos.y + (ctx.rng.next() - 0.5) * 0.4;
      const lz = ctx.director.lastKnownPos.z + (ctx.rng.next() - 0.5) * 1.4;
      return new Vector3(lx, ly, lz);
    }

    // Use delayed player state (0.22s human reaction)
    ctx.samplePlayerHistory(ctx.worldTime - 0.22, _histPos, _histVel);
    const projSpeed = this.weapon === 'rpg' ? PROJECTILES.enemyRocketSpeed : PROJECTILES.enemySpeed;
    const dist = Math.hypot(_histPos.x - this.pos.x, _histPos.y - this.eyeY(), _histPos.z - this.pos.z);
    const leadTime = Math.min(dist / projSpeed, this.weapon === 'rpg' ? 0.75 : 0.6);

    const tx = _histPos.x + _histVel.x * leadTime;
    const ty = (this.weapon === 'rpg' ? Math.max(0.25, _histPos.y - 0.85) : _histPos.y - 0.14) + _histVel.y * leadTime * 0.35;
    const tz = _histPos.z + _histVel.z * leadTime;

    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.4;
    const errDeg = this.weapon === 'rpg' ? 0.8 + dist * 0.03 : 1.0 + dist * 0.05 + (moving ? 1.5 : 0);
    const errRad = (errDeg * Math.PI) / 180;
    const offset = Math.tan(errRad) * dist;

    return new Vector3(
      tx + (ctx.rng.next() * 2 - 1) * offset,
      ty + (ctx.rng.next() * 2 - 1) * offset * 0.5,
      tz + (ctx.rng.next() * 2 - 1) * offset
    );
  }

  checkFriendlyClearance(ctx: EnemyContext, tx: number, ty: number, tz: number): boolean {
    const mx = this.pos.x;
    const my = this.eyeY() - 0.12;
    const mz = this.pos.z;
    for (let i = 0; i < ctx.allAgents.length; i++) {
      const other = ctx.allAgents[i];
      if (!other.alive || other.id === this.id) continue;
      const t = segmentSphereHit(mx, my, mz, tx, ty, tz, other.pos.x, other.pos.y + 1.05, other.pos.z, 0.52);
      if (t >= 0) return false;
    }
    return true;
  }

  private fireShot(ctx: EnemyContext, tx: number, ty: number, tz: number, isBurstFollowUp = false): void {
    if (!this.weapon || this.weapon === 'katana') return;
    if (!this.checkFriendlyClearance(ctx, tx, ty, tz)) {
      this.burstLeft = 0;
      ctx.director.releaseFireToken(this.id, ctx.worldTime, 0.4);
      return;
    }
    if (!this.checkHazardSafety(ctx, tx, ty, tz)) {
      this.burstLeft = 0;
      ctx.director.releaseFireToken(this.id, ctx.worldTime, 0.4);
      return;
    }
    if (this.weapon === 'rpg' && !this.checkRpgSafety(ctx, tx, ty, tz)) {
      ctx.director.releaseFireToken(this.id, ctx.worldTime, 0.5);
      return;
    }

    const mx = this.pos.x;
    const my = this.eyeY() - 0.12;
    const mz = this.pos.z;
    const dx = tx - mx;
    const dy = ty - my;
    const dz = tz - mz;
    const len = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const uz = dz / len;

    // Slight forward muzzle offset so projectile doesn't clip own capsule
    const offset = this.weapon === 'rpg' ? 0.72 : 0.48;
    const sx = mx + ux * offset;
    const sy = my + uy * offset;
    const sz = mz + uz * offset;

    if (this.weapon === 'shotgun') {
      for (let p = 0; p < 5; p++) {
        const sp = 0.08;
        ctx.projectiles.spawn(
          sx,
          sy,
          sz,
          ux + (ctx.rng.next() * 2 - 1) * sp,
          uy + (ctx.rng.next() * 2 - 1) * sp * 0.5,
          uz + (ctx.rng.next() * 2 - 1) * sp,
          false,
          this.id,
          ctx.events
        );
      }
      this.fireCooldown = 1.65;
    } else if (this.weapon === 'smg') {
      ctx.projectiles.spawn(sx, sy, sz, ux, uy, uz, false, this.id, ctx.events);
      if (!isBurstFollowUp) {
        this.burstLeft = 2;
        this.burstTimer = 0.11;
      }
      this.fireCooldown = 1.25;
    } else if (this.weapon === 'ak47' || this.weapon === 'dual') {
      ctx.projectiles.spawn(sx, sy, sz, ux, uy, uz, false, this.id, ctx.events);
      if (!isBurstFollowUp) {
        this.burstLeft = this.weapon === 'dual' ? 4 : 3;
        this.burstTimer = this.weapon === 'dual' ? 0.085 : 0.1;
      }
      this.fireCooldown = 1.35;
    } else if (this.weapon === 'railgun') {
      ctx.projectiles.spawn(sx, sy, sz, ux, uy, uz, false, this.id, ctx.events, false, 'rail');
      this.fireCooldown = 2.4;
    } else if (this.weapon === 'revolver') {
      ctx.projectiles.spawn(sx, sy, sz, ux, uy, uz, false, this.id, ctx.events, false, 'revolver');
      this.fireCooldown = 1.45;
    } else if (this.weapon === 'shuriken') {
      ctx.projectiles.spawn(sx, sy, sz, ux, uy, uz, false, this.id, ctx.events, false, 'shuriken');
      this.fireCooldown = 1.05;
    } else if (this.weapon === 'rpg') {
      ctx.projectiles.spawn(sx, sy, sz, ux, uy, uz, false, this.id, ctx.events, true);
      this.fireCooldown = 2.8;
    } else {
      ctx.projectiles.spawn(sx, sy, sz, ux, uy, uz, false, this.id, ctx.events);
      this.fireCooldown = 1.0 + ctx.rng.next() * 0.4;
    }

    this.recoilAmt = this.weapon === 'rpg' ? 1.4 : 1.0;
    ctx.events.emit('muzzleFlash', {
      x: sx,
      y: sy,
      z: sz,
      dx: ux,
      dy: uy,
      dz: uz,
      weapon: this.weapon,
      fromPlayer: false,
      enemyId: this.id,
    });
  }

  private isAtCover(): boolean {
    if (!this.coverChoice) return false;
    const d = Math.hypot(this.pos.x - this.coverChoice.node.x, this.pos.z - this.coverChoice.node.z);
    return d < 0.72 && Math.abs(this.pos.y - this.coverChoice.node.y) < 0.55;
  }

  step(dt: number, ctx: EnemyContext): void {
    if (!this.alive) return;
    this.snapshot();

    // Decay timers
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.evadeCooldown > 0) this.evadeCooldown = Math.max(0, this.evadeCooldown - dt);
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    if (this.incomingThreatTimer > 0) this.incomingThreatTimer = Math.max(0, this.incomingThreatTimer - dt);
    if (this.recoilAmt > 0) this.recoilAmt = Math.max(0, this.recoilAmt - dt * 6.5);
    this.debugHasToken = ctx.director.hasFireToken(this.id, ctx.worldTime);

    // Perception update
    const recentlyAlerted = ctx.director.squadAlerted || ctx.worldTime > 1.0;
    this.hasLOS = checkPlayerLOS(this.pos.x, this.eyeY(), this.pos.z, this.yaw, ctx.playerEye, ctx.physics, recentlyAlerted);
    if (this.hasLOS) {
      ctx.director.reportSighting(ctx.playerEye, _zeroVec, ctx.worldTime);
    } else if (ctx.worldTime > 1.0 && !ctx.director.squadAlerted) {
      ctx.director.reportSighting(ctx.playerEye, _zeroVec, ctx.worldTime);
    }

    // Track if player is aiming directly at this exposed enemy
    if (this.hasLOS && isPlayerAimingAt(ctx.playerEye, ctx.playerFwd, this.pos.x, this.chestY(), this.pos.z)) {
      this.aimedAtTimer += dt;
    } else {
      this.aimedAtTimer = Math.max(0, this.aimedAtTimer - dt * 2.5);
    }

    // Handle active stagger
    if (this.state === 'STAGGERED') {
      this.staggerTimer -= dt;
      this.vel.x *= Math.exp(-dt * 5);
      this.vel.z *= Math.exp(-dt * 5);
      this.integratePos(dt, ctx.physics);
      const staggerIntensity = Math.min(1, this.staggerTimer / 0.35);
      this.updatePose(dt, 0, 0, staggerIntensity, 0, 0);
      if (this.staggerTimer <= 0) {
        this.state = 'TAKE_COVER';
        this.thinkTimer = 0;
      }
      return;
    }

    // Handle SMG follow-up burst rounds
    if (this.burstLeft > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstLeft--;
        this.burstTimer = 0.11;
        this.fireShot(ctx, this.telegraphAimX, this.telegraphAimY, this.telegraphAimZ, true);
        if (this.burstLeft === 0) {
          ctx.director.releaseFireToken(this.id, ctx.worldTime, 0.4);
        }
      }
    }

    // Handle active shot telegraph
    if (this.telegraphActive) {
      this.telegraphTimer -= dt;
      // Continuously track slight aim update during non-suppress telegraph while staying fair
      if (!this.telegraphSuppress && this.hasLOS && this.telegraphTimer > 0.1) {
        this.facePoint(ctx.playerPos.x, ctx.playerPos.z, dt, 10);
      }
      if (this.telegraphTimer <= 0) {
        this.telegraphActive = false;
        this.fireShot(ctx, this.telegraphAimX, this.telegraphAimY, this.telegraphAimZ);
        if (this.burstLeft === 0) {
          ctx.director.releaseFireToken(this.id, ctx.worldTime, 0.35);
        }
        this.peekActive = false;
        this.peekTimer = 0.8 + ctx.rng.next() * 0.8;
      }
    }

    // Utility AI think tick (every 0.2s world time)
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.2;
      this.think(ctx);
    }

    // Execute current state behavior
    this.executeState(dt, ctx);

    // Integrate motion with ground snapping & wall sliding
    this.integratePos(dt, ctx.physics);

    // Passive loose weapon pickup if unarmed and walking right over one
    if (!this.weapon) {
      this.tryPickupNearbyWeapon(ctx);
    }

    // Update procedural animation pose with local-space lean & vertical aim pitch
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const crouchTarget =
      (this.state === 'TAKE_COVER' || (this.state === 'PEEK_FIRE' && !this.peekActive) || (this.state === 'SUPPRESS' && !this.peekActive)) &&
      this.isAtCover() &&
      this.coverChoice?.node.coverType === 'half'
        ? 0.9
        : 0;

    // Enemy local right vector for yaw=0 facing -Z is (cos(yaw), 0, -sin(yaw))
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    let leanTarget = 0;
    if (this.state === 'EVADE_THREAT') {
      leanTarget = Math.max(-1, Math.min(1, (this.evadeDirX * rightX + this.evadeDirZ * rightZ) * 0.95));
    } else if (this.peekActive && this.coverChoice?.node.coverType === 'corner') {
      const n = this.coverChoice.node;
      leanTarget = Math.max(-1, Math.min(1, (n.peekSideX * rightX + n.peekSideZ * rightZ) * 0.8));
    }

    const dxP = ctx.playerEye.x - this.pos.x;
    const dzP = ctx.playerEye.z - this.pos.z;
    const horizDistP = Math.max(0.5, Math.hypot(dxP, dzP));
    const aimPitchTarget =
      this.weapon && this.weapon !== 'katana'
        ? Math.max(-0.65, Math.min(0.65, Math.atan2(ctx.playerEye.y - this.eyeY(), horizDistP)))
        : 0;

    this.updatePose(dt, speed, crouchTarget, 0, leanTarget, aimPitchTarget);
  }

  private think(ctx: EnemyContext): void {
    if (this.state === 'STAGGERED' || this.state === 'EVADE_THREAT') return;

    const distToPlayer = Math.hypot(ctx.playerPos.x - this.pos.x, ctx.playerPos.z - this.pos.z);

    // Emergency evasion on incoming throw or sustained aim
    if (
      this.evadeCooldown <= 0 &&
      (this.incomingThreatTimer > 0 || (this.aimedAtTimer >= this.reactionDelay && this.hasLOS && distToPlayer < 18))
    ) {
      this.enterEvade(ctx, this.incomingThreatTimer > 0);
      return;
    }

    // Compromised-cover detection: relocate if player flanked our cover or pushed too close
    const armedRanged = this.weapon !== null && this.weapon !== 'katana';
    if (armedRanged && this.coverChoice && this.isAtCover() && !this.telegraphActive) {
      const n = this.coverChoice.node;
      const crouchY = n.y + (n.coverType === 'half' ? 0.92 : 1.52);
      const exposed = ctx.physics.hasLOS(ctx.playerEye.x, ctx.playerEye.y, ctx.playerEye.z, n.x, crouchY, n.z, false);
      const tooClose = (this.weapon === 'rpg' && distToPlayer < 5.5) || (this.role !== 'pressurer' && distToPlayer < 3.0);
      if (exposed || tooClose) {
        this.blacklist.set(n.id, ctx.worldTime + 3.0);
        ctx.director.releaseCover(this.id);
        this.coverChoice = null;
        this.path = [];
        this.pathRepathTimer = 0;
        if (this.evadeCooldown <= 0 && exposed) {
          this.enterEvade(ctx, false);
          return;
        }
        this.state = 'TAKE_COVER';
        return;
      }
    }

    let bestState: EnemyState = this.state === 'IDLE' ? 'TAKE_COVER' : this.state;
    let bestScore = -1;

    const consider = (s: EnemyState, score: number) => {
      // Hysteresis prevents rapid thrashing
      const adj = s === this.state ? score + 0.1 : score;
      if (adj > bestScore) {
        bestScore = adj;
        bestState = s;
      }
    };

    if (!armedRanged) {
      // Evaluate weapon scavenging vs melee rush
      if (this.weapon === null) {
        const scavenge = this.findBestLooseWeapon(ctx);
        if (scavenge) {
          const score = Math.max(0.1, 0.85 - scavenge.dist / 30);
          if (scavenge.dist < distToPlayer * 0.85 || distToPlayer > 5.5) {
            consider('SCAVENGE_WEAPON', score);
            if (bestState === 'SCAVENGE_WEAPON') {
              ctx.director.claimWeapon(this.id, scavenge.item.id);
              this.claimedWeaponId = scavenge.item.id;
            }
          }
        }
      }
      consider('MELEE_RUSH', 0.72);
    } else {
      const atCover = this.isAtCover();
      const timeSinceSeen = ctx.worldTime - ctx.director.lastSeenTime;
      const inRoleRange = this.role === 'pressurer' ? distToPlayer < 10 : true;

      if (this.role === 'flanker') {
        const pfx = ctx.playerFwd.x;
        const pfz = ctx.playerFwd.z;
        const pfl = Math.hypot(pfx, pfz) || 1;
        const dx = this.pos.x - ctx.playerPos.x;
        const dz = this.pos.z - ctx.playerPos.z;
        const dl = Math.hypot(dx, dz) || 1;
        const flankDeg = Math.acos(Math.max(-1, Math.min(1, (dx * pfx + dz * pfz) / (dl * pfl)))) * (180 / Math.PI);
        if (flankDeg < 70 || !atCover) {
          consider('FLANK', 0.82);
        }
      }

      if (atCover && (this.coverChoice?.hasPeekLOS || this.hasLOS) && inRoleRange) {
        consider('PEEK_FIRE', 0.84);
      }

      if (this.role === 'suppressor' && !this.hasLOS && timeSinceSeen < 5.0 && atCover) {
        consider('SUPPRESS', 0.78);
      }

      // Take cover if exposed or lacking valid cover
      if (!atCover || !this.coverChoice || (this.role === 'pressurer' && distToPlayer > 8.5)) {
        consider('TAKE_COVER', this.hasLOS ? 0.76 : 0.68);
      }

      // If no cover could be found at all, still engage via PEEK_FIRE
      if (!this.coverChoice && this.hasLOS) {
        consider('PEEK_FIRE', 0.7);
      }
    }

    if (bestState !== this.state) {
      if (this.state === 'SCAVENGE_WEAPON' && bestState !== 'SCAVENGE_WEAPON') {
        ctx.director.releaseWeapon(this.id);
        this.claimedWeaponId = -1;
      }
      if (bestState === 'TAKE_COVER' || bestState === 'FLANK') {
        this.pathRepathTimer = 0;
      }
      this.state = bestState;
    }
    this.debugScore = bestScore;
  }

  private findBestLooseWeapon(ctx: EnemyContext): { item: WorldItem; dist: number } | null {
    let best: WorldItem | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < ctx.items.items.length; i++) {
      const it = ctx.items.items[i];
      if (it.state !== 'loose') continue;
      if (it.type === 'bottle' || it.type === 'monitor') continue;
      const claimer = ctx.director.weaponClaims.get(it.id);
      if (claimer !== undefined && claimer !== this.id) continue;
      // Weapon-tier priority bonus makes disarmed enemies strongly prefer power weapons
      const tierBonus =
        it.type === 'railgun'
          ? 5.5
          : it.type === 'rpg'
            ? 5.0
            : it.type === 'ak47'
              ? 4.0
              : it.type === 'dual'
                ? 3.8
                : it.type === 'revolver'
                  ? 3.4
                  : it.type === 'shotgun'
                    ? 3.0
                    : it.type === 'smg'
                      ? 2.5
                      : it.type === 'shuriken'
                        ? 2.0
                        : 0;
      const rawDist = Math.hypot(it.pos.x - this.pos.x, it.pos.z - this.pos.z) + Math.abs(it.pos.y - this.pos.y) * 2.5;
      const d = Math.max(0.1, rawDist - tierBonus);
      if (d < bestDist) {
        bestDist = d;
        best = it;
      }
    }
    return best ? { item: best, dist: bestDist } : null;
  }

  private tryPickupNearbyWeapon(ctx: EnemyContext): void {
    for (let i = 0; i < ctx.items.items.length; i++) {
      const it = ctx.items.items[i];
      if (it.state !== 'loose') continue;
      if (it.type === 'bottle' || it.type === 'monitor') continue;
      const d = Math.hypot(it.pos.x - this.pos.x, it.pos.z - this.pos.z);
      if (d < 1.18 && Math.abs(it.pos.y - this.pos.y) < 1.35) {
        it.state = 'held_enemy';
        it.ownerId = this.id;
        it.airborne = false;
        it.vel.set(0, 0, 0);
        this.heldItem = it;
        this.weapon = it.type;
        this.claimedWeaponId = -1;
        ctx.director.releaseWeapon(this.id);
        this.state = 'TAKE_COVER';
        this.path = [];
        this.pathRepathTimer = 0;
        return;
      }
    }
  }

  private executeState(dt: number, ctx: EnemyContext): void {
    if (this.pathRepathTimer > 0) this.pathRepathTimer -= dt;

    if (this.state === 'EVADE_THREAT') {
      this.evadeTimer -= dt;
      this.vel.x = this.evadeDirX * 5.2;
      this.vel.z = this.evadeDirZ * 5.2;
      this.facePoint(ctx.playerPos.x, ctx.playerPos.z, dt, 10);
      if (this.evadeTimer <= 0) {
        this.state = this.weapon && this.weapon !== 'katana' ? 'TAKE_COVER' : 'MELEE_RUSH';
        this.pathRepathTimer = 0;
      }
      return;
    }

    if (this.state === 'SCAVENGE_WEAPON') {
      const targetItem = ctx.items.items.find((it) => it.id === this.claimedWeaponId && it.state === 'loose');
      if (!targetItem) {
        ctx.director.releaseWeapon(this.id);
        this.claimedWeaponId = -1;
        this.state = 'MELEE_RUSH';
        return;
      }
      if (this.pathRepathTimer <= 0) {
        this.pathRepathTimer = 0.45;
        this.pathTo(targetItem.pos.x, targetItem.pos.y, targetItem.pos.z, ctx, false);
      }
      this.followPath(dt, 4.6, ctx, false);
      return;
    }

    if (this.state === 'MELEE_RUSH') {
      const dist = Math.hypot(ctx.playerPos.x - this.pos.x, ctx.playerPos.z - this.pos.z);
      if (this.meleeActive) {
        this.meleeWindup -= dt;
        this.vel.x *= Math.exp(-dt * 10);
        this.vel.z *= Math.exp(-dt * 10);
        this.facePoint(ctx.playerPos.x, ctx.playerPos.z, dt, 12);
        if (this.meleeWindup <= 0) {
          this.meleeActive = false;
          this.meleeCooldown = 0.9;
          if (dist < 1.8 && ctx.playerAlive && !ctx.playerGod) {
            ctx.onPlayerKilled('melee');
          }
        }
        return;
      }

      if (dist < 1.55 && Math.abs(ctx.playerPos.y - this.pos.y) < 1.4 && this.meleeCooldown <= 0) {
        this.meleeActive = true;
        this.meleeWindup = 0.4;
        ctx.events.emit('telegraph', {
          enemyId: this.id,
          mx: this.pos.x,
          my: this.eyeY() + 0.15,
          mz: this.pos.z,
          tx: ctx.playerEye.x,
          ty: ctx.playerEye.y,
          tz: ctx.playerEye.z,
          duration: 0.4,
          melee: true,
        });
        return;
      }

      if (this.pathRepathTimer <= 0) {
        this.pathRepathTimer = 0.35;
        this.pathTo(ctx.playerPos.x, ctx.playerPos.y, ctx.playerPos.z, ctx, false);
      }
      this.zigzagPhase += dt * 5.0;
      this.followPath(dt, 4.8, ctx, false, Math.sin(this.zigzagPhase) * 0.55);
      return;
    }

    if (this.state === 'TAKE_COVER' || this.state === 'FLANK') {
      if (this.pathRepathTimer <= 0 || this.path.length === 0) {
        this.pathRepathTimer = this.state === 'FLANK' ? 1.4 : 1.1;
        this.pickAndPathToCover(ctx, this.state === 'FLANK');
      }
      this.followPath(dt, this.state === 'FLANK' ? 4.35 : 4.0, ctx, true);

      if (this.isAtCover()) {
        this.vel.x *= Math.exp(-dt * 12);
        this.vel.z *= Math.exp(-dt * 12);
        this.state = 'PEEK_FIRE';
        this.peekTimer = 0.35 + ctx.rng.next() * 0.35;
      }
      return;
    }

    if (this.state === 'PEEK_FIRE' || this.state === 'SUPPRESS') {
      const isSuppress = this.state === 'SUPPRESS';
      const targetX = isSuppress ? ctx.director.lastKnownPos.x : ctx.playerPos.x;
      const targetZ = isSuppress ? ctx.director.lastKnownPos.z : ctx.playerPos.z;
      this.facePoint(targetX, targetZ, dt, 8);

      if (this.telegraphActive) {
        this.vel.x *= Math.exp(-dt * 10);
        this.vel.z *= Math.exp(-dt * 10);
        return;
      }

      this.peekTimer -= dt;
      if (this.peekTimer <= 0 && this.fireCooldown <= 0) {
        const distToPlayer = Math.hypot(ctx.playerPos.x - this.pos.x, ctx.playerPos.z - this.pos.z);
        if (this.weapon === 'rpg' && distToPlayer < 5.5) {
          this.state = 'TAKE_COVER';
          this.pathRepathTimer = 0;
          return;
        }
        const canSee = isSuppress || this.hasLOS || this.coverChoice?.hasPeekLOS;
        const holdDur = this.weapon === 'rpg' ? 0.95 : 0.75;
        const teleDur = this.weapon === 'rpg' ? 0.55 : 0.35;
        if (canSee && ctx.director.requestFireToken(this.id, ctx.worldTime, holdDur)) {
          this.peekActive = true;
          const ok = this.startTelegraph(ctx, teleDur, isSuppress, false);
          if (!ok) {
            ctx.director.releaseFireToken(this.id, ctx.worldTime, 0.3);
            this.peekActive = false;
            this.peekTimer = 0.6;
          }
        } else {
          this.peekTimer = 0.45;
        }
      }

      // Move smoothly toward peek spot when peeking, or back to cover node
      if (this.coverChoice) {
        const goalX = this.peekActive ? this.coverChoice.peekX : this.coverChoice.node.x;
        const goalZ = this.peekActive ? this.coverChoice.peekZ : this.coverChoice.node.z;
        const dx = goalX - this.pos.x;
        const dz = goalZ - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.12) {
          const sp = Math.min(3.5, d * 5.0);
          this.vel.x = (dx / d) * sp;
          this.vel.z = (dz / d) * sp;
        } else {
          this.vel.x *= Math.exp(-dt * 12);
          this.vel.z *= Math.exp(-dt * 12);
        }
      } else {
        this.vel.x *= Math.exp(-dt * 10);
        this.vel.z *= Math.exp(-dt * 10);
      }
      return;
    }

    // IDLE
    this.vel.x *= Math.exp(-dt * 10);
    this.vel.z *= Math.exp(-dt * 10);
  }

  private pickAndPathToCover(ctx: EnemyContext, avoidViewCone: boolean): void {
    const startNode = ctx.nav.nearestNode(this.pos.x, this.pos.y, this.pos.z);
    if (!startNode) return;
    const costField = ctx.nav.dijkstra(startNode.id, 38);
    const pfl = Math.hypot(ctx.playerFwd.x, ctx.playerFwd.z) || 1;
    _fwdXZ.x = ctx.playerFwd.x / pfl;
    _fwdXZ.z = ctx.playerFwd.z / pfl;

    const otherPositions = ctx.allAgents
      .filter((a) => a.alive && a.id !== this.id)
      .map((a) => ({ id: a.id, x: a.pos.x, y: a.pos.y, z: a.pos.z }));

    const choice = ctx.coverEval.findBestCover(ctx.nav, ctx.physics, {
      agentId: this.id,
      threatEye: ctx.playerEye,
      playerFwdXZ: _fwdXZ,
      role: this.role,
      flankSide: this.flankSide,
      weapon: this.weapon,
      costField,
      claims: ctx.director.coverClaims,
      otherPositions,
      blacklist: this.blacklist,
      worldTime: ctx.worldTime,
    });

    if (choice) {
      this.coverChoice = choice;
      ctx.director.claimCover(this.id, choice.node.id);
      this.pathToNode(startNode, choice.node, ctx, avoidViewCone);
    } else {
      // Fallback: move toward a flank/approach point relative to player
      const fallback = ctx.nav.nearestNode(
        ctx.playerPos.x + (this.pos.x >= ctx.playerPos.x ? 7 : -7),
        ctx.playerPos.y,
        ctx.playerPos.z + (this.pos.z >= ctx.playerPos.z ? 6 : -6)
      );
      if (fallback) this.pathToNode(startNode, fallback, ctx, avoidViewCone);
    }
  }

  private pathTo(tx: number, ty: number, tz: number, ctx: EnemyContext, avoidViewCone: boolean): void {
    const s = ctx.nav.nearestNode(this.pos.x, this.pos.y, this.pos.z);
    const g = ctx.nav.nearestNode(tx, ty, tz);
    if (!s || !g) return;
    this.pathToNode(s, g, ctx, avoidViewCone);
  }

  private pathToNode(s: NavNode, g: NavNode, ctx: EnemyContext, avoidViewCone: boolean): void {
    const pfl = Math.hypot(ctx.playerFwd.x, ctx.playerFwd.z) || 1;
    const pfx = ctx.playerFwd.x / pfl;
    const pfz = ctx.playerFwd.z / pfl;
    const extraFn = avoidViewCone
      ? (n: NavNode) => {
          const dx = n.x - ctx.playerPos.x;
          const dz = n.z - ctx.playerPos.z;
          const d = Math.hypot(dx, dz);
          if (d < 25 && d > 0.5) {
            const dot = (dx * pfx + dz * pfz) / d;
            if (dot > Math.cos((35 * Math.PI) / 180)) {
              return 2.0; // x3 traversal cost inside player forward cone
            }
          }
          return 0;
        }
      : undefined;
    this.path = ctx.nav.findPath(s.id, g.id, extraFn);
    this.pathIndex = this.path.length > 1 ? 1 : 0;
    this.stuckOriginX = this.pos.x;
    this.stuckOriginZ = this.pos.z;
    this.stuckCheckTimer = 0;
  }

  private followPath(dt: number, speed: number, ctx: EnemyContext, facePlayer: boolean, zigzag = 0): void {
    if (this.path.length === 0 || this.pathIndex >= this.path.length) {
      this.vel.x *= Math.exp(-dt * 10);
      this.vel.z *= Math.exp(-dt * 10);
      if (facePlayer) this.facePoint(ctx.playerPos.x, ctx.playerPos.z, dt, 7);
      return;
    }

    const wp = this.path[this.pathIndex];
    const dx = wp.x - this.pos.x;
    const dz = wp.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.45 && this.pathIndex < this.path.length - 1) {
      this.pathIndex++;
    }

    const nx = dist > 1e-4 ? dx / dist : 0;
    const nz = dist > 1e-4 ? dz / dist : 0;
    let vx = nx * speed;
    let vz = nz * speed;

    // Optional zig-zag lateral dodge for melee rushers
    if (zigzag !== 0) {
      vx += -nz * zigzag * 1.4;
      vz += nx * zigzag * 1.4;
    }

    // Separation from sibling agents
    for (let i = 0; i < ctx.allAgents.length; i++) {
      const o = ctx.allAgents[i];
      if (!o.alive || o.id === this.id) continue;
      const sx = this.pos.x - o.pos.x;
      const sz = this.pos.z - o.pos.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.01 && sd < 0.95) {
        const push = ((0.95 - sd) / 0.95) * 3.0;
        vx += (sx / sd) * push;
        vz += (sz / sd) * push;
      }
    }

    const curSpeed = Math.hypot(vx, vz);
    if (curSpeed > speed * 1.15) {
      vx = (vx / curSpeed) * speed * 1.15;
      vz = (vz / curSpeed) * speed * 1.15;
    }

    this.vel.x += (vx - this.vel.x) * Math.min(1, dt * 10);
    this.vel.z += (vz - this.vel.z) * Math.min(1, dt * 10);

    // Run forward from the front side when sprinting; face player when slowing/peeking/telegraphing
    if (this.telegraphActive || (facePlayer && this.hasLOS && curSpeed <= 1.8)) {
      this.facePoint(ctx.playerPos.x, ctx.playerPos.z, dt, 7);
    } else if (curSpeed > 0.25) {
      this.faceDir(vx, vz, dt, 10);
    }

    // Stuck detection
    this.stuckCheckTimer += dt;
    if (this.stuckCheckTimer >= 1.2) {
      const moved = Math.hypot(this.pos.x - this.stuckOriginX, this.pos.z - this.stuckOriginZ);
      this.stuckOriginX = this.pos.x;
      this.stuckOriginZ = this.pos.z;
      this.stuckCheckTimer = 0;
      if (moved < 0.3 && this.pathIndex < this.path.length) {
        this.stuckCount++;
        this.pathRepathTimer = 0;
        if (this.stuckCount >= 3 && this.coverChoice) {
          this.blacklist.set(this.coverChoice.node.id, ctx.worldTime + 5.0);
          ctx.director.releaseCover(this.id);
          this.coverChoice = null;
          this.stuckCount = 0;
          this.path = [];
        }
      } else {
        this.stuckCount = 0;
      }
    }
  }

  private facePoint(tx: number, tz: number, dt: number, turnRate: number): void {
    this.faceDir(tx - this.pos.x, tz - this.pos.z, dt, turnRate);
  }

  private faceDir(dx: number, dz: number, dt: number, turnRate: number): void {
    if (dx * dx + dz * dz < 1e-5) return;
    // yaw=0 faces -Z
    const targetYaw = Math.atan2(-dx, -dz);
    let diff = targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * turnRate);
  }

  private integratePos(dt: number, physics: PhysicsWorld): void {
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    physics.resolveCapsuleXZ(this.pos, ENEMY_RADIUS, this.pos.y, this.pos.y + ENEMY_HEIGHT, 0.5);

    const pad = ENEMY_RADIUS + 0.08;
    this.pos.x = Math.max(physics.minX + 2 + pad, Math.min(physics.maxX - 2 - pad, this.pos.x));
    this.pos.z = Math.max(physics.minZ + 2 + pad, Math.min(physics.maxZ - 2 - pad, this.pos.z));

    const g = physics.groundHeight(this.pos.x, this.pos.z, this.pos.y, 0.6, ENEMY_RADIUS);
    if (this.pos.y > g) {
      this.pos.y = Math.max(g, this.pos.y - 12 * dt);
    } else {
      this.pos.y = g;
    }

    this.transform.currPos.copy(this.pos);
  }

  private updatePose(
    dt: number,
    speed: number,
    crouchTarget: number,
    staggerTarget: number,
    leanTarget = 0,
    aimPitchTarget = 0
  ): void {
    const speedBlend = Math.min(1, speed / 4.2);
    // Reverse stride when backpedaling so brief tactical backsteps never moonwalk
    const fwdDot = this.vel.x * -Math.sin(this.yaw) + this.vel.z * -Math.cos(this.yaw);
    const strideDir = fwdDot < -0.35 ? -1 : 1;
    this.stridePhase += dt * (2.5 + speed * 2.1) * strideDir;
    const kPose = 1 - Math.exp(-dt * 10);
    const kFast = 1 - Math.exp(-dt * 14);
    const kMelee = 1 - Math.exp(-dt * 9);

    const armedTarget = this.weapon !== null && this.weapon !== 'katana' ? 1 : 0;
    const meleeTarget = this.meleeActive ? 1 - this.meleeWindup / 0.4 : 0;
    const telegraphTarget = this.telegraphActive ? 1 : 0;

    this.currPose[POSE_STRIDE] = this.stridePhase;
    this.currPose[POSE_SPEED] += (speedBlend - this.currPose[POSE_SPEED]) * kPose;
    this.currPose[POSE_CROUCH] += (crouchTarget - this.currPose[POSE_CROUCH]) * kPose;
    this.currPose[POSE_LEAN] += (leanTarget - this.currPose[POSE_LEAN]) * kFast;
    this.currPose[POSE_AIM_PITCH] += (aimPitchTarget - this.currPose[POSE_AIM_PITCH]) * kPose;
    this.currPose[POSE_ARMED_BLEND] += (armedTarget - this.currPose[POSE_ARMED_BLEND]) * kPose;
    this.currPose[POSE_RECOIL] = this.recoilAmt;
    this.currPose[POSE_STAGGER] += (staggerTarget - this.currPose[POSE_STAGGER]) * kFast;
    this.currPose[POSE_MELEE] += (meleeTarget - this.currPose[POSE_MELEE]) * kMelee;
    this.currPose[POSE_TELEGRAPH] += (telegraphTarget - this.currPose[POSE_TELEGRAPH]) * kFast;
  }

  hitSegment(ax: number, ay: number, az: number, bx: number, by: number, bz: number): { t: number; part: 'head' | 'chest' | 'pelvis' | 'legs' } | null {
    if (!this.alive) return null;
    const c = this.currPose[POSE_CROUCH] * 0.42;
    const px = this.pos.x;
    const py = this.pos.y;
    const pz = this.pos.z;

    let bestT = Infinity;
    let bestPart: 'head' | 'chest' | 'pelvis' | 'legs' | null = null;

    const test = (cy: number, r: number, part: 'head' | 'chest' | 'pelvis' | 'legs') => {
      const t = segmentSphereHit(ax, ay, az, bx, by, bz, px, py + cy, pz, r);
      if (t >= 0 && t < bestT) {
        bestT = t;
        bestPart = part;
      }
    };

    test(1.62 - c, 0.2, 'head');
    test(1.24 - c, 0.3, 'chest');
    test(0.88 - c * 0.6, 0.26, 'pelvis');
    test(0.42, 0.28, 'legs');

    return bestPart ? { t: bestT, part: bestPart } : null;
  }
}
