import { Vector3 } from 'three';
import { PLAYER } from '../config.ts';
import { InterpTransform } from '../engine/Interp.ts';
import type { PhysicsWorld } from '../engine/Physics.ts';
import type { JumpPadDef } from '../levels/types.ts';

interface HistoryEntry {
  t: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
}

const HISTORY_MAX = 64;

export class PlayerController {
  readonly transform = new InterpTransform();
  readonly pos = new Vector3(); // feet position
  readonly vel = new Vector3();
  readonly eye = new Vector3();
  readonly forward = new Vector3(0, 0, -1);

  yaw = 0; // 0 faces -Z
  pitch = 0;
  grounded = true;
  alive = true;
  god = false;
  headBobPhase = 0;
  visualYOffset = 0;
  landDip = 0;

  private prevVisualYOffset = 0;
  private prevLandDip = 0;
  private landDipVel = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpPadCooldown = 0;
  triggeredJumpPad: JumpPadDef | null = null;
  private history: HistoryEntry[] = [];
  private historyHead = 0;
  private historyCount = 0;
  private lastHistoryWorldTime = -1;

  constructor() {
    for (let i = 0; i < HISTORY_MAX; i++) {
      this.history.push({ t: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0 });
    }
  }

  reset(x: number, y: number, z: number, yaw: number): void {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.grounded = true;
    this.alive = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpPadCooldown = 0;
    this.triggeredJumpPad = null;
    this.headBobPhase = 0;
    this.visualYOffset = 0;
    this.prevVisualYOffset = 0;
    this.landDip = 0;
    this.prevLandDip = 0;
    this.landDipVel = 0;
    this.historyHead = 0;
    this.historyCount = 0;
    this.lastHistoryWorldTime = -1;
    this.transform.teleportXYZ(x, y, z);
    this.updateForwardAndEye();
  }

  setLook(yaw: number, pitch: number): void {
    this.yaw = yaw;
    this.pitch = Math.max(-1.55, Math.min(1.55, pitch));
    this.updateForwardAndEye();
  }

  applyLookDelta(dx: number, dy: number, sensitivity: number): number {
    const scale = PLAYER.baseSens * sensitivity;
    const dYaw = dx * scale;
    const dPitch = dy * scale;
    this.yaw -= dYaw;
    this.pitch = Math.max(-1.553, Math.min(1.553, this.pitch - dPitch));
    this.updateForwardAndEye();
    return Math.hypot(dYaw, dPitch) * (180 / Math.PI);
  }

  updateForwardAndEye(): void {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    this.forward.set(-sy * cp, sp, -cy * cp).normalize();
    this.eye.set(this.pos.x, this.pos.y + PLAYER.eyeHeight, this.pos.z);
  }

  snapshot(): void {
    this.transform.snapshot();
    this.prevVisualYOffset = this.visualYOffset;
    this.prevLandDip = this.landDip;
  }

  sampleEyeOffsetY(alpha: number): number {
    const prev = this.prevVisualYOffset + this.prevLandDip;
    const curr = this.visualYOffset + this.landDip;
    return prev + (curr - prev) * alpha;
  }

  strafeSpeed(): number {
    return this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw);
  }

  recordHistory(worldTime: number): void {
    if (this.historyCount > 0 && worldTime - this.lastHistoryWorldTime < 1 / 120) {
      return;
    }
    this.lastHistoryWorldTime = worldTime;
    const entry = this.history[this.historyHead];
    entry.t = worldTime;
    entry.px = this.pos.x;
    entry.py = this.pos.y + PLAYER.eyeHeight;
    entry.pz = this.pos.z;
    entry.vx = this.vel.x;
    entry.vy = this.vel.y;
    entry.vz = this.vel.z;
    this.historyHead = (this.historyHead + 1) % HISTORY_MAX;
    if (this.historyCount < HISTORY_MAX) this.historyCount++;
  }

  sampleHistory(targetWorldTime: number, outPos: Vector3, outVel: Vector3): void {
    if (this.historyCount === 0) {
      outPos.copy(this.eye);
      outVel.copy(this.vel);
      return;
    }
    let bestIdx = (this.historyHead - 1 + HISTORY_MAX) % HISTORY_MAX;
    let bestDiff = Infinity;
    for (let i = 0; i < this.historyCount; i++) {
      const idx = (this.historyHead - 1 - i + HISTORY_MAX) % HISTORY_MAX;
      const diff = Math.abs(this.history[idx].t - targetWorldTime);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = idx;
      } else if (this.history[idx].t < targetWorldTime) {
        break;
      }
    }
    const e = this.history[bestIdx];
    outPos.set(e.px, e.py, e.pz);
    outVel.set(e.vx, e.vy, e.vz);
  }

  horizSpeed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  step(
    dt: number,
    moveForward: number,
    moveRight: number,
    jumpPressed: boolean,
    physics: PhysicsWorld,
    jumpHeld = false
  ): void {
    this.snapshot();
    if (!this.alive) {
      this.transform.currPos.copy(this.pos);
      return;
    }

    // Smooth camera step-up/down glide decay & damped landing cushion spring
    this.visualYOffset *= Math.exp(-dt * 24);
    if (Math.abs(this.visualYOffset) < 0.0004) this.visualYOffset = 0;

    const omegaL = 20;
    const zetaL = 0.75;
    this.landDipVel += (-omegaL * omegaL * this.landDip - 2 * zetaL * omegaL * this.landDipVel) * dt;
    this.landDip += this.landDipVel * dt;
    if (Math.abs(this.landDip) < 0.0003 && Math.abs(this.landDipVel) < 0.002) {
      this.landDip = 0;
      this.landDipVel = 0;
    }

    if (this.jumpPadCooldown > 0) {
      this.jumpPadCooldown = Math.max(0, this.jumpPadCooldown - dt);
    }

    if (jumpPressed) {
      this.jumpBufferTimer = PLAYER.jumpBuffer;
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.grounded) {
      this.coyoteTimer = PLAYER.coyoteTime;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Desired horizontal movement direction in world XZ
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    let wishX = -sy * moveForward + cy * moveRight;
    let wishZ = -cy * moveForward - sy * moveRight;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1e-4) {
      wishX /= Math.max(1, wishLen);
      wishZ /= Math.max(1, wishLen);
    }

    if (this.grounded) {
      // Friction
      const speed = Math.hypot(this.vel.x, this.vel.z);
      if (speed > 0.001) {
        const drop = speed * PLAYER.groundFriction * dt;
        const newSpeed = Math.max(0, speed - drop) / speed;
        this.vel.x *= newSpeed;
        this.vel.z *= newSpeed;
      } else {
        this.vel.x = 0;
        this.vel.z = 0;
      }
      // Accel
      this.vel.x += wishX * PLAYER.groundAccel * dt;
      this.vel.z += wishZ * PLAYER.groundAccel * dt;
      const postSpeed = Math.hypot(this.vel.x, this.vel.z);
      if (postSpeed > PLAYER.walkSpeed) {
        const s = PLAYER.walkSpeed / postSpeed;
        this.vel.x *= s;
        this.vel.z *= s;
      }
    } else {
      // Air steering
      this.vel.x += wishX * PLAYER.airAccel * dt;
      this.vel.z += wishZ * PLAYER.airAccel * dt;
      const postSpeed = Math.hypot(this.vel.x, this.vel.z);
      const airCap = PLAYER.walkSpeed * 1.12;
      if (postSpeed > airCap) {
        const s = airCap / postSpeed;
        this.vel.x *= s;
        this.vel.z *= s;
      }
    }

    // Jump with coyote time + jump buffering
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vel.y = PLAYER.jumpVel;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    // Gravity (SUPERHOT mid-air float when holding Space while falling)
    const floating = !this.grounded && jumpHeld && this.vel.y < 0;
    this.vel.y -= (floating ? PLAYER.gravity * PLAYER.floatGravityScale : PLAYER.gravity) * dt;
    if (floating && this.vel.y < -PLAYER.floatMaxFallSpeed) {
      this.vel.y = -PLAYER.floatMaxFallSpeed;
    }

    // Integrate horizontal and slide against walls
    const preX = this.pos.x;
    const preZ = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    physics.resolveCapsuleXZ(this.pos, PLAYER.radius, this.pos.y, this.pos.y + PLAYER.height, PLAYER.stepHeight);

    // Clamp to outer arena safety bounds
    const pad = PLAYER.radius + 0.05;
    this.pos.x = Math.max(physics.minX + 2 + pad, Math.min(physics.maxX - 2 - pad, this.pos.x));
    this.pos.z = Math.max(physics.minZ + 2 + pad, Math.min(physics.maxZ - 2 - pad, this.pos.z));

    // Project horizontal velocity onto actual slide displacement so walls slow time cleanly
    if (dt > 1e-5) {
      const actVX = (this.pos.x - preX) / dt;
      const actVZ = (this.pos.z - preZ) / dt;
      if (actVX * actVX + actVZ * actVZ < this.vel.x * this.vel.x + this.vel.z * this.vel.z) {
        this.vel.x = actVX;
        this.vel.z = actVZ;
      }
    }

    // Integrate vertical
    const prevY = this.pos.y;
    this.pos.y += this.vel.y * dt;

    // Ceiling check
    if (this.vel.y > 0) {
      const ceil = physics.ceilingHeight(
        this.pos.x,
        this.pos.z,
        prevY,
        this.pos.y + PLAYER.height,
        PLAYER.radius
      );
      if (this.pos.y + PLAYER.height > ceil) {
        this.pos.y = ceil - PLAYER.height;
        this.vel.y = 0;
      }
    }

    // Ground / ramp check with step-up & snap-down
    const wasGrounded = this.grounded;
    const preImpactVelY = this.vel.y;
    const stepAllowance = wasGrounded ? PLAYER.stepHeight : 0.15;
    const groundY = physics.groundHeight(this.pos.x, this.pos.z, prevY, stepAllowance, PLAYER.radius);
    if (this.pos.y <= groundY) {
      this.pos.y = groundY;
      this.vel.y = 0;
      this.grounded = true;
    } else if (wasGrounded && this.vel.y <= 0 && this.pos.y - groundY <= PLAYER.stepHeight) {
      // Snap down along ramps/steps
      this.pos.y = groundY;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Smooth camera step-up/down glide and knee-cushion dip on jump landing
    if (wasGrounded && this.grounded) {
      const stepDelta = this.pos.y - prevY;
      if (Math.abs(stepDelta) > 0.001) {
        this.visualYOffset = Math.max(-0.48, Math.min(0.48, this.visualYOffset - stepDelta));
      }
    } else if (!wasGrounded && this.grounded && preImpactVelY < -1.5) {
      this.landDipVel -= Math.min(1.65, Math.abs(preImpactVelY) * 0.22);
    }

    // Kinetic impulse launch pads
    if (this.jumpPadCooldown <= 0 && physics.jumpPads.length > 0) {
      for (let i = 0; i < physics.jumpPads.length; i++) {
        const pad = physics.jumpPads[i];
        const hw = (pad.size ? pad.size[0] : 1.9) * 0.5;
        const hd = (pad.size ? pad.size[1] : 1.9) * 0.5;
        if (
          Math.abs(this.pos.x - pad.pos[0]) <= hw &&
          Math.abs(this.pos.z - pad.pos[2]) <= hd &&
          Math.abs(this.pos.y - pad.pos[1]) <= 0.65
        ) {
          this.vel.set(pad.boost[0], pad.boost[1], pad.boost[2]);
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.visualYOffset = 0;
          this.jumpPadCooldown = 0.38;
          this.triggeredJumpPad = pad;
          break;
        }
      }
    }

    // Head bob phase (real time)
    if (this.grounded) {
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > 0.2) {
        this.headBobPhase += dt * (4.5 + hs * 1.15);
      }
    }

    this.transform.currPos.copy(this.pos);
    this.updateForwardAndEye();
  }
}
