import { Vector3 } from 'three';
import { CoverEvaluator } from '../ai/CoverEvaluator.ts';
import { EnemyAgent } from '../ai/EnemyAgent.ts';
import { NavGrid } from '../ai/NavGrid.ts';
import { TacticalDirector } from '../ai/TacticalDirector.ts';
import { WEAPONS } from '../config.ts';
import { EventBus } from '../engine/EventBus.ts';
import { PhysicsWorld, segmentSphereHit } from '../engine/Physics.ts';
import { ReplayRecorder, type ReplayFrame } from '../engine/ReplayRecorder.ts';
import { Rng } from '../engine/Rng.ts';
import type { EnemySpawn, ItemType, LevelDef, WeaponType } from '../levels/types.ts';
import { ItemManager, type WorldItem } from './Items.ts';
import { PlayerController } from './PlayerController.ts';
import { ProjectileManager, type EnemyHitQuery } from './ProjectileManager.ts';
import { WeaponSystem, type WeaponActionCallbacks } from './WeaponSystem.ts';

/** Pure headless container of all simulation state (zero DOM / WebGL). */
export class GameWorld {
  readonly events = new EventBus();
  readonly physics = new PhysicsWorld();
  readonly nav = new NavGrid();
  readonly coverEval = new CoverEvaluator();
  readonly director = new TacticalDirector();
  readonly items = new ItemManager();
  readonly projectiles = new ProjectileManager();
  readonly player = new PlayerController();
  readonly rng = new Rng(1337);
  readonly weapons = new WeaponSystem(this.rng);
  readonly recorder = new ReplayRecorder();
  readonly enemies: EnemyAgent[] = [];

  currentLevel!: LevelDef;
  worldTime = 0;
  kills = 0;
  reinforcementsSpawned = false;
  levelCleared = false;
  private nextEnemyId = 1;
  multiplayerMode = false;
  onRemotePlayerHit: ((remoteId: string, ix: number, iy: number, iz: number) => void) | null = null;
  remoteHitQuery: ((ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { remoteId: string; t: number } | null) | null = null;
  private recordEnabled = true;
  private explosionSeed = 30000;
  private cachedCallbacks: WeaponActionCallbacks | null = null;
  private pendingHazards: { id: string; timer: number; fromPlayer: boolean }[] = [];
  friendlyExplosionKills = 0;

  // Optional external callbacks (wired by Game.ts for audio/camera/spikes)
  onTriggerSpike: ((level: number) => void) | null = null;
  onPlayerFire: ((weapon: WeaponType) => void) | null = null;
  onPlayerMelee: ((weapon: WeaponType | 'punch') => void) | null = null;
  onPlayerThrow: (() => void) | null = null;
  onPlayerGrab: ((type: ItemType) => void) | null = null;

  constructor(recordEnabled = true) {
    this.recordEnabled = recordEnabled;
    if (recordEnabled) {
      this.events.on('enemyKilled', (e) => {
        this.recorder.recordEvent({
          time: this.worldTime,
          type: 'shatter',
          seed: e.seed,
          ox: e.ox,
          oy: e.oy,
          oz: e.oz,
          ix: e.ix,
          iy: e.iy,
          iz: e.iz,
          kind: 'enemy',
        });
      });
      this.events.on('glassBroken', (e) => {
        this.recorder.recordEvent({ time: this.worldTime, type: 'glass', id: e.id });
        this.recorder.recordEvent({
          time: this.worldTime,
          type: 'shatter',
          seed: e.seed,
          ox: e.ox,
          oy: e.oy,
          oz: e.oz,
          ix: e.ix,
          iy: e.iy,
          iz: e.iz,
          kind: 'glass',
        });
      });
      this.events.on('hazardDetonated', (e) => {
        this.recorder.recordEvent({ time: this.worldTime, type: 'hazard', id: e.id });
      });
      this.events.on('itemShattered', (e) => {
        this.recorder.recordEvent({
          time: this.worldTime,
          type: 'shatter',
          seed: e.seed,
          ox: e.ox,
          oy: e.oy,
          oz: e.oz,
          ix: e.ix,
          iy: e.iy,
          iz: e.iz,
          kind: e.kind,
        });
      });
      this.events.on('muzzleFlash', (e) => {
        this.recorder.recordEvent({
          time: this.worldTime,
          type: 'muzzle',
          x: e.x,
          y: e.y,
          z: e.z,
          dx: e.dx,
          dy: e.dy,
          dz: e.dz,
          weapon: e.weapon,
        });
      });
      this.events.on('telegraph', (e) => {
        this.recorder.recordEvent({
          time: this.worldTime,
          type: 'telegraph',
          mx: e.mx,
          my: e.my,
          mz: e.mz,
          tx: e.tx,
          ty: e.ty,
          tz: e.tz,
          duration: e.duration,
        });
      });
      this.events.on('explosion', (e) => {
        this.recorder.recordEvent({
          time: this.worldTime,
          type: 'explosion',
          x: e.x,
          y: e.y,
          z: e.z,
          radius: e.radius,
          seed: e.seed,
        });
      });
    }
  }

  loadLevel(def: LevelDef): void {
    this.currentLevel = def;
    this.worldTime = 0;
    this.kills = 0;
    this.reinforcementsSpawned = false;
    this.levelCleared = false;
    this.nextEnemyId = 1;
    this.friendlyExplosionKills = 0;
    this.pendingHazards.length = 0;
    this.enemies.length = 0;

    this.physics.build(def);
    this.nav.build(def, this.physics);
    this.director.reset(def.maxFireTokens ?? 2);
    this.items.clear();
    this.projectiles.clear();
    this.recorder.reset();

    this.player.reset(def.playerSpawn.pos[0], def.playerSpawn.pos[1], def.playerSpawn.pos[2], def.playerSpawn.yaw);
    this.weapons.reset(this.items, def.playerWeapon);

    for (const it of def.items) {
      this.items.spawn(it.type, it.pos[0], it.pos[1], it.pos[2], 'loose');
    }

    if (!this.multiplayerMode) {
      for (const sp of def.enemies) {
        this.spawnEnemy(sp);
      }
    }
  }

  spawnSparringBot(): void {
    const def = this.currentLevel;
    const sp = def.enemies[Math.floor(this.rng.next() * def.enemies.length)];
    if (sp) this.spawnEnemy(sp);
  }

  private spawnEnemy(sp: EnemySpawn): EnemyAgent {
    const id = this.nextEnemyId++;
    const idx = this.enemies.length;
    const agent = new EnemyAgent(id, idx, sp.pos[0], sp.pos[1], sp.pos[2], sp.weapon, sp.roleHint, this.rng);
    // Face the player on spawn so enemies present their front side immediately
    const dx = this.player.pos.x - sp.pos[0];
    const dz = this.player.pos.z - sp.pos[2];
    if (dx * dx + dz * dz > 1e-4) {
      agent.yaw = Math.atan2(-dx, -dz);
      agent.prevYaw = agent.yaw;
    }
    if (sp.weapon) {
      const it = this.items.spawn(sp.weapon, sp.pos[0], sp.pos[1] + 1.2, sp.pos[2], 'held_enemy');
      it.ownerId = id;
      agent.heldItem = it;
    }
    this.enemies.push(agent);
    this.events.emit('enemySpawned', { enemyId: id });
    return agent;
  }

  livingEnemyCount(): number {
    let c = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) c++;
    }
    return c;
  }

  remainingTotalEnemies(): number {
    let c = this.livingEnemyCount();
    if (!this.reinforcementsSpawned && this.currentLevel.reinforcements) {
      c += this.currentLevel.reinforcements.spawns.length;
    }
    return c;
  }

  private enemyContext() {
    return {
      worldTime: this.worldTime,
      physics: this.physics,
      nav: this.nav,
      coverEval: this.coverEval,
      director: this.director,
      items: this.items,
      projectiles: this.projectiles,
      events: this.events,
      rng: this.rng,
      playerPos: this.player.pos,
      playerEye: this.player.eye,
      playerFwd: this.player.forward,
      playerAlive: this.player.alive,
      playerGod: this.player.god,
      samplePlayerHistory: (t: number, outPos: Vector3, outVel: Vector3) =>
        this.player.sampleHistory(t, outPos, outVel),
      allAgents: this.enemies,
      onPlayerKilled: (reason: string) => {
        if (!this.player.god && this.player.alive) {
          this.player.alive = false;
          this.events.emit('playerDied', { reason });
        }
      },
    };
  }

  findMeleeTarget(origin: Vector3, forward: Vector3, range: number, halfArcRad: number): number {
    const cosMin = Math.cos(halfArcRad);
    let bestId = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const dx = e.pos.x - origin.x;
      const dy = e.chestY() - origin.y;
      const dz = e.pos.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > range || dist < 1e-4) continue;
      const dot = (dx * forward.x + dy * forward.y + dz * forward.z) / dist;
      if (dot >= cosMin && dist < bestDist) {
        bestDist = dist;
        bestId = e.id;
      }
    }
    return bestId;
  }

  triggerExplosion(
    x: number,
    y: number,
    z: number,
    fromPlayer: boolean,
    ownerId: number,
    customRadius?: number
  ): void {
    const radius = customRadius ?? WEAPONS.rpg.blastRadius;
    const outerRadius = radius + 2.0;
    const ctx = this.enemyContext();
    const seed = ++this.explosionSeed;

    this.events.emit('explosion', { x, y, z, radius, fromPlayer, seed });

    // Queue staggered slow-motion chain reaction on nearby volatile fusion cores
    for (const h of this.physics.hazardById.values()) {
      if (!h.alive) continue;
      const hx = (h.minX + h.maxX) * 0.5;
      const hy = h.minY + 0.6;
      const hz = (h.minZ + h.maxZ) * 0.5;
      if (Math.hypot(hx - x, hy - y, hz - z) <= radius + 1.4) {
        if (!this.pendingHazards.some((p) => p.id === h.id)) {
          this.pendingHazards.push({ id: h.id, timer: 0.11, fromPlayer });
        }
      }
    }

    // Shatter any glass panels inside blast radius
    for (const [gid, g] of this.physics.glassById) {
      if (!g.alive) continue;
      const qx = Math.max(g.minX, Math.min(g.maxX, x));
      const qy = Math.max(g.minY, Math.min(g.maxY, y));
      const qz = Math.max(g.minZ, Math.min(g.maxZ, z));
      if (Math.hypot(qx - x, qy - y, qz - z) <= radius) {
        const broken = this.physics.breakGlass(gid);
        if (broken) {
          this.events.emit('glassBroken', {
            id: gid,
            seed: ++this.explosionSeed,
            ox: qx,
            oy: qy,
            oz: qz,
            ix: (qx - x) * 2.5,
            iy: 2.2,
            iz: (qz - z) * 2.5,
          });
          this.nav.onGlassBroken(broken);
        }
      }
    }

    // Blast damage / stagger on enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const dx = e.pos.x - x;
      const dy = e.chestY() - y;
      const dz = e.pos.z - z;
      const dist = Math.hypot(dx, dy, dz);
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const ox = dx / len;
      const oz = dz / len;

      if (dist <= radius && (dist <= 2.4 || this.physics.hasLOS(x, y + 0.35, z, e.pos.x, e.chestY(), e.pos.z, true))) {
        if (!fromPlayer && ownerId > 0) {
          this.friendlyExplosionKills++;
        }
        const push = 14.0 * (1 - dist / (radius + 2.0));
        e.kill(ox * push, 4.5 + push * 0.25, oz * push, ctx);
        this.handleEnemyKilled();
      } else if (dist <= outerRadius) {
        e.disarm(ox, oz, ctx);
      }
    }

    // Radial shockwave impulse on loose world items
    for (let i = 0; i < this.items.items.length; i++) {
      const it = this.items.items[i];
      if (it.state !== 'loose') continue;
      const dx = it.pos.x - x;
      const dy = it.pos.y - y;
      const dz = it.pos.z - z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist <= radius + 1.5) {
        const len = Math.max(0.1, dist);
        const f = 9.0 * (1 - dist / (radius + 2.0));
        it.vel.x += (dx / len) * f;
        it.vel.y += Math.max(3.5, (dy / len) * f + 4.0);
        it.vel.z += (dz / len) * f;
        it.angVel.set(9, 6, 7);
        it.airborne = true;
      }
    }

    // Player blast / self-damage check
    if (this.player.alive && !this.player.god) {
      const pd = Math.hypot(this.player.eye.x - x, this.player.eye.y - y, this.player.eye.z - z);
      const hitSelf = fromPlayer && pd <= WEAPONS.rpg.selfDamageRadius;
      const hitEnemyBlast =
        !fromPlayer && pd <= 3.6 && this.physics.hasLOS(x, y + 0.35, z, this.player.eye.x, this.player.eye.y, this.player.eye.z, true);
      if (hitSelf || hitEnemyBlast) {
        this.player.alive = false;
        this.events.emit('playerDied', { reason: 'explosion' });
      }
    }
  }

  actionCallbacks(): WeaponActionCallbacks {
    if (this.cachedCallbacks) return this.cachedCallbacks;
    this.cachedCallbacks = {
      triggerSpike: (level) => this.onTriggerSpike?.(level),
      onPlayerFire: (w) => this.onPlayerFire?.(w),
      onPlayerMelee: (w) => this.onPlayerMelee?.(w),
      onPlayerThrow: () => this.onPlayerThrow?.(),
      onPlayerGrab: (type) => this.onPlayerGrab?.(type),
      onExplosion: (x, y, z, fp, oid) => this.triggerExplosion(x, y, z, fp, oid),
      onPlayerShotRay: (ox, oy, oz, dx, dy, dz) => {
        const ctx = this.enemyContext();
        const ex = ox + dx * 22;
        const ey = oy + dy * 22;
        const ez = oz + dz * 22;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (!e.alive || !e.hasLOS) continue;
          if (segmentSphereHit(ox, oy, oz, ex, ey, ez, e.pos.x, e.chestY(), e.pos.z, 1.6) >= 0) {
            e.onIncomingShot(ctx);
          }
        }
      },
      onIncomingThrow: (ox, oy, oz, vx, vy, vz) => {
        const ctx = this.enemyContext();
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const tEnd = 0.6;
          const ex = ox + vx * tEnd;
          const ey = oy + vy * tEnd - 0.5 * 14.5 * tEnd * tEnd;
          const ez = oz + vz * tEnd;
          if (segmentSphereHit(ox, oy, oz, ex, ey, ez, e.pos.x, e.pos.y + 1.1, e.pos.z, 1.15) >= 0) {
            e.onIncomingThrow(ctx);
          }
        }
      },
      findMeleeTarget: (origin, forward, range, halfArcRad) =>
        this.findMeleeTarget(origin, forward, range, halfArcRad),
      onPunchEnemy: (enemyId, dir) => {
        const e = this.enemies.find((a) => a.id === enemyId);
        if (!e || !e.alive) return;
        const ctx = this.enemyContext();
        if (e.state === 'STAGGERED' || !e.weapon) {
          e.kill(dir.x * 9, dir.y * 5 + 2.5, dir.z * 9, ctx);
          this.handleEnemyKilled();
        } else {
          e.disarm(dir.x, dir.z, ctx);
        }
      },
      onKatanaHitEnemy: (enemyId, dir) => {
        const e = this.enemies.find((a) => a.id === enemyId);
        if (!e || !e.alive) return;
        const ctx = this.enemyContext();
        e.kill(dir.x * 11, dir.y * 5 + 2.8, dir.z * 11, ctx);
        this.handleEnemyKilled();
      },
    };
    return this.cachedCallbacks;
  }

  private handleEnemyKilled(): void {
    this.kills++;
    const reinf = this.currentLevel.reinforcements;
    if (reinf && !this.reinforcementsSpawned && this.kills >= reinf.afterKills) {
      this.reinforcementsSpawned = true;
      for (const sp of reinf.spawns) {
        this.spawnEnemy(sp);
      }
    }
    if (this.livingEnemyCount() === 0 && (!reinf || this.reinforcementsSpawned) && !this.levelCleared && !this.multiplayerMode) {
      this.levelCleared = true;
      if (this.recordEnabled) {
        this.recorder.forceSample(() => this.captureReplayFrame());
      }
      this.events.emit('levelCleared', {});
    }
  }

  killNearestEnemy(): boolean {
    const ctx = this.enemyContext();
    let best: EnemyAgent | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - this.player.pos.x, e.pos.z - this.player.pos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return false;
    const dx = best.pos.x - this.player.pos.x;
    const dz = best.pos.z - this.player.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    best.kill((dx / l) * 10, 3.0, (dz / l) * 10, ctx);
    this.handleEnemyKilled();
    return true;
  }

  disarmNearestArmedEnemy(): EnemyAgent | null {
    const ctx = this.enemyContext();
    let best: EnemyAgent | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || !e.weapon) continue;
      const d = Math.hypot(e.pos.x - this.player.pos.x, e.pos.z - this.player.pos.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return null;
    const dx = best.pos.x - this.player.pos.x;
    const dz = best.pos.z - this.player.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    best.disarm(dx / l, dz / l, ctx);
    return best;
  }

  detonateHazard(id: string, fromPlayer: boolean): void {
    const h = this.physics.detonateHazard(id);
    if (!h) return;
    const hx = (h.minX + h.maxX) * 0.5;
    const hy = h.minY + 0.6;
    const hz = (h.minZ + h.maxZ) * 0.5;
    this.events.emit('hazardDetonated', { id, x: hx, y: hy, z: hz });
    this.nav.onHazardDetonated(h);
    this.triggerExplosion(hx, hy, hz, fromPlayer, 0, h.blastRadius ?? 5.2);
  }

  private aimAssistRicochet(hx: number, hy: number, hz: number, vel: Vector3): void {
    const speed = vel.length();
    if (speed < 1e-4) return;
    const dx = vel.x / speed;
    const dy = vel.y / speed;
    const dz = vel.z / speed;
    const cosLimit = Math.cos((8.5 * Math.PI) / 180);

    let bestDot = cosLimit;
    let bestTX = 0;
    let bestTY = 0;
    let bestTZ = 0;
    let found = false;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      const tx = e.pos.x;
      const ty = e.chestY();
      const tz = e.pos.z;
      const vx = tx - hx;
      const vy = ty - hy;
      const vz = tz - hz;
      const d = Math.hypot(vx, vy, vz);
      if (d < 0.8 || d > 36) continue;
      const dot = (vx * dx + vy * dy + vz * dz) / d;
      if (dot > bestDot && this.physics.hasLOS(hx, hy, hz, tx, ty, tz, true)) {
        bestDot = dot;
        bestTX = vx / d;
        bestTY = vy / d;
        bestTZ = vz / d;
        found = true;
      }
    }

    for (const h of this.physics.hazardById.values()) {
      if (!h.alive) continue;
      const tx = (h.minX + h.maxX) * 0.5;
      const ty = h.minY + 0.6;
      const tz = (h.minZ + h.maxZ) * 0.5;
      const vx = tx - hx;
      const vy = ty - hy;
      const vz = tz - hz;
      const d = Math.hypot(vx, vy, vz);
      if (d < 0.8 || d > 36) continue;
      const dot = (vx * dx + vy * dy + vz * dz) / d;
      if (dot > bestDot && this.physics.hasLOS(hx, hy, hz, tx, ty, tz, true)) {
        bestDot = dot;
        bestTX = vx / d;
        bestTY = vy / d;
        bestTZ = vz / d;
        found = true;
      }
    }

    if (found) {
      const nx = dx + (bestTX - dx) * 0.45;
      const ny = dy + (bestTY - dy) * 0.45;
      const nz = dz + (bestTZ - dz) * 0.45;
      const nl = Math.hypot(nx, ny, nz) || 1;
      vel.set((nx / nl) * speed, (ny / nl) * speed, (nz / nl) * speed);
    }
  }

  stepWorld(
    dt: number,
    onBulletStep?: (id: number, x: number, y: number, z: number) => void,
    onRocketSmoke?: (x: number, y: number, z: number) => void
  ): void {
    this.worldTime += dt;
    this.physics.updateMovers(this.worldTime);
    this.player.recordHistory(this.worldTime);
    const ctx = this.enemyContext();

    // Carry player smoothly on rideable moving sky-platforms
    if (this.player.alive && this.player.grounded && this.physics.movers.length > 0) {
      const rm = this.physics.standingMover(this.player.pos.x, this.player.pos.z, this.player.pos.y, 0.35);
      if (rm && (rm.dx !== 0 || rm.dy !== 0 || rm.dz !== 0)) {
        this.player.pos.x += rm.dx;
        this.player.pos.y += rm.dy;
        this.player.pos.z += rm.dz;
        this.player.transform.currPos.copy(this.player.pos);
        this.player.updateForwardAndEye();
      }
    }

    // Lethal kinematic movers (express monorail trains) shatter enemies & player on contact
    for (let mi = 0; mi < this.physics.movers.length; mi++) {
      const m = this.physics.movers[mi];
      if (!m.def.lethal) continue;
      const dirX = m.def.to[0] - m.def.from[0];
      const dirZ = m.def.to[2] - m.def.from[2];
      const dLen = Math.hypot(dirX, dirZ) || 1;
      const ix = (dirX / dLen) * 14;
      const iz = (dirZ / dLen) * 14;

      for (let ei = 0; ei < this.enemies.length; ei++) {
        const e = this.enemies[ei];
        if (!e.alive) continue;
        if (
          e.pos.x >= m.box.minX - 0.36 &&
          e.pos.x <= m.box.maxX + 0.36 &&
          e.pos.z >= m.box.minZ - 0.36 &&
          e.pos.z <= m.box.maxZ + 0.36 &&
          e.pos.y >= m.box.minY - 0.1 &&
          e.pos.y <= m.box.maxY
        ) {
          e.kill(ix, 4.2, iz, ctx);
          this.handleEnemyKilled();
        }
      }

      if (this.player.alive && !this.player.god) {
        if (
          this.player.pos.x >= m.box.minX - 0.32 &&
          this.player.pos.x <= m.box.maxX + 0.32 &&
          this.player.pos.z >= m.box.minZ - 0.32 &&
          this.player.pos.z <= m.box.maxZ + 0.32 &&
          this.player.pos.y < m.box.maxY &&
          this.player.pos.y + 1.75 > m.box.minY
        ) {
          this.player.alive = false;
          this.events.emit('playerDied', { reason: 'train' });
        }
      }
    }

    // Staggered chain-reaction fusion core fuses
    for (let i = this.pendingHazards.length - 1; i >= 0; i--) {
      const ph = this.pendingHazards[i];
      ph.timer -= dt;
      if (ph.timer <= 0) {
        this.pendingHazards.splice(i, 1);
        this.detonateHazard(ph.id, ph.fromPlayer);
      }
    }

    this.director.update(this.worldTime, this.player.pos, this.player.forward, this.enemies);
    this.weapons.stepWorld(dt, this.player.eye, this.player.forward, this.projectiles, this.events);

    for (let i = 0; i < this.enemies.length; i++) {
      this.enemies[i].step(dt, ctx);
    }

    this.items.snapshotAll();
    this.items.step(
      dt,
      this.physics,
      this.events,
      (item: WorldItem, enemyId: number) => {
        const e = this.enemies.find((a) => a.id === enemyId);
        if (!e || !e.alive) return;
        const len = Math.hypot(item.vel.x, item.vel.z) || 1;
        e.disarm(item.vel.x / len, item.vel.z / len, ctx);
      },
      (ax, ay, az, bx, by, bz, radius) => {
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (!e.alive) continue;
          if (segmentSphereHit(ax, ay, az, bx, by, bz, e.pos.x, e.pos.y + 1.08, e.pos.z, radius + 0.34) >= 0) {
            return e.id;
          }
        }
        return -1;
      },
      (glassId) => {
        const g = this.physics.glassById.get(glassId);
        if (g) this.nav.onGlassBroken(g);
      },
      (hid) => this.detonateHazard(hid, true)
    );

    const hitQuery: EnemyHitQuery = {
      hitSegment: (ax, ay, az, bx, by, bz) => {
        let best: { enemyId: number; t: number; part: 'head' | 'chest' | 'pelvis' | 'legs' } | null = null;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          const h = e.hitSegment(ax, ay, az, bx, by, bz);
          if (h && (!best || h.t < best.t)) {
            best = { enemyId: e.id, t: h.t, part: h.part };
          }
        }
        return best;
      },
      onBulletHit: (enemyId, ix, iy, iz) => {
        const e = this.enemies.find((a) => a.id === enemyId);
        if (e && e.alive) {
          e.kill(ix, iy, iz, ctx);
          this.handleEnemyKilled();
        }
      },
    };

    // Check player projectiles against remote multiplayer challengers
    if (this.multiplayerMode && this.remoteHitQuery && this.onRemotePlayerHit) {
      for (let i = 0; i < this.projectiles.pool.length; i++) {
        const b = this.projectiles.pool[i];
        if (!b.alive || !b.fromPlayer) continue;
        const rh = this.remoteHitQuery(b.prevPos.x, b.prevPos.y, b.prevPos.z, b.pos.x, b.pos.y, b.pos.z);
        if (rh) {
          const inv = 1 / Math.max(1e-4, Math.hypot(b.vel.x, b.vel.y, b.vel.z));
          this.onRemotePlayerHit(rh.remoteId, b.vel.x * inv * 10, b.vel.y * inv * 10 + 1.8, b.vel.z * inv * 10);
          if (b.pierceLeft > 0) {
            b.pierceLeft--;
          } else {
            b.alive = false;
            this.events.emit('bulletRemoved', { id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, reason: 'hit' });
          }
        }
      }
    }

    this.projectiles.step(
      dt,
      this.physics,
      this.player.pos,
      this.player.eye,
      this.player.alive,
      this.player.god,
      hitQuery,
      this.events,
      () => {
        if (!this.player.god && this.player.alive) {
          this.player.alive = false;
          this.events.emit('playerDied', { reason: 'bullet' });
        }
      },
      (glassId) => {
        const g = this.physics.glassById.get(glassId);
        if (g) this.nav.onGlassBroken(g);
      },
      (x, y, z, fp, oid) => this.triggerExplosion(x, y, z, fp, oid),
      (hid, fp) => this.detonateHazard(hid, fp),
      (hx, hy, hz, vel) => this.aimAssistRicochet(hx, hy, hz, vel)
    );

    for (let i = 0; i < this.projectiles.pool.length; i++) {
      const b = this.projectiles.pool[i];
      if (!b.alive) continue;
      if (onBulletStep) {
        onBulletStep(b.id, b.pos.x, b.pos.y, b.pos.z);
      }
      if (b.isRocket && onRocketSmoke) {
        b.smokeDistAcc += b.pos.distanceTo(b.prevPos);
        if (b.smokeDistAcc >= 0.38) {
          b.smokeDistAcc = 0;
          onRocketSmoke(b.pos.x, b.pos.y, b.pos.z);
        }
      }
    }

    if (this.recordEnabled && !this.levelCleared) {
      this.recorder.maybeSample(this.worldTime, () => this.captureReplayFrame());
    }
  }

  captureReplayFrame(): ReplayFrame {
    const pitch = this.player.pitch;
    const yaw = this.player.yaw;
    // Build YXZ quaternion matching camera
    const cy = Math.cos(yaw * 0.5);
    const sy = Math.sin(yaw * 0.5);
    const cx = Math.cos(pitch * 0.5);
    const sx = Math.sin(pitch * 0.5);
    const qx = cy * sx;
    const qy = sy * cx;
    const qz = -sy * sx;
    const qw = cy * cx;

    return {
      time: this.worldTime,
      px: this.player.eye.x,
      py: this.player.eye.y,
      pz: this.player.eye.z,
      pqx: qx,
      pqy: qy,
      pqz: qz,
      pqw: qw,
      held: this.weapons.heldType,
      enemies: this.enemies.map((e) => ({
        id: e.id,
        x: e.pos.x,
        y: e.pos.y,
        z: e.pos.z,
        yaw: e.yaw,
        alive: e.alive,
        weapon: e.weapon,
        pose: Array.from(e.currPose),
      })),
      items: this.items.items.map((it) => ({
        id: it.id,
        type: it.type,
        x: it.pos.x,
        y: it.pos.y,
        z: it.pos.z,
        qx: it.quat.x,
        qy: it.quat.y,
        qz: it.quat.z,
        qw: it.quat.w,
        visible: it.state === 'loose' || it.state === 'thrown',
      })),
      bullets: this.projectiles.pool
        .filter((b) => b.alive)
        .map((b) => ({
          id: b.id,
          x: b.pos.x,
          y: b.pos.y,
          z: b.pos.z,
          fromPlayer: b.fromPlayer,
          isRocket: b.isRocket,
          style: b.style,
        })),
    };
  }
}
