import type { Vector3 } from 'three';
import type { PhysicsWorld } from '../engine/Physics.ts';

export function checkPlayerLOS(
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  enemyYaw: number,
  playerEye: Vector3,
  physics: PhysicsWorld,
  recentlyAlerted: boolean
): boolean {
  const dx = playerEye.x - eyeX;
  const dy = playerEye.y - eyeY;
  const dz = playerEye.z - eyeZ;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 48) return false;

  // Within 5m or alerted: 360 awareness; otherwise 150-degree FOV cone
  if (dist > 5.0 && !recentlyAlerted) {
    const fx = -Math.sin(enemyYaw);
    const fz = -Math.cos(enemyYaw);
    const hDist = Math.hypot(dx, dz) || 1;
    const dot = (dx * fx + dz * fz) / hDist;
    if (dot < Math.cos((75 * Math.PI) / 180)) {
      return false;
    }
  }

  return physics.hasLOS(eyeX, eyeY, eyeZ, playerEye.x, playerEye.y, playerEye.z, true);
}

export function isPlayerAimingAt(
  playerEye: Vector3,
  playerFwd: Vector3,
  targetX: number,
  targetY: number,
  targetZ: number
): boolean {
  const dx = targetX - playerEye.x;
  const dy = targetY - playerEye.y;
  const dz = targetZ - playerEye.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.5 || dist > 20) return false;
  const dot = (dx * playerFwd.x + dy * playerFwd.y + dz * playerFwd.z) / dist;
  const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
  const threshold = Math.max((3 * Math.PI) / 180, Math.atan2(0.55, dist));
  return angle <= threshold;
}
