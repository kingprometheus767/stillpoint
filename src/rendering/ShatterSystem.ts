import * as THREE from 'three';
import type { ShatterKind } from '../engine/EventBus.ts';
import type { PhysicsWorld } from '../engine/Physics.ts';
import { Rng } from '../engine/Rng.ts';
import type { MaterialLibrary } from './ProceduralMaterials.ts';

const POOL_SIZE = 720;
const GRAVITY = 9.8;
const MAX_LIFE = 10.0;

interface Shard {
  active: boolean;
  kind: ShatterKind;
  prevX: number;
  prevY: number;
  prevZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  prevQ: THREE.Quaternion;
  q: THREE.Quaternion;
  wx: number;
  wy: number;
  wz: number;
  scale: number;
  life: number;
  sleeping: boolean;
}

function makeShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.OctahedronGeometry(0.11, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rng = new Rng(42);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const s = 0.65 + rng.next() * 0.7;
    pos.setXYZ(i, x * s * 1.15, y * s * 1.4, z * s * 0.65);
  }
  geo.computeVertexNormals();
  return geo;
}

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _spinAxis = new THREE.Vector3();
const _spinQ = new THREE.Quaternion();
const _euler = new THREE.Euler();

export class ShatterSystem {
  readonly root = new THREE.Group();
  private readonly enemyMesh: THREE.InstancedMesh;
  private readonly challengerMesh: THREE.InstancedMesh;
  private readonly glassMesh: THREE.InstancedMesh;
  private readonly bottleMesh: THREE.InstancedMesh;
  private readonly monitorMesh: THREE.InstancedMesh;
  private readonly shards: Shard[] = [];
  private cursor = 0;
  private activeCount = 0;
  private lastEnemyCount = 0;
  private lastChallengerCount = 0;
  private lastGlassCount = 0;
  private lastBottleCount = 0;
  private lastMonitorCount = 0;
  private readonly geo: THREE.BufferGeometry;

  constructor(mats: MaterialLibrary) {
    this.geo = makeShardGeometry();

    this.enemyMesh = new THREE.InstancedMesh(this.geo, mats.enemyShard, POOL_SIZE);
    this.challengerMesh = new THREE.InstancedMesh(this.geo, mats.challengerShard, POOL_SIZE);
    this.glassMesh = new THREE.InstancedMesh(this.geo, mats.glassShard, POOL_SIZE);
    this.bottleMesh = new THREE.InstancedMesh(this.geo, mats.bottleShard, POOL_SIZE);
    this.monitorMesh = new THREE.InstancedMesh(this.geo, mats.monitorShard, POOL_SIZE);

    _mat4.identity();
    for (const m of [this.enemyMesh, this.challengerMesh, this.glassMesh, this.bottleMesh, this.monitorMesh]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = false;
      m.setMatrixAt(0, _mat4);
      m.count = 0;
      m.visible = false;
      this.root.add(m);
    }

    for (let i = 0; i < POOL_SIZE; i++) {
      this.shards.push({
        active: false,
        kind: 'enemy',
        prevX: 0,
        prevY: 0,
        prevZ: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        prevQ: new THREE.Quaternion(),
        q: new THREE.Quaternion(),
        wx: 0,
        wy: 0,
        wz: 0,
        scale: 1,
        life: 0,
        sleeping: false,
      });
    }
  }

  clear(): void {
    this.cursor = 0;
    this.activeCount = 0;
    for (let i = 0; i < POOL_SIZE; i++) {
      this.shards[i].active = false;
    }
    this.lastEnemyCount = 0;
    this.lastChallengerCount = 0;
    this.lastGlassCount = 0;
    this.lastBottleCount = 0;
    this.lastMonitorCount = 0;
    for (const m of [this.enemyMesh, this.challengerMesh, this.glassMesh, this.bottleMesh, this.monitorMesh]) {
      m.count = 0;
      m.visible = false;
    }
  }

  spawn(
    seed: number,
    ox: number,
    oy: number,
    oz: number,
    ix: number,
    iy: number,
    iz: number,
    kind: ShatterKind
  ): void {
    const rng = new Rng(seed);
    const count =
      kind === 'enemy' || kind === 'challenger'
        ? rng.int(26, 36)
        : kind === 'glass'
          ? rng.int(20, 30)
          : rng.int(14, 22);

    for (let n = 0; n < count; n++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % POOL_SIZE;
      const s = this.shards[idx];
      if (!s.active) this.activeCount++;
      s.active = true;
      s.kind = kind;
      s.sleeping = false;
      s.life = MAX_LIFE;

      let rx = 0;
      let ry = 0;
      let rz = 0;
      if (kind === 'enemy' || kind === 'challenger') {
        rx = rng.range(-0.28, 0.28);
        ry = rng.range(0.15, 1.72);
        rz = rng.range(-0.22, 0.22);
        s.scale = rng.range(0.65, 1.45);
      } else if (kind === 'glass') {
        rx = rng.range(-0.9, 0.9);
        ry = rng.range(-0.6, 0.6);
        rz = rng.range(-0.15, 0.15);
        s.scale = rng.range(0.45, 1.05);
      } else {
        rx = rng.range(-0.14, 0.14);
        ry = rng.range(-0.14, 0.14);
        rz = rng.range(-0.14, 0.14);
        s.scale = rng.range(0.32, 0.72);
      }

      s.x = ox + rx;
      s.y = Math.max(0.08, oy + ry);
      s.z = oz + rz;
      s.prevX = s.x;
      s.prevY = s.y;
      s.prevZ = s.z;

      const momFactor = rng.range(0.35, 1.05);
      s.vx = ix * momFactor + rng.range(-2.6, 2.6);
      s.vy = iy * momFactor + rng.range(0.6, 4.2);
      s.vz = iz * momFactor + rng.range(-2.6, 2.6);

      _euler.set(rng.range(0, Math.PI * 2), rng.range(0, Math.PI * 2), rng.range(0, Math.PI * 2));
      s.q.setFromEuler(_euler);
      s.prevQ.copy(s.q);

      s.wx = rng.range(-12, 12);
      s.wy = rng.range(-12, 12);
      s.wz = rng.range(-12, 12);
    }
  }

  stepWorld(dt: number, physics?: PhysicsWorld): void {
    if (this.activeCount === 0) return;
    for (let i = 0; i < POOL_SIZE; i++) {
      const s = this.shards[i];
      if (!s.active) continue;

      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.activeCount--;
        continue;
      }

      s.prevX = s.x;
      s.prevY = s.y;
      s.prevZ = s.z;
      s.prevQ.copy(s.q);

      if (s.sleeping) continue;

      s.vy -= GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      const floorY = physics ? physics.groundHeight(s.x, s.z, s.y, 0.25, 0.08) + 0.05 : 0.05;
      if (s.y <= floorY) {
        s.y = floorY;
        if (s.vy < -0.5) {
          s.vy = -s.vy * 0.35;
          s.vx *= 0.68;
          s.vz *= 0.68;
          s.wx *= 0.65;
          s.wy *= 0.65;
          s.wz *= 0.65;
        } else {
          s.vy = 0;
          const fDrag = Math.exp(-dt * 40);
          s.vx *= fDrag;
          s.vz *= fDrag;
          if (Math.hypot(s.vx, s.vz) < 0.12) {
            s.sleeping = true;
            s.wx = s.wy = s.wz = 0;
          }
        }
      }

      const wLen = Math.hypot(s.wx, s.wy, s.wz);
      if (wLen > 0.02) {
        _spinAxis.set(s.wx / wLen, s.wy / wLen, s.wz / wLen);
        _spinQ.setFromAxisAngle(_spinAxis, wLen * dt);
        s.q.premultiply(_spinQ).normalize();
      }
    }
  }

  updateMatrices(worldAlpha: number): void {
    if (
      this.activeCount === 0 &&
      this.lastEnemyCount === 0 &&
      this.lastChallengerCount === 0 &&
      this.lastGlassCount === 0 &&
      this.lastBottleCount === 0 &&
      this.lastMonitorCount === 0
    ) {
      return;
    }

    let ec = 0;
    let cc = 0;
    let gc = 0;
    let bc = 0;
    let mc = 0;

    for (let i = 0; i < POOL_SIZE; i++) {
      const s = this.shards[i];
      if (!s.active) continue;

      const fadeScale = s.life < 1.2 ? Math.max(0.01, s.life / 1.2) : 1.0;
      const sc = s.scale * fadeScale;
      _pos.set(
        s.prevX + (s.x - s.prevX) * worldAlpha,
        s.prevY + (s.y - s.prevY) * worldAlpha,
        s.prevZ + (s.z - s.prevZ) * worldAlpha
      );
      _quat.slerpQuaternions(s.prevQ, s.q, worldAlpha);
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);

      if (s.kind === 'enemy') {
        this.enemyMesh.setMatrixAt(ec++, _mat4);
      } else if (s.kind === 'challenger') {
        this.challengerMesh.setMatrixAt(cc++, _mat4);
      } else if (s.kind === 'glass') {
        this.glassMesh.setMatrixAt(gc++, _mat4);
      } else if (s.kind === 'bottle') {
        this.bottleMesh.setMatrixAt(bc++, _mat4);
      } else {
        this.monitorMesh.setMatrixAt(mc++, _mat4);
      }
    }

    const flush = (m: THREE.InstancedMesh, count: number, prev: number) => {
      m.count = count;
      m.visible = count > 0;
      if (count > 0 || prev > 0) {
        m.instanceMatrix.needsUpdate = true;
      }
    };

    flush(this.enemyMesh, ec, this.lastEnemyCount);
    flush(this.challengerMesh, cc, this.lastChallengerCount);
    flush(this.glassMesh, gc, this.lastGlassCount);
    flush(this.bottleMesh, bc, this.lastBottleCount);
    flush(this.monitorMesh, mc, this.lastMonitorCount);

    this.lastEnemyCount = ec;
    this.lastChallengerCount = cc;
    this.lastGlassCount = gc;
    this.lastBottleCount = bc;
    this.lastMonitorCount = mc;
  }

  /** Temporarily toggle instanced shard meshes visible so shaders compile during level load */
  setPrewarm(active: boolean): void {
    for (const m of [this.enemyMesh, this.challengerMesh, this.glassMesh, this.bottleMesh, this.monitorMesh]) {
      m.count = active ? 1 : 0;
      m.visible = active;
    }
  }

  dispose(): void {
    this.geo.dispose();
  }
}
