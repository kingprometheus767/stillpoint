import { Vector3 } from 'three';
import type { Role, WeaponType } from '../levels/types.ts';

export interface AgentRoleView {
  id: number;
  alive: boolean;
  weapon: WeaponType | null;
  pos: Vector3;
  role: Role;
  roleLockedUntil: number;
  flankSide: -1 | 1;
}

export class TacticalDirector {
  readonly lastKnownPos = new Vector3();
  readonly lastKnownVel = new Vector3();
  lastSeenTime = -100;
  squadAlerted = false;

  readonly coverClaims = new Map<number, number>(); // nodeId -> agentId
  readonly weaponClaims = new Map<number, number>(); // itemId -> agentId
  private readonly fireTokens = new Map<number, number>(); // agentId -> releaseTime
  private readonly tokenCooldowns = new Map<number, number>(); // agentId -> nextAllowedTime
  maxFireTokens = 2;
  private nextRoleAssign = 0;

  reset(maxFireTokens = 2): void {
    this.lastKnownPos.set(0, 1.6, 0);
    this.lastKnownVel.set(0, 0, 0);
    this.lastSeenTime = -100;
    this.squadAlerted = false;
    this.coverClaims.clear();
    this.weaponClaims.clear();
    this.fireTokens.clear();
    this.tokenCooldowns.clear();
    this.maxFireTokens = maxFireTokens;
    this.nextRoleAssign = 0;
  }

  reportSighting(pos: Vector3, vel: Vector3, worldTime: number): void {
    this.lastKnownPos.copy(pos);
    this.lastKnownVel.copy(vel);
    this.lastSeenTime = worldTime;
    this.squadAlerted = true;
  }

  claimCover(agentId: number, nodeId: number): void {
    // Release old claim
    for (const [k, v] of this.coverClaims) {
      if (v === agentId) this.coverClaims.delete(k);
    }
    this.coverClaims.set(nodeId, agentId);
  }

  releaseCover(agentId: number): void {
    for (const [k, v] of this.coverClaims) {
      if (v === agentId) this.coverClaims.delete(k);
    }
  }

  claimWeapon(agentId: number, itemId: number): void {
    for (const [k, v] of this.weaponClaims) {
      if (v === agentId) this.weaponClaims.delete(k);
    }
    this.weaponClaims.set(itemId, agentId);
  }

  releaseWeapon(agentId: number): void {
    for (const [k, v] of this.weaponClaims) {
      if (v === agentId) this.weaponClaims.delete(k);
    }
  }

  hasFireToken(agentId: number, worldTime: number): boolean {
    const exp = this.fireTokens.get(agentId);
    return exp !== undefined && exp > worldTime;
  }

  requestFireToken(agentId: number, worldTime: number, holdDuration: number): boolean {
    this.pruneTokens(worldTime);
    if (this.fireTokens.has(agentId)) return true;
    const cd = this.tokenCooldowns.get(agentId) ?? 0;
    if (worldTime < cd) return false;
    if (this.fireTokens.size >= this.maxFireTokens) return false;
    this.fireTokens.set(agentId, worldTime + holdDuration);
    return true;
  }

  releaseFireToken(agentId: number, worldTime: number, cooldown = 0.35): void {
    if (this.fireTokens.delete(agentId)) {
      this.tokenCooldowns.set(agentId, worldTime + cooldown);
    }
  }

  private pruneTokens(worldTime: number): void {
    for (const [id, exp] of this.fireTokens) {
      if (exp <= worldTime) {
        this.fireTokens.delete(id);
        this.tokenCooldowns.set(id, worldTime + 0.3);
      }
    }
  }

  onAgentKilled(agentId: number): void {
    this.releaseCover(agentId);
    this.releaseWeapon(agentId);
    this.fireTokens.delete(agentId);
    this.tokenCooldowns.delete(agentId);
  }

  update(worldTime: number, playerPos: Vector3, playerFwd: Vector3, agents: AgentRoleView[]): void {
    this.pruneTokens(worldTime);
    if (worldTime < this.nextRoleAssign) return;
    this.nextRoleAssign = worldTime + 0.5;

    const living = agents.filter((a) => a.alive);
    if (living.length === 0) return;

    const armed = living.filter((a) => a.weapon !== null && a.weapon !== 'katana');
    const chosenRoles = new Map<number, Role>();

    // Shotgun, katana, and unarmed default to Pressurer
    for (const a of living) {
      if (a.weapon === null || a.weapon === 'katana' || a.weapon === 'shotgun') {
        chosenRoles.set(a.id, 'pressurer');
      }
    }

    // Score armed rifle/pistol/RPG units for suppressor vs flanker
    const candidates = armed.filter((a) => a.weapon !== 'shotgun');
    if (candidates.length > 0) {
      // At least 1 suppressor (prefer RPG, elevated, farther, or AK-47/SMG)
      let bestSup = candidates[0];
      let bestSupScore = -Infinity;
      for (const a of candidates) {
        const dist = Math.hypot(a.pos.x - playerPos.x, a.pos.z - playerPos.z);
        const wBonus = a.weapon === 'rpg' ? 6 : a.weapon === 'ak47' ? 3.5 : a.weapon === 'smg' ? 3 : 0;
        const s = dist * 0.6 + a.pos.y * 4.5 + wBonus;
        if (s > bestSupScore) {
          bestSupScore = s;
          bestSup = a;
        }
      }
      chosenRoles.set(bestSup.id, 'suppressor');

      // Assign flankers (~1/3 of living), never giving RPG to close flankers
      const rest = candidates.filter((a) => a.id !== bestSup.id);
      const flankTarget = Math.max(1, Math.round(living.length / 3));
      const pfX = playerFwd.x;
      const pfZ = playerFwd.z;
      const pfL = Math.hypot(pfX, pfZ) || 1;
      rest.sort((a, b) => {
        if (a.weapon === 'rpg' && b.weapon !== 'rpg') return 1;
        if (b.weapon === 'rpg' && a.weapon !== 'rpg') return -1;
        const da = Math.hypot(a.pos.x - playerPos.x, a.pos.z - playerPos.z) || 1;
        const db = Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z) || 1;
        const dotA = ((a.pos.x - playerPos.x) * (pfX / pfL) + (a.pos.z - playerPos.z) * (pfZ / pfL)) / da;
        const dotB = ((b.pos.x - playerPos.x) * (pfX / pfL) + (b.pos.z - playerPos.z) * (pfZ / pfL)) / db;
        return Math.abs(dotA) - Math.abs(dotB);
      });

      let assignedFlank = 0;
      let nextSide: -1 | 1 = -1;
      for (const a of rest) {
        if (assignedFlank < flankTarget && a.weapon !== 'rpg') {
          chosenRoles.set(a.id, 'flanker');
          // Coordinated left/right pincer split
          a.flankSide = nextSide;
          nextSide = nextSide === -1 ? 1 : -1;
          assignedFlank++;
        } else {
          chosenRoles.set(a.id, 'suppressor');
        }
      }
    }

    // Apply respecting role stickiness
    for (const a of living) {
      const next = chosenRoles.get(a.id) ?? 'pressurer';
      if (a.role !== next && (worldTime >= a.roleLockedUntil || a.weapon === null || a.weapon === 'katana')) {
        a.role = next;
        a.roleLockedUntil = worldTime + 3.0;
      }
    }

    // Safety invariant: never all same role when >= 3 alive
    if (living.length >= 3) {
      const unique = new Set(living.map((a) => a.role));
      if (unique.size === 1) {
        const pick = living[living.length - 1];
        pick.role = pick.role === 'pressurer' ? 'flanker' : 'pressurer';
        pick.roleLockedUntil = worldTime + 3.0;
      }
    }
  }
}
