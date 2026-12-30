import type { Vector3 } from 'three';
import type { PhysicsWorld } from '../engine/Physics.ts';
import type { Role, WeaponType } from '../levels/types.ts';
import type { NavGrid, NavNode } from './NavGrid.ts';

export interface CoverContext {
  agentId: number;
  threatEye: Vector3;
  playerFwdXZ: { x: number; z: number };
  role: Role;
  flankSide?: -1 | 1;
  weapon?: WeaponType | null;
  costField: Float32Array;
  claims: Map<number, number>; // nodeId -> agentId
  otherPositions: { id: number; x: number; y: number; z: number }[];
  blacklist?: Map<number, number>;
  worldTime: number;
}

export interface CoverChoice {
  node: NavNode;
  score: number;
  peekX: number;
  peekY: number;
  peekZ: number;
  hasPeekLOS: boolean;
}

export class CoverEvaluator {
  findBestCover(nav: NavGrid, physics: PhysicsWorld, ctx: CoverContext): CoverChoice | null {
    const candidates: { node: NavNode; preScore: number; dist: number; pathCost: number }[] = [];

    const band =
      ctx.weapon === 'rpg'
        ? { min: 10, max: 26, ideal: 16 }
        : ctx.role === 'suppressor'
          ? { min: 9, max: 24, ideal: 15 }
          : ctx.role === 'flanker'
            ? { min: 5.5, max: 16, ideal: 10.5 }
            : { min: 3.0, max: 9.5, ideal: 6.0 };

    for (let i = 0; i < nav.coverNodes.length; i++) {
      const n = nav.coverNodes[i];
      const pathCost = ctx.costField[n.id];
      if (!isFinite(pathCost)) continue;

      if (ctx.blacklist) {
        const until = ctx.blacklist.get(n.id);
        if (until !== undefined && until > ctx.worldTime) continue;
      }

      // Skip nodes claimed by another agent
      const owner = ctx.claims.get(n.id);
      if (owner !== undefined && owner !== ctx.agentId) continue;

      const dx = n.x - ctx.threatEye.x;
      const dz = n.z - ctx.threatEye.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2 || dist > 32) continue;

      // Distance band scoring
      let score = 0.5;
      if (dist >= band.min && dist <= band.max) {
        score += 0.45 - Math.abs(dist - band.ideal) / (band.max - band.min + 1) * 0.2;
      } else {
        score -= Math.min(0.45, Math.abs(dist - band.ideal) * 0.04);
      }

      // Cover orientation should face roughly toward threat
      const toThreatLen = Math.hypot(-dx, -dz) || 1;
      const dotThreat = (n.coverDirX * -dx + n.coverDirZ * -dz) / toThreatLen;
      if (dotThreat < 0.15) continue;
      score += dotThreat * 0.35;

      // Flank angle + coordinated left/right pincer side bonus for flankers
      const flLen = dist || 1;
      const fwdDot = (dx * ctx.playerFwdXZ.x + dz * ctx.playerFwdXZ.z) / flLen;
      const flankAngleDeg = Math.acos(Math.max(-1, Math.min(1, fwdDot))) * (180 / Math.PI);
      if (ctx.role === 'flanker') {
        if (flankAngleDeg > 75) score += 0.55 + (flankAngleDeg - 75) * 0.004;
        else if (flankAngleDeg < 45) score -= 0.35;
        if (ctx.flankSide !== undefined) {
          const cross = ctx.playerFwdXZ.x * dz - ctx.playerFwdXZ.z * dx;
          if (Math.sign(cross) === ctx.flankSide) score += 0.32;
        }
      } else if (ctx.role === 'pressurer') {
        score += (1 - dist / 30) * 0.2;
      }

      // Elevation advantage for suppressors
      if (ctx.role === 'suppressor' && n.y > ctx.threatEye.y) {
        score += 0.35;
      }

      // Path cost penalty
      score -= Math.min(0.65, pathCost * 0.025);

      // Anti-clump penalty
      for (let j = 0; j < ctx.otherPositions.length; j++) {
        const o = ctx.otherPositions[j];
        if (o.id === ctx.agentId) continue;
        const od = Math.hypot(n.x - o.x, n.z - o.z);
        if (od < 3.2) {
          score -= (3.2 - od) * 0.25;
        }
      }

      candidates.push({ node: n, preScore: score, dist, pathCost });
    }

    candidates.sort((a, b) => b.preScore - a.preScore);

    const checkLimit = Math.min(candidates.length, 40);
    let best: CoverChoice | null = null;

    for (let i = 0; i < checkLimit; i++) {
      const c = candidates[i];
      const n = c.node;
      const crouchY = n.y + (n.coverType === 'half' ? 0.92 : 1.52);

      // Must actually block bullets from threat eye
      const exposed = physics.hasLOS(ctx.threatEye.x, ctx.threatEye.y, ctx.threatEye.z, n.x, crouchY, n.z, false);
      if (exposed) continue;

      let peekX = n.x;
      let peekY = n.y + 1.52;
      let peekZ = n.z;
      if (n.coverType === 'corner') {
        peekX = n.x + n.peekSideX * 0.65;
        peekZ = n.z + n.peekSideZ * 0.65;
      }
      const hasPeekLOS = physics.hasLOS(peekX, peekY, peekZ, ctx.threatEye.x, ctx.threatEye.y, ctx.threatEye.z, true);
      let finalScore = c.preScore;
      if (hasPeekLOS) {
        finalScore += 0.35;
      } else if (ctx.role === 'suppressor') {
        finalScore -= 0.25;
      }

      if (!best || finalScore > best.score) {
        best = { node: n, score: finalScore, peekX, peekY, peekZ, hasPeekLOS };
      }
    }

    return best;
  }
}
