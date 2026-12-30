import * as THREE from 'three';
import type { ProjStyle } from '../levels/types.ts';

const MAX_TRAILS = 128;
const HISTORY_LEN = 24;
const VERTS_PER_TRAIL = HISTORY_LEN * 2;
const FADE_DURATION = 0.6; // world seconds

interface TrailSlot {
  active: boolean;
  bulletId: number;
  fromPlayer: boolean;
  isRocket: boolean;
  style: ProjStyle;
  dying: boolean;
  fadeTimer: number;
  count: number;
  pts: Float32Array; // HISTORY_LEN * 3, index 0 = oldest or ring
  headX: number;
  headY: number;
  headZ: number;
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  posAttr: THREE.BufferAttribute;
  colAttr: THREE.BufferAttribute;
  mat: THREE.MeshBasicMaterial;
  bulletMesh: THREE.Mesh;
}

const _camPos = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _side = new THREE.Vector3();

export class BulletTrails {
  readonly root = new THREE.Group();
  private readonly slots: TrailSlot[] = [];
  private readonly idToSlot = new Map<number, TrailSlot>();
  private readonly bulletGeo = new THREE.SphereGeometry(0.055, 10, 8);
  private readonly enemyColor = new THREE.Color(0xe61224);
  private readonly rocketColor = new THREE.Color(0xff4f0a);
  private readonly railColor = new THREE.Color(0x0ea5e9);
  private readonly revolverColor = new THREE.Color(0xf59e0b);
  private readonly shurikenColor = new THREE.Color(0xdce6f5);
  private readonly playerColor = new THREE.Color(0xff6a00);

  constructor(enemyMat: THREE.MeshBasicMaterial, playerMat: THREE.MeshBasicMaterial) {
    for (let i = 0; i < MAX_TRAILS; i++) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(VERTS_PER_TRAIL * 3);
      const colors = new Float32Array(VERTS_PER_TRAIL * 4);
      const posAttr = new THREE.BufferAttribute(positions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const colAttr = new THREE.BufferAttribute(colors, 4);
      colAttr.setUsage(THREE.DynamicDrawUsage);

      geo.setAttribute('position', posAttr);
      geo.setAttribute('color', colAttr);

      // Triangle strip via indices
      const indices: number[] = [];
      for (let j = 0; j < HISTORY_LEN - 1; j++) {
        const a = j * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      geo.setIndex(indices);
      geo.setDrawRange(0, 0);

      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.root.add(mesh);

      const bulletMesh = new THREE.Mesh(this.bulletGeo, i % 2 === 0 ? enemyMat : playerMat);
      bulletMesh.frustumCulled = false;
      bulletMesh.visible = false;
      this.root.add(bulletMesh);

      this.slots.push({
        active: false,
        bulletId: -1,
        fromPlayer: false,
        isRocket: false,
        style: 'bullet',
        dying: false,
        fadeTimer: 0,
        count: 0,
        pts: new Float32Array(HISTORY_LEN * 3),
        headX: 0,
        headY: 0,
        headZ: 0,
        mesh,
        geo,
        posAttr,
        colAttr,
        mat,
        bulletMesh,
      });
    }
    this.enemyMatRef = enemyMat;
    this.playerMatRef = playerMat;
  }

  private readonly enemyMatRef: THREE.MeshBasicMaterial;
  private readonly playerMatRef: THREE.MeshBasicMaterial;

  clear(): void {
    this.idToSlot.clear();
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      s.active = false;
      s.bulletId = -1;
      s.dying = false;
      s.count = 0;
      s.mesh.visible = false;
      s.bulletMesh.visible = false;
    }
  }

  onBulletSpawned(
    id: number,
    x: number,
    y: number,
    z: number,
    fromPlayer: boolean,
    isRocket = false,
    style?: ProjStyle
  ): void {
    let slot: TrailSlot | null = null;
    for (let i = 0; i < this.slots.length; i++) {
      if (!this.slots[i].active) {
        slot = this.slots[i];
        break;
      }
    }
    if (!slot) return;
    const effStyle: ProjStyle = style ?? (isRocket ? 'rocket' : 'bullet');
    slot.active = true;
    slot.bulletId = id;
    slot.fromPlayer = fromPlayer;
    slot.isRocket = isRocket || effStyle === 'rocket';
    slot.style = effStyle;
    slot.dying = false;
    slot.fadeTimer = effStyle === 'rail' ? FADE_DURATION * 1.4 : FADE_DURATION;
    slot.count = 2;
    slot.pts[0] = x;
    slot.pts[1] = y;
    slot.pts[2] = z;
    slot.pts[3] = x;
    slot.pts[4] = y;
    slot.pts[5] = z;
    slot.headX = x;
    slot.headY = y;
    slot.headZ = z;
    slot.mesh.visible = true;
    slot.bulletMesh.visible = true;
    slot.bulletMesh.material = slot.isRocket ? this.enemyMatRef : fromPlayer ? this.playerMatRef : this.enemyMatRef;
    slot.bulletMesh.scale.set(
      slot.isRocket ? 2.2 : effStyle === 'shuriken' ? 2.2 : effStyle === 'rail' ? 1.4 : effStyle === 'revolver' ? 1.1 : fromPlayer ? 0.65 : 1.0,
      slot.isRocket ? 2.2 : effStyle === 'shuriken' ? 0.28 : effStyle === 'rail' ? 1.4 : effStyle === 'revolver' ? 1.1 : fromPlayer ? 0.65 : 1.0,
      slot.isRocket ? 2.2 : effStyle === 'shuriken' ? 2.2 : effStyle === 'rail' ? 1.4 : effStyle === 'revolver' ? 1.1 : fromPlayer ? 0.65 : 1.0
    );
    slot.bulletMesh.position.set(x, y, z);
    this.idToSlot.set(id, slot);
  }

  onBulletRemoved(id: number, x: number, y: number, z: number): void {
    const slot = this.idToSlot.get(id);
    if (!slot) return;
    this.idToSlot.delete(id);
    slot.headX = x;
    slot.headY = y;
    slot.headZ = z;
    slot.dying = true;
    slot.fadeTimer = FADE_DURATION;
    slot.bulletMesh.visible = false;
    this.pushPoint(slot, x, y, z);
  }

  private pushPoint(slot: TrailSlot, x: number, y: number, z: number): void {
    if (slot.count > 0) {
      const last = (slot.count - 1) * 3;
      const dSq =
        (x - slot.pts[last]) ** 2 +
        (y - slot.pts[last + 1]) ** 2 +
        (z - slot.pts[last + 2]) ** 2;
      if (dSq < 0.04) return; // spatial sampling keeps ribbons crisp in slow motion
    }
    if (slot.count < HISTORY_LEN) {
      const i = slot.count * 3;
      slot.pts[i] = x;
      slot.pts[i + 1] = y;
      slot.pts[i + 2] = z;
      slot.count++;
    } else {
      slot.pts.copyWithin(0, 3, HISTORY_LEN * 3);
      const i = (HISTORY_LEN - 1) * 3;
      slot.pts[i] = x;
      slot.pts[i + 1] = y;
      slot.pts[i + 2] = z;
    }
  }

  recordBulletStep(id: number, x: number, y: number, z: number): void {
    const slot = this.idToSlot.get(id);
    if (!slot) return;
    this.pushPoint(slot, x, y, z);
  }

  setBulletRenderPos(id: number, x: number, y: number, z: number): void {
    const slot = this.idToSlot.get(id);
    if (!slot) return;
    slot.headX = x;
    slot.headY = y;
    slot.headZ = z;
    slot.bulletMesh.position.set(x, y, z);
  }

  stepWorld(dtWorld: number): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active || !s.dying) continue;
      s.fadeTimer -= dtWorld;
      if (s.fadeTimer <= 0) {
        s.active = false;
        s.mesh.visible = false;
        s.bulletMesh.visible = false;
      }
    }
  }

  updateGeometry(camera: THREE.Camera): void {
    camera.getWorldPosition(_camPos);
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active || s.count < 2) continue;

      const fade = s.dying ? Math.max(0, s.fadeTimer / (s.style === 'rail' ? FADE_DURATION * 1.4 : FADE_DURATION)) : 1.0;
      const baseColor =
        s.style === 'rail'
          ? this.railColor
          : s.style === 'revolver'
            ? this.revolverColor
            : s.style === 'shuriken'
              ? this.shurikenColor
              : s.isRocket
                ? this.rocketColor
                : s.fromPlayer
                  ? this.playerColor
                  : this.enemyColor;
      const baseWidth =
        s.style === 'rail'
          ? 0.068
          : s.isRocket
            ? 0.095
            : s.style === 'shuriken'
              ? 0.036
              : s.style === 'revolver'
                ? 0.04
                : s.fromPlayer
                  ? 0.022
                  : 0.044;

      const n = s.count;
      const posArr = s.posAttr.array as Float32Array;
      const colArr = s.colAttr.array as Float32Array;

      for (let j = 0; j < n; j++) {
        const isHead = j === n - 1 && !s.dying;
        const px = isHead ? s.headX : s.pts[j * 3];
        const py = isHead ? s.headY : s.pts[j * 3 + 1];
        const pz = isHead ? s.headZ : s.pts[j * 3 + 2];

        const nextIdx = Math.min(n - 1, j + 1);
        const prevIdx = Math.max(0, j - 1);
        const nx = nextIdx === n - 1 && !s.dying ? s.headX : s.pts[nextIdx * 3];
        const ny = nextIdx === n - 1 && !s.dying ? s.headY : s.pts[nextIdx * 3 + 1];
        const nz = nextIdx === n - 1 && !s.dying ? s.headZ : s.pts[nextIdx * 3 + 2];

        _segDir.set(nx - s.pts[prevIdx * 3], ny - s.pts[prevIdx * 3 + 1], nz - s.pts[prevIdx * 3 + 2]);
        if (_segDir.lengthSq() < 1e-8) _segDir.set(0, 0, -1);
        else _segDir.normalize();

        _toCam.set(_camPos.x - px, _camPos.y - py, _camPos.z - pz);
        _side.crossVectors(_segDir, _toCam);
        if (_side.lengthSq() < 1e-8) _side.set(1, 0, 0);
        else _side.normalize();

        const frac = j / Math.max(1, n - 1); // 0 tail -> 1 head
        const w = baseWidth * (0.18 + 0.82 * frac);
        const ox = _side.x * w;
        const oy = _side.y * w;
        const oz = _side.z * w;

        const vi = j * 6;
        posArr[vi] = px + ox;
        posArr[vi + 1] = py + oy;
        posArr[vi + 2] = pz + oz;
        posArr[vi + 3] = px - ox;
        posArr[vi + 4] = py - oy;
        posArr[vi + 5] = pz - oz;

        const ca = (s.fromPlayer ? 0.78 : 0.9) * frac * frac * fade;
        const cr = baseColor.r;
        const cg = baseColor.g;
        const cb = baseColor.b;
        const ci = j * 8;
        colArr[ci] = cr;
        colArr[ci + 1] = cg;
        colArr[ci + 2] = cb;
        colArr[ci + 3] = ca;
        colArr[ci + 4] = cr;
        colArr[ci + 5] = cg;
        colArr[ci + 6] = cb;
        colArr[ci + 7] = ca;
      }

      s.posAttr.needsUpdate = true;
      s.colAttr.needsUpdate = true;
      s.geo.setDrawRange(0, (n - 1) * 6);
    }
  }

  /** Temporarily toggle all meshes visible for shader pre-warming */
  setPrewarm(active: boolean): void {
    for (let i = 0; i < Math.min(2, this.slots.length); i++) {
      this.slots[i].mesh.visible = active;
      this.slots[i].bulletMesh.visible = active;
    }
  }

  dispose(): void {
    this.bulletGeo.dispose();
    for (const s of this.slots) {
      s.geo.dispose();
      s.mat.dispose();
    }
  }
}
