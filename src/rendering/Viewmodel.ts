import * as THREE from 'three';
import type { ItemType, WeaponType } from '../levels/types.ts';
import type { MaterialLibrary } from './ProceduralMaterials.ts';
import { buildItemModel } from './WeaponModels.ts';

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

export class Viewmodel {
  private readonly holder = new THREE.Group();
  private readonly models = new Map<ItemType, THREE.Group>();
  private readonly fistGroup = new THREE.Group();
  private currentType: ItemType | null = null;
  private initialized = false;

  // Real-time spring states
  private swayX = 0;
  private swayY = 0;
  private swayVX = 0;
  private swayVY = 0;
  private mouseVX = 0;
  private mouseVY = 0;
  private strafeSmooth = 0;
  private recoilZ = 0;
  private recoilVZ = 0;
  private recoilPitch = 0;
  private recoilVPitch = 0;
  private camPitchKick = 0;
  private camPitchVel = 0;
  private shakeIntensity = 0;
  private shakePhase = 0;

  // Smooth equip/pickup animation spring
  private equipOffset = 0;
  private equipVel = 0;

  // Action animation timers
  private actionTimer = 0;
  private actionDuration = 0.28;
  private actionKind: 'none' | 'punch' | 'slash' | 'throw' = 'none';
  private punchHand = 1; // alternates +1 (right) / -1 (left)
  private fovSmooth: number;

  constructor(vmScene: THREE.Scene, mats: MaterialLibrary, baseFov: number) {
    this.fovSmooth = baseFov;
    vmScene.add(this.holder);

    const types: ItemType[] = [
      'pistol',
      'revolver',
      'shotgun',
      'smg',
      'dual',
      'ak47',
      'railgun',
      'rpg',
      'katana',
      'shuriken',
      'bottle',
      'monitor',
    ];
    for (const t of types) {
      const m = buildItemModel(t, mats);
      if (t === 'dual') {
        // Akimbo twin companion pistol in left hand
        const left = buildItemModel('dual', mats);
        left.position.set(-0.5, 0, 0);
        m.add(left);
      }
      m.visible = false;
      this.holder.add(m);
      this.models.set(t, m);
    }

    // Minimalist faceted obsidian fist for unarmed punch
    const fistGeo = new THREE.IcosahedronGeometry(0.068, 0);
    const fist = new THREE.Mesh(fistGeo, mats.weaponObsidian);
    fist.scale.set(1.0, 0.85, 1.35);
    this.fistGroup.add(fist);
    this.fistGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(fistGeo, 20), mats.weaponEdge));
    this.fistGroup.visible = false;
    this.holder.add(this.fistGroup);
  }

  setHeldItem(type: ItemType | null): void {
    if (this.initialized && this.currentType === type) return;
    const prev = this.currentType;
    this.initialized = true;
    this.currentType = type;
    for (const [k, m] of this.models) {
      m.visible = k === type;
    }
    this.fistGroup.visible = type === null;

    // Trigger smooth equip/catch lift spring when grabbing a weapon/item
    if (type !== null && prev !== type) {
      this.equipOffset = 1.0;
      this.equipVel = 0;
    }
  }

  triggerGrab(): void {
    this.equipOffset = 1.0;
    this.equipVel = 0;
  }

  reset(): void {
    this.swayX = 0;
    this.swayY = 0;
    this.swayVX = 0;
    this.swayVY = 0;
    this.mouseVX = 0;
    this.mouseVY = 0;
    this.strafeSmooth = 0;
    this.recoilZ = 0;
    this.recoilVZ = 0;
    this.recoilPitch = 0;
    this.recoilVPitch = 0;
    this.camPitchKick = 0;
    this.camPitchVel = 0;
    this.shakeIntensity = 0;
    this.equipOffset = 0;
    this.equipVel = 0;
    this.actionTimer = 0;
    this.actionKind = 'none';
  }

  setPrewarm(active: boolean): void {
    if (active) {
      this.holder.visible = true;
      for (const m of this.models.values()) {
        m.visible = true;
      }
      this.fistGroup.visible = true;
    } else {
      for (const [k, m] of this.models) {
        m.visible = k === this.currentType;
      }
      this.fistGroup.visible = this.currentType === null;
    }
  }

  kickFire(weapon: WeaponType): void {
    const amt =
      weapon === 'rpg'
        ? 2.0
        : weapon === 'railgun'
          ? 2.15
          : weapon === 'revolver'
            ? 1.75
            : weapon === 'shotgun'
              ? 1.55
              : weapon === 'ak47'
                ? 0.82
                : weapon === 'dual'
                  ? 0.56
                  : weapon === 'shuriken'
                    ? 0.35
                    : weapon === 'smg'
                      ? 0.62
                      : 0.95;
    this.recoilVZ += amt * 2.2;
    this.recoilVPitch += amt * 4.4;
    this.camPitchVel += amt * 0.42;
    if (weapon === 'rpg' || weapon === 'railgun') {
      this.shakeIntensity = Math.min(0.08, this.shakeIntensity + (weapon === 'railgun' ? 0.042 : 0.032));
    }
  }

  addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(0.095, this.shakeIntensity + amount);
  }

  triggerMelee(kind: 'punch' | 'katana'): void {
    if (kind === 'punch') {
      this.punchHand *= -1;
      this.actionKind = 'punch';
      this.actionDuration = 0.24;
      this.actionTimer = 0.24;
      this.fistGroup.visible = true;
    } else {
      this.actionKind = 'slash';
      this.actionDuration = 0.28;
      this.actionTimer = 0.28;
    }
  }

  triggerThrow(): void {
    this.actionKind = 'throw';
    this.actionDuration = 0.26;
    this.actionTimer = 0.26;
    this.recoilVPitch -= 2.4;
  }

  update(
    dtReal: number,
    mouseDX: number,
    mouseDY: number,
    speedFrac: number,
    strafeFrac: number,
    bobPhase: number,
    spikeStrength: number,
    baseFov: number,
    worldCamera: THREE.PerspectiveCamera,
    vmVisible: boolean
  ): number {
    this.holder.visible = vmVisible;
    const dt = Math.min(dtReal, 0.05);

    // Pre-filter raw mouse velocity so high-polling mice at 144Hz/240Hz never jitter weapon sway
    const invDt = 1 / Math.max(dt, 0.002);
    const rawVX = mouseDX * invDt;
    const rawVY = mouseDY * invDt;
    const mAlpha = 1 - Math.exp(-dt * 30);
    this.mouseVX += (rawVX - this.mouseVX) * mAlpha;
    this.mouseVY += (rawVY - this.mouseVY) * mAlpha;
    const targetSX = Math.max(-0.048, Math.min(0.048, -this.mouseVX * 0.000014));
    const targetSY = Math.max(-0.036, Math.min(0.036, this.mouseVY * 0.000012));
    this.strafeSmooth += (strafeFrac - this.strafeSmooth) * (1 - Math.exp(-dt * 12));
    const kSway = 155;
    const dSway = 18;
    this.swayVX += ((targetSX - this.swayX) * kSway - this.swayVX * dSway) * dt;
    this.swayVY += ((targetSY - this.swayY) * kSway - this.swayVY * dSway) * dt;
    this.swayX += this.swayVX * dt;
    this.swayY += this.swayVY * dt;

    // Recoil kickback spring (zeta ~ 0.58)
    const omegaR = 26;
    const zetaR = 0.58;
    this.recoilVZ += (-omegaR * omegaR * this.recoilZ - 2 * zetaR * omegaR * this.recoilVZ) * dt;
    this.recoilZ += this.recoilVZ * dt;
    this.recoilVPitch += (-omegaR * omegaR * this.recoilPitch - 2 * zetaR * omegaR * this.recoilVPitch) * dt;
    this.recoilPitch += this.recoilVPitch * dt;

    // Equip/pickup spring (snappy, critically damped)
    const omegaE = 24;
    this.equipVel += (-omegaE * omegaE * this.equipOffset - 2 * 0.92 * omegaE * this.equipVel) * dt;
    this.equipOffset += this.equipVel * dt;
    if (Math.abs(this.equipOffset) < 0.001 && Math.abs(this.equipVel) < 0.01) {
      this.equipOffset = 0;
      this.equipVel = 0;
    }

    // Camera recoil pitch offset
    const omegaC = 22;
    this.camPitchVel += (-omegaC * omegaC * this.camPitchKick - 1.3 * omegaC * this.camPitchVel) * dt;
    this.camPitchKick += this.camPitchVel * dt;

    // Subtle movement bob
    const bobX = Math.sin(bobPhase) * 0.011 * speedFrac;
    const bobY = Math.abs(Math.cos(bobPhase)) * 0.012 * speedFrac;

    // Base placement per held item
    let bx = 0.25;
    let by = -0.22;
    let bz = -0.44;
    let rx = 0;
    let ry = 0;
    let rz = 0;

    if (this.currentType === 'shotgun') {
      bx = 0.24;
      by = -0.24;
      bz = -0.5;
    } else if (this.currentType === 'revolver') {
      bx = 0.23;
      by = -0.21;
      bz = -0.42;
    } else if (this.currentType === 'dual') {
      bx = 0.25;
      by = -0.22;
      bz = -0.42;
    } else if (this.currentType === 'railgun') {
      bx = 0.24;
      by = -0.22;
      bz = -0.46;
    } else if (this.currentType === 'shuriken') {
      bx = 0.27;
      by = -0.21;
      bz = -0.38;
      rx = 0.15;
      rz = -0.22;
    } else if (this.currentType === 'ak47') {
      bx = 0.23;
      by = -0.23;
      bz = -0.48;
    } else if (this.currentType === 'rpg') {
      bx = 0.27;
      by = -0.19;
      bz = -0.4;
    } else if (this.currentType === 'katana') {
      bx = 0.29;
      by = -0.31;
      bz = -0.39;
      rx = 0.86;
      ry = 0.24;
      rz = -0.3;
    } else if (this.currentType === 'bottle') {
      bx = 0.26;
      by = -0.23;
      bz = -0.45;
      rz = 0.1;
    } else if (this.currentType === 'monitor') {
      bx = 0.28;
      by = -0.26;
      bz = -0.52;
      ry = -0.25;
    } else if (this.currentType === null) {
      bx = 0.26 * this.punchHand;
      by = -0.28;
      bz = -0.32;
    }

    // Smooth pickup lift & tilt
    if (this.equipOffset !== 0) {
      by -= this.equipOffset * 0.19;
      bz -= this.equipOffset * 0.06;
      rx -= this.equipOffset * 0.48;
      rz += this.equipOffset * 0.22;
    }

    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
      const t = 1 - this.actionTimer / Math.max(0.01, this.actionDuration);

      if (this.actionKind === 'punch') {
        // Snappy ease-out strike followed by smooth ease-in recovery
        const strike = t < 0.34 ? easeOutCubic(t / 0.34) : Math.pow(1 - (t - 0.34) / 0.66, 1.8);
        bz -= strike * 0.46;
        bx -= strike * 0.19 * this.punchHand;
        by += strike * 0.16;
        ry += strike * 0.25 * this.punchHand;
        rz -= strike * 0.22 * this.punchHand;
      } else if (this.actionKind === 'slash') {
        // 3-phase kesa-giri diagonal katana cut (chamber -> razor cleave -> poised return)
        if (t < 0.15) {
          const w = easeOutCubic(t / 0.15);
          bx += w * 0.06;
          by += w * 0.08;
          rx += w * 0.22;
          rz -= w * 0.15;
        } else if (t < 0.5) {
          const s = easeOutCubic((t - 0.15) / 0.35);
          bx += 0.06 - s * 0.68;
          by += 0.08 - s * 0.24;
          bz -= Math.sin(s * Math.PI) * 0.16;
          rx += 0.22 - s * 0.92;
          ry += s * 1.45;
          rz += -0.15 + s * 1.18;
        } else {
          const r = 1 - easeOutCubic((t - 0.5) / 0.5);
          bx -= r * 0.62;
          by -= r * 0.16;
          rx -= r * 0.7;
          ry += r * 1.45;
          rz += r * 1.03;
        }
      } else if (this.actionKind === 'throw') {
        const th = t < 0.35 ? easeOutCubic(t / 0.35) : Math.pow(1 - (t - 0.35) / 0.65, 1.6);
        bz -= th * 0.32;
        by += th * 0.11;
        rx -= th * 0.56;
      }

      if (this.actionTimer === 0) {
        this.actionKind = 'none';
      }
    }

    this.holder.position.set(
      bx + this.swayX + bobX - this.strafeSmooth * 0.012,
      by + this.swayY - bobY,
      bz + Math.max(-0.04, this.recoilZ * 0.095)
    );
    this.holder.rotation.set(
      rx + this.recoilPitch * 0.14,
      ry + this.swayX * 0.7,
      rz - this.swayX * 0.5 - this.strafeSmooth * 0.042
    );

    // Dynamic FOV shift from movement and action spikes
    const targetFov = baseFov + 4.0 * speedFrac + 2.2 * Math.min(1, spikeStrength);
    this.fovSmooth += (targetFov - this.fovSmooth) * (1 - Math.exp(-dt * 10));
    if (Math.abs(worldCamera.fov - this.fovSmooth) > 0.01) {
      worldCamera.fov = this.fovSmooth;
      worldCamera.updateProjectionMatrix();
    }

    if (this.shakeIntensity > 0.0005) {
      this.shakePhase += dt * 42;
      this.shakeIntensity *= Math.exp(-dt * 5.2);
    } else {
      this.shakeIntensity = 0;
    }
    const shakePitch = Math.sin(this.shakePhase * 1.13) * this.shakeIntensity;
    return this.camPitchKick + shakePitch;
  }
}
