import { FIXED_DT, MAX_FRAME_DT, MAX_STEPS_PER_FRAME } from '../config.ts';

/**
 * Exact frame-synchronized sub-stepping: advances both player physics and
 * slow-motion world entities to the exact VSync timestamp every frame
 * (zero 3Hz quantization, zero 120/144Hz beat judder, zero 1-tick lag),
 * while capping each sub-step at <= FIXED_DT (1/120s) to prevent tunneling.
 */
export class FixedStepLoop {
  realAlpha = 1;
  worldAlpha = 1;
  worldTime = 0;
  realTime = 0;

  reset(): void {
    this.realAlpha = 1;
    this.worldAlpha = 1;
    this.worldTime = 0;
    this.realTime = 0;
  }

  advance(
    rawDt: number,
    timeScale: number,
    stepReal: (dt: number) => void,
    stepWorld: (dt: number) => void
  ): { realSteps: number; worldSteps: number } {
    const dt = Math.min(Math.max(rawDt, 0.0001), MAX_FRAME_DT);
    this.realTime += dt;

    const realSteps = Math.max(1, Math.min(MAX_STEPS_PER_FRAME, Math.ceil(dt / FIXED_DT)));
    const subRealDt = dt / realSteps;
    for (let i = 0; i < realSteps; i++) {
      stepReal(subRealDt);
    }
    this.realAlpha = 1;

    const worldDtTotal = dt * timeScale;
    let worldSteps = 0;
    if (worldDtTotal > 1e-7) {
      worldSteps = Math.max(1, Math.min(MAX_STEPS_PER_FRAME, Math.ceil(worldDtTotal / FIXED_DT)));
      const subWorldDt = worldDtTotal / worldSteps;
      for (let i = 0; i < worldSteps; i++) {
        stepWorld(subWorldDt);
        this.worldTime += subWorldDt;
      }
    }
    this.worldAlpha = 1;

    return { realSteps, worldSteps };
  }
}
