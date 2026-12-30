import * as THREE from 'three';
import { FIXED_DT } from '../config.ts';
import type { ReplayEvent, ReplayFrame } from '../engine/ReplayRecorder.ts';
import { POSE_PARAM_COUNT } from '../engine/ReplayRecorder.ts';
import type { BulletTrails } from './BulletTrails.ts';
import type { EffectsSystem } from './Effects.ts';
import type { EnemyView } from './EnemyView.ts';
import type { LevelBuilder } from './LevelBuilder.ts';
import type { ShatterSystem } from './ShatterSystem.ts';

const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _poseInterp = new Float32Array(POSE_PARAM_COUNT);

export class ReplayView {
  active = false;
  finished = false;
  private frames: ReplayFrame[] = [];
  private events: ReplayEvent[] = [];
  private cursorTime = 0;
  private eventIndex = 0;
  private wordTimer = 0;
  private wordHigh = false;
  private activeBulletIds = new Set<number>();
  private readonly seenEnemies = new Set<number>();
  private readonly currentFrameIds = new Set<number>();

  private readonly onWord: (word: string, high: boolean) => void;

  constructor(onWord: (word: string, high: boolean) => void) {
    this.onWord = onWord;
  }

  start(
    frames: ReplayFrame[],
    events: ReplayEvent[],
    shatter: ShatterSystem,
    trails: BulletTrails,
    effects: EffectsSystem,
    levelBuilder: LevelBuilder
  ): void {
    this.frames = frames;
    this.events = events;
    this.cursorTime = 0;
    this.eventIndex = 0;
    this.wordTimer = 0;
    this.wordHigh = true;
    this.activeBulletIds.clear();
    this.finished = false;
    this.active = frames.length > 1;

    shatter.clear();
    trails.clear();
    effects.clear();
    levelBuilder.resetAllGlass();
    levelBuilder.resetAllHazards();
    levelBuilder.updateMovers(0);

    if (this.active) {
      this.onWord('STILL', true);
    }
  }

  stop(): void {
    this.active = false;
    this.finished = false;
  }

  step(
    dtReal: number,
    camera: THREE.PerspectiveCamera,
    enemyViews: Map<number, EnemyView>,
    itemViews: Map<number, THREE.Object3D>,
    shatter: ShatterSystem,
    trails: BulletTrails,
    effects: EffectsSystem,
    levelBuilder: LevelBuilder
  ): void {
    if (!this.active) return;

    const totalDur = this.frames[this.frames.length - 1].time;
    this.cursorTime += dtReal; // 100% real-time playback speed!

    this.wordTimer += dtReal;
    if (this.wordTimer >= 0.55) {
      this.wordTimer = 0;
      this.wordHigh = !this.wordHigh;
      this.onWord(this.wordHigh ? 'STILL' : 'POINT', this.wordHigh);
    }

    // Fire recorded events up to cursorTime
    while (this.eventIndex < this.events.length && this.events[this.eventIndex].time <= this.cursorTime) {
      const ev = this.events[this.eventIndex++];
      if (ev.type === 'shatter') {
        shatter.spawn(ev.seed, ev.ox, ev.oy, ev.oz, ev.ix, ev.iy, ev.iz, ev.kind);
      } else if (ev.type === 'glass') {
        levelBuilder.setGlassVisible(ev.id, false);
      } else if (ev.type === 'hazard') {
        levelBuilder.setHazardVisible(ev.id, false);
      } else if (ev.type === 'muzzle') {
        effects.spawnMuzzleFlash(ev.x, ev.y, ev.z, 1.0);
      } else if (ev.type === 'telegraph') {
        effects.spawnTelegraph(-100, ev.mx, ev.my, ev.mz, ev.tx, ev.ty, ev.tz, ev.duration);
      } else if (ev.type === 'explosion') {
        effects.spawnExplosion(ev.x, ev.y, ev.z, ev.radius);
        shatter.spawn(ev.seed, ev.x, ev.y, ev.z, 0, 5.5, 0, 'monitor');
      }
    }

    // Step shatter shards with exact frame-synchronized sub-steps
    const shardSteps = Math.max(1, Math.min(10, Math.ceil(dtReal / FIXED_DT)));
    const subShardDt = dtReal / shardSteps;
    for (let i = 0; i < shardSteps; i++) {
      shatter.stepWorld(subShardDt);
    }
    shatter.updateMatrices(1);

    const t = Math.min(totalDur, this.cursorTime);
    let idx = 0;
    while (idx < this.frames.length - 2 && this.frames[idx + 1].time < t) {
      idx++;
    }
    const fa = this.frames[idx];
    const fb = this.frames[Math.min(this.frames.length - 1, idx + 1)];
    const span = Math.max(1e-5, fb.time - fa.time);
    const alpha = Math.max(0, Math.min(1, (t - fa.time) / span));

    // Interpolate player camera
    camera.position.set(
      fa.px + (fb.px - fa.px) * alpha,
      fa.py + (fb.py - fa.py) * alpha,
      fa.pz + (fb.pz - fa.pz) * alpha
    );
    _qa.set(fa.pqx, fa.pqy, fa.pqz, fa.pqw);
    _qb.set(fb.pqx, fb.pqy, fb.pqz, fb.pqw);
    camera.quaternion.slerpQuaternions(_qa, _qb, alpha);

    // Sync enemy views
    this.seenEnemies.clear();
    for (let i = 0; i < fa.enemies.length; i++) {
      const ea = fa.enemies[i];
      const eb = fb.enemies.find((x) => x.id === ea.id) ?? ea;
      const view = enemyViews.get(ea.id);
      if (!view) continue;
      this.seenEnemies.add(ea.id);
      view.root.visible = ea.alive;
      if (!ea.alive) continue;
      view.root.position.set(
        ea.x + (eb.x - ea.x) * alpha,
        ea.y + (eb.y - ea.y) * alpha,
        ea.z + (eb.z - ea.z) * alpha
      );
      let dYaw = eb.yaw - ea.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      view.root.rotation.y = ea.yaw + dYaw * alpha;
      view.setWeapon(ea.weapon);
      for (let p = 0; p < POSE_PARAM_COUNT; p++) {
        _poseInterp[p] = ea.pose[p] + (eb.pose[p] - ea.pose[p]) * alpha;
      }
      view.applyPose(_poseInterp);
    }
    for (const [id, v] of enemyViews) {
      if (!this.seenEnemies.has(id)) v.root.visible = false;
    }

    // Sync item views
    for (const it of fa.items) {
      const v = itemViews.get(it.id);
      if (!v) continue;
      v.visible = it.visible;
      if (!it.visible) continue;
      const ib = fb.items.find((x) => x.id === it.id) ?? it;
      v.position.set(
        it.x + (ib.x - it.x) * alpha,
        it.y + (ib.y - it.y) * alpha,
        it.z + (ib.z - it.z) * alpha
      );
      _qa.set(it.qx, it.qy, it.qz, it.qw);
      _qb.set(ib.qx, ib.qy, ib.qz, ib.qw);
      v.quaternion.slerpQuaternions(_qa, _qb, alpha);
    }

    // Maintain persistent bullet trail slots across replay frames for silky hanging ribbons
    this.currentFrameIds.clear();
    for (let i = 0; i < fa.bullets.length; i++) {
      const ba = fa.bullets[i];
      this.currentFrameIds.add(ba.id);
      const bb = fb.bullets.find((x) => x.id === ba.id) ?? ba;
      const bx = ba.x + (bb.x - ba.x) * alpha;
      const by = ba.y + (bb.y - ba.y) * alpha;
      const bz = ba.z + (bb.z - ba.z) * alpha;
      if (!this.activeBulletIds.has(ba.id)) {
        this.activeBulletIds.add(ba.id);
        trails.onBulletSpawned(ba.id, bx, by, bz, ba.fromPlayer, ba.isRocket ?? false, ba.style);
      } else {
        trails.recordBulletStep(ba.id, bx, by, bz);
        trails.setBulletRenderPos(ba.id, bx, by, bz);
      }
    }
    for (const id of this.activeBulletIds) {
      if (!this.currentFrameIds.has(id)) {
        this.activeBulletIds.delete(id);
        const prev = fa.bullets.find((x) => x.id === id);
        trails.onBulletRemoved(id, prev?.x ?? 0, prev?.y ?? 0, prev?.z ?? 0);
      }
    }
    trails.stepWorld(dtReal);
    trails.updateGeometry(camera);
    effects.step(dtReal, dtReal, camera);
    levelBuilder.updateMovers(t);

    if (this.cursorTime >= totalDur + 0.6) {
      this.finished = true;
    }
  }
}
