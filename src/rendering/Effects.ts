import * as THREE from 'three';
import type { MaterialLibrary } from './ProceduralMaterials.ts';

interface FlashSlot {
  mesh: THREE.Mesh;
  timer: number;
  maxTime: number;
}

interface TelegraphSlot {
  enemyId: number;
  line: THREE.Line;
  glint: THREE.Mesh;
  posAttr: THREE.BufferAttribute;
  timer: number;
  maxTime: number;
}

interface Spark {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  life: number;
  maxLife: number;
  rx: number;
  ry: number;
  rz: number;
}

interface ShellCasing {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  q: THREE.Quaternion;
  wx: number;
  wy: number;
  wz: number;
  life: number;
  bounced: boolean;
}

interface FireballSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  timer: number;
  maxTime: number;
  targetScale: number;
}

interface RingSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  timer: number;
  maxTime: number;
  targetScale: number;
}

const MAX_FLASHES = 16;
const MAX_TELEGRAPHS = 12;
const MAX_SPARKS = 360;
const MAX_SMOKE = 320;
const MAX_SHELLS = 96;
const MAX_FIREBALLS = 8;
const MAX_RINGS = 8;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();
const _spinAxis = new THREE.Vector3();
const _spinQ = new THREE.Quaternion();

export class EffectsSystem {
  readonly root = new THREE.Group();
  private readonly flashes: FlashSlot[] = [];
  private readonly telegraphs: TelegraphSlot[] = [];
  private readonly sparks: Spark[] = [];
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkPosAttr: THREE.BufferAttribute;
  private readonly sparkPoints: THREE.Points;

  private readonly smokePuffs: SmokePuff[] = [];
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeGeo: THREE.BufferGeometry;
  private readonly smokeMat: THREE.MeshLambertMaterial;
  private smokeCursor = 0;
  private activeSmokeCount = 0;
  private lastSmokeCount = 0;

  private readonly shells: ShellCasing[] = [];
  private readonly shellMesh: THREE.InstancedMesh;
  private readonly shellGeo: THREE.BufferGeometry;
  private readonly shellMat: THREE.MeshPhongMaterial;
  private shellCursor = 0;
  private activeShellCount = 0;
  private lastShellCount = 0;

  private readonly fireballs: FireballSlot[] = [];
  private readonly rings: RingSlot[] = [];

  private readonly muzzleLight: THREE.PointLight;
  private muzzleLightTimer = 0;
  private muzzleLightMax = 0.09;
  private muzzleLightPeak = 10.0;
  private activeSparkCount = 0;
  private lastSparkCount = 0;

  constructor(mats: MaterialLibrary, muzzleLight: THREE.PointLight) {
    this.muzzleLight = muzzleLight;

    const flashGeo = new THREE.PlaneGeometry(0.42, 0.42);
    for (let i = 0; i < MAX_FLASHES; i++) {
      const m = new THREE.Mesh(flashGeo, mats.muzzleFlash);
      m.visible = false;
      m.frustumCulled = false;
      this.root.add(m);
      this.flashes.push({ mesh: m, timer: 0, maxTime: 0.08 });
    }

    const glintGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < MAX_TELEGRAPHS; i++) {
      const geo = new THREE.BufferGeometry();
      const arr = new Float32Array(6);
      const attr = new THREE.BufferAttribute(arr, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', attr);
      const line = new THREE.Line(geo, mats.telegraphLine);
      line.frustumCulled = false;
      line.visible = false;
      this.root.add(line);

      const glint = new THREE.Mesh(glintGeo, mats.muzzleFlash);
      glint.visible = false;
      glint.frustumCulled = false;
      this.root.add(glint);

      this.telegraphs.push({
        enemyId: -1,
        line,
        glint,
        posAttr: attr,
        timer: 0,
        maxTime: 0.35,
      });
    }

    // Sparks pool (360)
    this.sparkGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(MAX_SPARKS * 3);
    this.sparkPosAttr = new THREE.BufferAttribute(sPos, 3);
    this.sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkGeo.setAttribute('position', this.sparkPosAttr);
    this.sparkGeo.setDrawRange(0, 0);
    const sparkMat = new THREE.PointsMaterial({
      color: 0xff3b10,
      size: 0.1,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.sparkPoints.visible = false;
    this.root.add(this.sparkPoints);

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    // Volumetric matte smoke puff pool (320 low-poly icosahedrons)
    this.smokeGeo = new THREE.IcosahedronGeometry(1, 0);
    this.smokeMat = new THREE.MeshLambertMaterial({
      color: 0x8d95a2,
      flatShading: true,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(this.smokeGeo, this.smokeMat, MAX_SMOKE);
    this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.castShadow = false;
    this.smokeMesh.receiveShadow = false;
    this.smokeMesh.count = 0;
    this.smokeMesh.visible = false;
    _mat4.identity();
    this.smokeMesh.setMatrixAt(0, _mat4);
    this.root.add(this.smokeMesh);
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokePuffs.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.15,
        endScale: 0.6,
        life: 0,
        maxLife: 1,
        rx: 0,
        ry: 0,
        rz: 0,
      });
    }

    // Ejected brass shell casing pool (96)
    this.shellGeo = new THREE.BoxGeometry(0.015, 0.015, 0.044);
    this.shellMat = new THREE.MeshPhongMaterial({
      color: 0xd8a642,
      specular: 0xfff0b8,
      shininess: 95,
    });
    this.shellMesh = new THREE.InstancedMesh(this.shellGeo, this.shellMat, MAX_SHELLS);
    this.shellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shellMesh.frustumCulled = false;
    this.shellMesh.castShadow = false;
    this.shellMesh.receiveShadow = false;
    this.shellMesh.count = 0;
    this.shellMesh.visible = false;
    _mat4.identity();
    this.shellMesh.setMatrixAt(0, _mat4);
    this.root.add(this.shellMesh);
    for (let i = 0; i < MAX_SHELLS; i++) {
      this.shells.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        q: new THREE.Quaternion(),
        wx: 0,
        wy: 0,
        wz: 0,
        life: 0,
        bounced: false,
      });
    }

    // Multi-stage explosion fireballs & shockwave rings
    const fireGeo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < MAX_FIREBALLS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff4514,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(fireGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.fireballs.push({ mesh, mat, timer: 0, maxTime: 0.4, targetScale: 3.5 });
    }

    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 24);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff7a1a,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.rings.push({ mesh, mat, timer: 0, maxTime: 0.36, targetScale: 5.0 });
    }
  }

  clear(): void {
    for (const f of this.flashes) {
      f.timer = 0;
      f.mesh.visible = false;
    }
    for (const t of this.telegraphs) {
      t.timer = 0;
      t.enemyId = -1;
      t.line.visible = false;
      t.glint.visible = false;
    }
    for (const s of this.sparks) {
      s.active = false;
      s.y = -100;
    }
    this.activeSparkCount = 0;
    this.lastSparkCount = 0;
    this.sparkGeo.setDrawRange(0, 0);
    this.sparkPoints.visible = false;

    for (const p of this.smokePuffs) p.active = false;
    this.activeSmokeCount = 0;
    this.lastSmokeCount = 0;
    this.smokeMesh.count = 0;
    this.smokeMesh.visible = false;

    for (const sh of this.shells) sh.active = false;
    this.activeShellCount = 0;
    this.lastShellCount = 0;
    this.shellMesh.count = 0;
    this.shellMesh.visible = false;

    for (const fb of this.fireballs) {
      fb.timer = 0;
      fb.mesh.visible = false;
    }
    for (const rg of this.rings) {
      rg.timer = 0;
      rg.mesh.visible = false;
    }

    this.muzzleLight.intensity = 0;
    this.muzzleLightTimer = 0;
  }

  spawnMuzzleFlash(x: number, y: number, z: number, scale = 1.0): void {
    for (const f of this.flashes) {
      if (f.timer <= 0) {
        f.timer = 0.07;
        f.maxTime = 0.07;
        f.mesh.position.set(x, y, z);
        f.mesh.scale.setScalar(scale);
        f.mesh.rotation.z = Math.random() * Math.PI;
        f.mesh.visible = true;
        break;
      }
    }
    this.muzzleLight.position.set(x, y, z);
    this.muzzleLightPeak = 3.5 * scale;
    this.muzzleLight.intensity = this.muzzleLightPeak;
    this.muzzleLightMax = 0.09;
    this.muzzleLightTimer = 0.09;
  }

  spawnTelegraph(
    enemyId: number,
    mx: number,
    my: number,
    mz: number,
    tx: number,
    ty: number,
    tz: number,
    duration: number
  ): void {
    let slot = this.telegraphs.find((t) => t.enemyId === enemyId && t.timer > 0);
    if (!slot) {
      slot = this.telegraphs.find((t) => t.timer <= 0);
    }
    if (!slot) return;
    slot.enemyId = enemyId;
    slot.timer = duration;
    slot.maxTime = Math.max(0.05, duration);
    const arr = slot.posAttr.array as Float32Array;
    arr[0] = mx;
    arr[1] = my;
    arr[2] = mz;
    arr[3] = tx;
    arr[4] = ty;
    arr[5] = tz;
    slot.posAttr.needsUpdate = true;
    slot.line.visible = true;
    slot.glint.position.set(mx, my, mz);
    slot.glint.visible = true;
  }

  cancelTelegraph(enemyId: number): void {
    for (const t of this.telegraphs) {
      if (t.enemyId === enemyId) {
        t.timer = 0;
        t.enemyId = -1;
        t.line.visible = false;
        t.glint.visible = false;
      }
    }
  }

  spawnSparks(x: number, y: number, z: number, nx: number, ny: number, nz: number, count = 10, speedBoost = 1): void {
    let spawned = 0;
    for (let i = 0; i < MAX_SPARKS && spawned < count; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        this.activeSparkCount++;
        s.x = x;
        s.y = y;
        s.z = z;
        s.vx = (nx * (2 + Math.random() * 4) + (Math.random() - 0.5) * 4.5) * speedBoost;
        s.vy = (ny * (2 + Math.random() * 4) + Math.random() * 3.5) * speedBoost;
        s.vz = (nz * (2 + Math.random() * 4) + (Math.random() - 0.5) * 4.5) * speedBoost;
        s.life = (0.28 + Math.random() * 0.28) * Math.min(1.8, 0.7 + speedBoost * 0.3);
        spawned++;
      }
    }
  }

  spawnSmokePuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startScale: number,
    endScale: number,
    life: number
  ): void {
    const idx = this.smokeCursor;
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
    const p = this.smokePuffs[idx];
    if (!p.active) this.activeSmokeCount++;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.startScale = startScale;
    p.endScale = endScale;
    p.life = life;
    p.maxLife = Math.max(0.05, life);
    p.rx = Math.random() * Math.PI;
    p.ry = Math.random() * Math.PI;
    p.rz = Math.random() * Math.PI;
  }

  spawnShell(x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    const idx = this.shellCursor;
    this.shellCursor = (this.shellCursor + 1) % MAX_SHELLS;
    const sh = this.shells[idx];
    if (!sh.active) this.activeShellCount++;
    sh.active = true;
    sh.x = x;
    sh.y = y;
    sh.z = z;
    sh.vx = vx;
    sh.vy = vy;
    sh.vz = vz;
    sh.q.identity();
    sh.wx = 18 + Math.random() * 14;
    sh.wy = 8 + Math.random() * 10;
    sh.wz = 12 + Math.random() * 12;
    sh.life = 2.2;
    sh.bounced = false;
  }

  spawnExplosion(x: number, y: number, z: number, radius: number): void {
    // HDR expanding fireball sphere
    const fb = this.fireballs.find((f) => f.timer <= 0) ?? this.fireballs[0];
    fb.timer = 0.42;
    fb.maxTime = 0.42;
    fb.targetScale = radius * 0.78;
    fb.mesh.position.set(x, y, z);
    fb.mesh.scale.setScalar(0.28);
    fb.mesh.visible = true;

    // Horizontal shockwave ring
    const rg = this.rings.find((r) => r.timer <= 0) ?? this.rings[0];
    rg.timer = 0.36;
    rg.maxTime = 0.36;
    rg.targetScale = radius * 1.15;
    rg.mesh.position.set(x, Math.max(0.18, y), z);
    rg.mesh.rotation.set(-Math.PI * 0.5, 0, Math.random() * Math.PI);
    rg.mesh.scale.setScalar(0.32);
    rg.mat.color.setHex(0xff6b1a);
    rg.mat.opacity = 0.9;
    rg.mesh.visible = true;

    // Intense flash light
    this.muzzleLight.position.set(x, y + 0.5, z);
    this.muzzleLightPeak = 9.0;
    this.muzzleLight.intensity = 9.0;
    this.muzzleLightMax = 0.24;
    this.muzzleLightTimer = 0.24;

    // 50 high-velocity arcing sparks/embers
    this.spawnSparks(x, y, z, 0, 1, 0, 50, 2.3);

    // 22 billowing volumetric smoke puffs
    for (let i = 0; i < 22; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 4.5;
      this.spawnSmokePuff(
        x + (Math.random() - 0.5) * 0.9,
        y + (Math.random() - 0.3) * 0.8,
        z + (Math.random() - 0.5) * 0.9,
        Math.cos(ang) * spd,
        1.4 + Math.random() * 3.8,
        Math.sin(ang) * spd,
        0.28 + Math.random() * 0.2,
        1.15 + Math.random() * 0.65,
        1.1 + Math.random() * 0.8
      );
    }
  }

  spawnRailRing(x: number, y: number, z: number, dx: number, dy: number, dz: number): void {
    const rg = this.rings.find((r) => r.timer <= 0) ?? this.rings[0];
    rg.timer = 0.28;
    rg.maxTime = 0.28;
    rg.targetScale = 1.65;
    rg.mesh.position.set(x + dx * 0.55, y + dy * 0.55, z + dz * 0.55);
    rg.mesh.lookAt(x + dx * 10, y + dy * 10, z + dz * 10);
    rg.mesh.scale.setScalar(0.14);
    rg.mat.color.setHex(0x0ea5e9);
    rg.mat.opacity = 0.92;
    rg.mesh.visible = true;
    this.spawnSparks(x, y, z, dx, dy, dz, 14, 1.8);
  }

  step(dtWorld: number, dtReal: number, camera: THREE.Camera): void {
    // Muzzle flashes decay gently in real time so shots feel punchy even in slow-mo
    for (const f of this.flashes) {
      if (f.timer <= 0) continue;
      f.timer -= dtReal;
      if (f.timer <= 0) {
        f.mesh.visible = false;
      } else {
        f.mesh.lookAt(camera.position);
        const s = 0.4 + 0.8 * (f.timer / f.maxTime);
        f.mesh.scale.setScalar(s);
      }
    }

    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dtReal;
      if (this.muzzleLightTimer <= 0) {
        this.muzzleLight.intensity = 0;
      } else {
        this.muzzleLight.intensity = this.muzzleLightPeak * (this.muzzleLightTimer / this.muzzleLightMax);
      }
    }

    // Telegraphs tick in world time
    for (const t of this.telegraphs) {
      if (t.timer <= 0) continue;
      t.timer -= dtWorld;
      if (t.timer <= 0) {
        t.line.visible = false;
        t.glint.visible = false;
        t.enemyId = -1;
      } else {
        const pulse = 0.8 + 0.9 * (1 - t.timer / t.maxTime);
        t.glint.scale.setScalar(pulse);
        t.glint.rotation.y += dtWorld * 14;
      }
    }

    // Fireballs & shockwave rings tick in world time so explosions bloom dramatically in slow-mo
    for (const fb of this.fireballs) {
      if (fb.timer <= 0) continue;
      fb.timer -= dtWorld;
      if (fb.timer <= 0) {
        fb.mesh.visible = false;
      } else {
        const t = 1 - fb.timer / fb.maxTime;
        const ease = 1 - Math.pow(1 - t, 3);
        fb.mesh.scale.setScalar(0.28 + ease * fb.targetScale);
        fb.mat.opacity = Math.max(0, (1 - t) * (1 - t) * 0.95);
        fb.mesh.rotation.y += dtWorld * 4.5;
      }
    }

    for (const rg of this.rings) {
      if (rg.timer <= 0) continue;
      rg.timer -= dtWorld;
      if (rg.timer <= 0) {
        rg.mesh.visible = false;
      } else {
        const t = 1 - rg.timer / rg.maxTime;
        const ease = 1 - Math.pow(1 - t, 2.5);
        rg.mesh.scale.setScalar(0.32 + ease * rg.targetScale);
        rg.mat.opacity = Math.max(0, (1 - t) * 0.9);
      }
    }

    // Sparks packed contiguously
    if (this.activeSparkCount > 0 || this.lastSparkCount > 0) {
      const arr = this.sparkPosAttr.array as Float32Array;
      let packed = 0;
      for (let i = 0; i < MAX_SPARKS; i++) {
        const s = this.sparks[i];
        if (!s.active) continue;
        s.life -= dtWorld;
        if (s.life <= 0) {
          s.active = false;
          this.activeSparkCount--;
          continue;
        }
        s.vy -= 9.8 * dtWorld;
        s.x += s.vx * dtWorld;
        s.y += s.vy * dtWorld;
        s.z += s.vz * dtWorld;
        arr[packed * 3] = s.x;
        arr[packed * 3 + 1] = s.y;
        arr[packed * 3 + 2] = s.z;
        packed++;
      }
      this.sparkGeo.setDrawRange(0, packed);
      this.sparkPoints.visible = packed > 0;
      if (packed > 0 || this.lastSparkCount > 0) {
        this.sparkPosAttr.needsUpdate = true;
      }
      this.lastSparkCount = packed;
    }

    // Smoke puffs packed contiguously (0 upload when idle)
    if (this.activeSmokeCount > 0 || this.lastSmokeCount > 0) {
      let sc = 0;
      for (let i = 0; i < MAX_SMOKE; i++) {
        const p = this.smokePuffs[i];
        if (!p.active) continue;
        p.life -= dtWorld;
        if (p.life <= 0) {
          p.active = false;
          this.activeSmokeCount--;
          continue;
        }
        const drag = Math.exp(-dtWorld * 2.2);
        p.vx *= drag;
        p.vz *= drag;
        p.vy += 0.9 * dtWorld;
        p.x += p.vx * dtWorld;
        p.y += p.vy * dtWorld;
        p.z += p.vz * dtWorld;
        p.rx += dtWorld * 0.8;
        p.ry += dtWorld * 1.1;

        const t = 1 - p.life / p.maxLife;
        const grow = t < 0.7 ? p.startScale + (p.endScale - p.startScale) * (t / 0.7) : p.endScale * Math.max(0.01, (1 - t) / 0.3);
        _pos.set(p.x, p.y, p.z);
        _euler.set(p.rx, p.ry, p.rz);
        _quat.setFromEuler(_euler);
        _scale.setScalar(grow);
        _mat4.compose(_pos, _quat, _scale);
        this.smokeMesh.setMatrixAt(sc++, _mat4);
      }
      this.smokeMesh.count = sc;
      this.smokeMesh.visible = sc > 0;
      if (sc > 0 || this.lastSmokeCount > 0) {
        this.smokeMesh.instanceMatrix.needsUpdate = true;
      }
      this.lastSmokeCount = sc;
    }

    // Ejected shell casings packed contiguously (0 upload when idle)
    if (this.activeShellCount > 0 || this.lastShellCount > 0) {
      let shc = 0;
      for (let i = 0; i < MAX_SHELLS; i++) {
        const sh = this.shells[i];
        if (!sh.active) continue;
        sh.life -= dtWorld;
        if (sh.life <= 0) {
          sh.active = false;
          this.activeShellCount--;
          continue;
        }
        sh.vy -= 12.0 * dtWorld;
        sh.x += sh.vx * dtWorld;
        sh.y += sh.vy * dtWorld;
        sh.z += sh.vz * dtWorld;
        if (sh.y <= 0.02) {
          sh.y = 0.02;
          if (!sh.bounced) {
            sh.bounced = true;
            sh.vy = -sh.vy * 0.42;
            sh.vx *= 0.55;
            sh.vz *= 0.55;
            sh.wx *= 0.5;
            sh.wy *= 0.5;
            sh.wz *= 0.5;
          } else {
            sh.vy = 0;
            const sDrag = Math.exp(-dtWorld * 38);
            sh.vx *= sDrag;
            sh.vz *= sDrag;
            sh.wx = sh.wy = sh.wz = 0;
          }
        }
        const wl = Math.hypot(sh.wx, sh.wy, sh.wz);
        if (wl > 0.05) {
          _spinAxis.set(sh.wx / wl, sh.wy / wl, sh.wz / wl);
          _spinQ.setFromAxisAngle(_spinAxis, wl * dtWorld);
          sh.q.premultiply(_spinQ).normalize();
        }
        const fs = sh.life < 0.4 ? Math.max(0.01, sh.life / 0.4) : 1.0;
        _pos.set(sh.x, sh.y, sh.z);
        _scale.setScalar(fs);
        _mat4.compose(_pos, sh.q, _scale);
        this.shellMesh.setMatrixAt(shc++, _mat4);
      }
      this.shellMesh.count = shc;
      this.shellMesh.visible = shc > 0;
      if (shc > 0 || this.lastShellCount > 0) {
        this.shellMesh.instanceMatrix.needsUpdate = true;
      }
      this.lastShellCount = shc;
    }
  }

  /** Temporarily toggle all particle/effect pools visible so shaders compile during level load */
  setPrewarm(active: boolean): void {
    this.flashes[0].mesh.visible = active;
    this.telegraphs[0].line.visible = active;
    this.telegraphs[0].glint.visible = active;
    this.sparkGeo.setDrawRange(0, active ? 1 : 0);
    this.sparkPoints.visible = active;
    this.smokeMesh.count = active ? 1 : 0;
    this.smokeMesh.visible = active;
    this.shellMesh.count = active ? 1 : 0;
    this.shellMesh.visible = active;
    this.fireballs[0].mesh.visible = active;
    this.rings[0].mesh.visible = active;
  }

  dispose(): void {
    this.sparkGeo.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
  }
}
