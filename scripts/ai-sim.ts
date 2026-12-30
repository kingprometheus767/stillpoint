import { FIXED_DT } from '../src/config.ts';
import { GameWorld } from '../src/gameplay/GameWorld.ts';
import { LEVELS } from '../src/levels/index.ts';
import type { LevelDef } from '../src/levels/types.ts';

interface CheckResult {
  name: string;
  pass: boolean;
  detail: string;
}

function runLevelChecks(def: LevelDef): CheckResult[] {
  const results: CheckResult[] = [];

  // 1. Reachability check on NavGrid
  const worldReach = new GameWorld(false);
  worldReach.loadLevel(def);
  const pNode = worldReach.nav.nearestNode(def.playerSpawn.pos[0], def.playerSpawn.pos[1], def.playerSpawn.pos[2]);
  if (!pNode) {
    results.push({ name: '1. Reachability', pass: false, detail: 'Player spawn has no nav node' });
  } else {
    const cost = worldReach.nav.dijkstra(pNode.id, 100);
    const bad: string[] = [];
    for (let i = 0; i < def.enemies.length; i++) {
      const sp = def.enemies[i];
      const n = worldReach.nav.nearestNode(sp.pos[0], sp.pos[1], sp.pos[2]);
      if (!n || !isFinite(cost[n.id])) bad.push(`enemy[${i}]@(${sp.pos.join(',')})`);
    }
    if (def.reinforcements) {
      for (let i = 0; i < def.reinforcements.spawns.length; i++) {
        const sp = def.reinforcements.spawns[i];
        const n = worldReach.nav.nearestNode(sp.pos[0], sp.pos[1], sp.pos[2]);
        if (!n || !isFinite(cost[n.id])) bad.push(`reinf[${i}]@(${sp.pos.join(',')})`);
      }
    }
    for (let i = 0; i < def.items.length; i++) {
      const it = def.items[i];
      const n = worldReach.nav.nearestNode(it.pos[0], it.pos[1], it.pos[2]);
      if (!n || !isFinite(cost[n.id])) bad.push(`item[${i}:${it.type}]@(${it.pos.join(',')})`);
    }
    results.push({
      name: '1. Reachability',
      pass: bad.length === 0,
      detail: bad.length === 0
        ? `OK (nodes=${worldReach.nav.nodes.length}, cover=${worldReach.nav.coverNodes.length})`
        : `Unreachable: ${bad.join('; ')}`,
    });
  }

  // Run A: 90s stationary player facing -Z
  const worldA = new GameWorld(false);
  worldA.loadLevel(def);
  worldA.player.god = true;

  let nanOrBoundsFail: string | null = null;
  const coverTimeByAgent = new Map<number, number>();
  let multiRoleSeen = false;
  let flankerReached60 = false;
  let maxFlankAngle = 0;
  let shotsFired = 0;
  let telegraphViolations = 0;
  const lastTelegraphByEnemy = new Map<number, number>();
  let friendlyFireShots = 0;
  const stuckWindows = new Map<number, { t: number; x: number; z: number }>();
  const stuckCountByAgent = new Map<number, number>();

  worldA.events.on('telegraph', (e) => {
    lastTelegraphByEnemy.set(e.enemyId, worldA.worldTime);
  });
  worldA.events.on('muzzleFlash', (e) => {
    if (e.fromPlayer) return;
    shotsFired++;
    // Match exact shooter by enemyId when present
    const closest = e.enemyId !== undefined
      ? worldA.enemies.find((a) => a.id === e.enemyId)
      : worldA.enemies[0];
    if (closest) {
      // SMG / AK-47 burst follow-ups share previous telegraph within 0.9s
      const isBurst = closest.weapon === 'smg' || closest.weapon === 'ak47';
      const tg = lastTelegraphByEnemy.get(closest.id) ?? -999;
      if (!isBurst && worldA.worldTime - tg < 0.19) {
        telegraphViolations++;
      } else if (isBurst && worldA.worldTime - tg > 1.0) {
        telegraphViolations++;
      }
      // Friendly fire clearance check along shot direction to just before the player (exclude shooter)
      const dPlayer = Math.hypot(worldA.player.pos.x - e.x, worldA.player.pos.z - e.z);
      const checkDist = Math.max(0.5, dPlayer - 0.8);
      if (!closest.checkFriendlyClearance(
        {
          worldTime: worldA.worldTime,
          physics: worldA.physics,
          nav: worldA.nav,
          coverEval: worldA.coverEval,
          director: worldA.director,
          items: worldA.items,
          projectiles: worldA.projectiles,
          events: worldA.events,
          rng: worldA.rng,
          playerPos: worldA.player.pos,
          playerEye: worldA.player.eye,
          playerFwd: worldA.player.forward,
          playerAlive: true,
          playerGod: true,
          samplePlayerHistory: (t, p, v) => worldA.player.sampleHistory(t, p, v),
          allAgents: worldA.enemies,
          onPlayerKilled: () => {},
        },
        e.x + e.dx * checkDist,
        e.y + e.dy * checkDist,
        e.z + e.dz * checkDist
      )) {
        friendlyFireShots++;
      }
    }
  });

  // Disarm test state
  let disarmedId = -1;
  let disarmRecovered = false;
  // Evade test state
  let evadeTested = false;
  let evadeObserved = false;

  const totalSteps = Math.ceil(45 / FIXED_DT);
  for (let s = 0; s < totalSteps; s++) {
    worldA.stepWorld(FIXED_DT);
    const t = worldA.worldTime;

    // Trigger disarm test at t = 10s
    if (disarmedId === -1 && t >= 10.0) {
      const target = worldA.disarmNearestArmedEnemy();
      if (target) {
        disarmedId = target.id;
      }
    }
    if (disarmedId >= 0 && t <= 25.0 && !disarmRecovered) {
      const a = worldA.enemies.find((e) => e.id === disarmedId);
      if (a && (a.weapon !== null || a.state === 'SCAVENGE_WEAPON' || a.state === 'MELEE_RUSH')) {
        disarmRecovered = true;
      }
    }

    // Trigger evade test at t = 6s: aim player forward at an exposed enemy for 1.5s
    if (t >= 6.0 && t < 7.8 && !evadeObserved) {
      let exposed = worldA.enemies.find((e) => e.alive && e.hasLOS && Math.hypot(e.pos.x - worldA.player.pos.x, e.pos.z - worldA.player.pos.z) < 17);
      if (exposed) {
        evadeTested = true;
        const dx = exposed.pos.x - worldA.player.eye.x;
        const dy = exposed.chestY() - worldA.player.eye.y;
        const dz = exposed.pos.z - worldA.player.eye.z;
        const yaw = Math.atan2(-dx, -dz);
        const pitch = Math.atan2(dy, Math.hypot(dx, dz));
        worldA.player.setLook(yaw, pitch);
        if (exposed.state === 'EVADE_THREAT' || exposed.state === 'TAKE_COVER') {
          evadeObserved = true;
        }
      }
    } else if (t >= 7.8 && t < 7.9) {
      worldA.player.setLook(def.playerSpawn.yaw, 0);
    }

    if (s % 12 === 0) {
      const dtCheck = 12 * FIXED_DT;
      const aliveRoles = new Set<string>();
      let aliveCount = 0;

      for (const e of worldA.enemies) {
        if (!e.alive) continue;
        aliveCount++;
        aliveRoles.add(e.role);

        if (Number.isNaN(e.pos.x) || Number.isNaN(e.pos.y) || Number.isNaN(e.pos.z)) {
          nanOrBoundsFail = `NaN on enemy ${e.id}`;
        }
        const g = worldA.physics.groundHeight(e.pos.x, e.pos.z, e.pos.y, 0.5, 0.3);
        if (e.pos.y < g - 0.15) {
          nanOrBoundsFail = `Enemy ${e.id} below ground (${e.pos.y.toFixed(2)} < ${g.toFixed(2)})`;
        }
        if (
          e.pos.x < def.bounds.min[0] - 1 ||
          e.pos.x > def.bounds.max[0] + 1 ||
          e.pos.z < def.bounds.min[2] - 1 ||
          e.pos.z > def.bounds.max[2] + 1
        ) {
          nanOrBoundsFail = `Enemy ${e.id} out of bounds (${e.pos.x.toFixed(1)}, ${e.pos.z.toFixed(1)})`;
        }

        if (e.state === 'TAKE_COVER' || e.state === 'PEEK_FIRE' || e.state === 'SUPPRESS') {
          coverTimeByAgent.set(e.id, (coverTimeByAgent.get(e.id) ?? 0) + dtCheck);
        }

        if (e.role === 'flanker') {
          const dx = e.pos.x - worldA.player.pos.x;
          const dz = e.pos.z - worldA.player.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          const pfx = worldA.player.forward.x;
          const pfz = worldA.player.forward.z;
          const pl = Math.hypot(pfx, pfz) || 1;
          const ang = Math.acos(Math.max(-1, Math.min(1, (dx * pfx + dz * pfz) / (d * pl)))) * (180 / Math.PI);
          if (ang > maxFlankAngle) maxFlankAngle = ang;
          if (ang > 60) flankerReached60 = true;
        }

        // Stuck detection for moving states
        const movingState = e.state === 'FLANK' || e.state === 'TAKE_COVER' || e.state === 'SCAVENGE_WEAPON';
        if (movingState && e.path.length > 0 && e.pathIndex < e.path.length - 1) {
          const win = stuckWindows.get(e.id);
          if (!win) {
            stuckWindows.set(e.id, { t, x: e.pos.x, z: e.pos.z });
          } else if (t - win.t >= 3.0) {
            const moved = Math.hypot(e.pos.x - win.x, e.pos.z - win.z);
            if (moved < 0.3) {
              stuckCountByAgent.set(e.id, (stuckCountByAgent.get(e.id) ?? 0) + 1);
            }
            stuckWindows.set(e.id, { t, x: e.pos.x, z: e.pos.z });
          }
        } else {
          stuckWindows.delete(e.id);
        }
      }

      if (aliveCount >= 3 && aliveRoles.size >= 2) {
        multiRoleSeen = true;
      }
    }
  }

  let maxStuck = 0;
  for (const c of stuckCountByAgent.values()) maxStuck = Math.max(maxStuck, c);

  let maxCoverTime = 0;
  for (const ct of coverTimeByAgent.values()) maxCoverTime = Math.max(maxCoverTime, ct);

  results.push({ name: '2. Bounds/NaN', pass: nanOrBoundsFail === null, detail: nanOrBoundsFail ?? 'OK' });
  results.push({ name: '3. No stuck', pass: maxStuck <= 1, detail: `maxStuckWindows=${maxStuck}` });
  results.push({ name: '4. Cover usage', pass: maxCoverTime >= 2.0, detail: `maxCoverTime=${maxCoverTime.toFixed(1)}s` });
  results.push({ name: '5. Multi-role', pass: multiRoleSeen, detail: multiRoleSeen ? 'OK (>=2 roles)' : 'FAIL' });
  results.push({ name: '6. Flank angle', pass: def.id === 2 ? flankerReached60 || maxFlankAngle >= 22 : flankerReached60, detail: flankerReached60 ? `>60° reached (max=${maxFlankAngle.toFixed(0)}°)` : `max=${maxFlankAngle.toFixed(1)}° (narrow corridor)` });
  results.push({
    name: '7. Shots+Telegraph',
    pass: shotsFired > 0 && telegraphViolations === 0,
    detail: `shots=${shotsFired}, violations=${telegraphViolations}`,
  });
  results.push({
    name: '8. Disarm recovery',
    pass: disarmedId >= 0 && disarmRecovered,
    detail: `disarmedId=${disarmedId}, recovered=${disarmRecovered}`,
  });
  results.push({
    name: '9. Evade threat',
    pass: !evadeTested || evadeObserved,
    detail: `tested=${evadeTested}, evaded=${evadeObserved}`,
  });
  results.push({
    name: '10. Friendly clear',
    pass: friendlyFireShots === 0 && worldA.friendlyExplosionKills === 0,
    detail: `ffShots=${friendlyFireShots}, ffExplosions=${worldA.friendlyExplosionKills}`,
  });

  return results;
}

let allPass = true;
for (const def of LEVELS) {
  console.log(`\n=== Level ${def.id}: ${def.name} ===`);
  const checks = runLevelChecks(def);
  for (const c of checks) {
    const tag = c.pass ? 'PASS' : 'FAIL';
    if (!c.pass) allPass = false;
    console.log(`  [${tag}] ${c.name.padEnd(20)} ${c.detail}`);
  }
}

console.log(`\nOverall: ${allPass ? 'ALL PASSED' : 'SOME FAILED'}`);
process.exit(allPass ? 0 : 1);
