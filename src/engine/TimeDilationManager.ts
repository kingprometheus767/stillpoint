import { PLAYER, TIME } from '../config.ts';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class TimeDilationManager {
  timeScale: number = TIME.idle;
  target: number = TIME.idle;
  override: number | null = null;
  spikeStrength = 0;

  private velocity = 0;
  private spikeValue = 0;
  private spikeHoldTimer = 0;
  private spikeDecayTimer = 0;
  private smoothedMouseSpeed = 0;

  reset(): void {
    this.timeScale = TIME.idle;
    this.target = TIME.idle;
    this.velocity = 0;
    this.spikeValue = 0;
    this.spikeHoldTimer = 0;
    this.spikeDecayTimer = 0;
    this.spikeStrength = 0;
    this.smoothedMouseSpeed = 0;
  }

  triggerSpike(level: number): void {
    if (level >= this.spikeStrength) {
      this.spikeValue = level;
      this.spikeHoldTimer = TIME.spikeHold;
      this.spikeDecayTimer = TIME.spikeDecay;
    }
  }

  update(dtReal: number, horizSpeed: number, grounded: boolean, mouseSpeedDegPerSec: number): number {
    const dt = Math.min(Math.max(dtReal, 0), 0.1);

    // Exponentially smooth raw mouse angular speed so gentle panning stays silky
    const mouseAlpha = 1 - Math.exp(-dt * 12);
    this.smoothedMouseSpeed += (mouseSpeedDegPerSec - this.smoothedMouseSpeed) * mouseAlpha;
    if (this.smoothedMouseSpeed < 1) this.smoothedMouseSpeed = 0;

    let desired: number = TIME.idle;

    // Gentle mouse look maps to 0.04..0.08
    if (this.smoothedMouseSpeed > 0) {
      const lookScale = Math.max(
        TIME.lookMin,
        Math.min(TIME.lookMax, TIME.lookMin + TIME.lookSpeedFactor * this.smoothedMouseSpeed)
      );
      if (lookScale > desired) desired = lookScale;
    }

    // Horizontal velocity maps smoothly 0.025 -> 1.0
    const speedFrac = Math.min(1, horizSpeed / PLAYER.walkSpeed);
    const moveScale = TIME.idle + (TIME.max - TIME.idle) * smoothstep(0, 1, speedFrac);
    if (moveScale > desired) desired = moveScale;

    // Airborne floor
    if (!grounded && desired < TIME.airborneFloor) {
      desired = TIME.airborneFloor;
    }

    // Action spike hold + linear decay in real time
    if (this.spikeHoldTimer > 0) {
      this.spikeHoldTimer = Math.max(0, this.spikeHoldTimer - dt);
      this.spikeStrength = this.spikeValue;
    } else if (this.spikeDecayTimer > 0) {
      this.spikeDecayTimer = Math.max(0, this.spikeDecayTimer - dt);
      this.spikeStrength = this.spikeValue * smoothstep(0, 1, this.spikeDecayTimer / TIME.spikeDecay);
    } else {
      this.spikeStrength = 0;
      this.spikeValue = 0;
    }

    if (this.spikeStrength > desired) desired = this.spikeStrength;

    if (this.override !== null) {
      desired = Math.max(TIME.idle, Math.min(TIME.max, this.override));
    }

    this.target = desired;

    // Critically damped spring substepped at <= 1/240s
    const omega = desired > this.timeScale ? TIME.omegaRise : TIME.omegaFall;
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / steps;
    let x = this.timeScale;
    let v = this.velocity;
    for (let i = 0; i < steps; i++) {
      const acc = omega * omega * (desired - x) - 2 * omega * v;
      v += acc * h;
      x += v * h;
    }
    if (x < TIME.idle) {
      x = TIME.idle;
      if (v < 0) v = 0;
    } else if (x > TIME.max) {
      x = TIME.max;
      if (v > 0) v = 0;
    }
    this.timeScale = x;
    this.velocity = v;
    return x;
  }
}
