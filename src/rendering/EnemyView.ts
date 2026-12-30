import * as THREE from 'three';
import {
  POSE_AIM_PITCH,
  POSE_ARMED_BLEND,
  POSE_CROUCH,
  POSE_LEAN,
  POSE_MELEE,
  POSE_RECOIL,
  POSE_SPEED,
  POSE_STAGGER,
  POSE_STRIDE,
  POSE_TELEGRAPH,
} from '../ai/EnemyAgent.ts';
import { POSE_PARAM_COUNT } from '../engine/ReplayRecorder.ts';
import type { WeaponType } from '../levels/types.ts';
import type { MaterialLibrary } from './ProceduralMaterials.ts';
import { buildItemModel } from './WeaponModels.ts';

interface CrystalRing {
  y: number;
  rx: number;
  rz: number;
  xOff?: number;
  zOff?: number;
  /** Extra outward push at the front (-Z) face (e.g. brow, nose, chest, knee) */
  frontBulge?: number;
  /** Extra outward push at the back (+Z) face (e.g. calf, glutes, back skull) */
  backBulge?: number;
  /** Optional subtle pinch on the sides (±X) */
  sideScale?: number;
}

/**
 * Lofts anatomical cross-section rings (bottom -> top) into a closed, non-indexed
 * faceted crystal BufferGeometry with guaranteed outward CCW triangle winding.
 * Also attaches smooth averaged vertex normals (`aSmoothNormal`) so a BackSide
 * outline mesh extrudes seamlessly with zero cracked crystal edges.
 * Forward is -Z, up is +Y.
 */
function buildLoftedCrystal(rings: CrystalRing[], sides: number, halfTwistAlternate = false): THREE.BufferGeometry {
  const ringPts: [number, number, number][][] = [];
  const ringSmooth: [number, number, number][][] = [];

  for (let r = 0; r < rings.length; r++) {
    const cfg = rings[r];
    const twist = halfTwistAlternate && r % 2 === 1 ? Math.PI / sides : 0;
    const xOff = cfg.xOff ?? 0;
    const zOff = cfg.zOff ?? 0;
    const fb = cfg.frontBulge ?? 0;
    const bb = cfg.backBulge ?? 0;
    const sideS = cfg.sideScale ?? 1;
    const pts: [number, number, number][] = [];
    const sm: [number, number, number][] = [];

    for (let i = 0; i < sides; i++) {
      const theta = (i / sides) * Math.PI * 2 + twist;
      const cx = Math.cos(theta);
      const sz = Math.sin(theta);
      const x = cx * cfg.rx * sideS + xOff;
      let z = sz * cfg.rz + zOff;

      if (sz < 0 && fb !== 0) {
        const w = Math.pow(-sz, 2);
        z -= fb * w;
      } else if (sz > 0 && bb !== 0) {
        const w = Math.pow(sz, 2);
        z += bb * w;
      }

      pts.push([x, cfg.y, z]);
      sm.push([0, 0, 0]);
    }
    ringPts.push(pts);
    ringSmooth.push(sm);
  }

  const botCfg = rings[0];
  const botCenter: [number, number, number] = [botCfg.xOff ?? 0, botCfg.y, botCfg.zOff ?? 0];
  const botSmooth: [number, number, number] = [0, -1, 0];

  const topCfg = rings[rings.length - 1];
  const topCenter: [number, number, number] = [topCfg.xOff ?? 0, topCfg.y, topCfg.zOff ?? 0];
  const topSmooth: [number, number, number] = [0, 1, 0];

  const positions: number[] = [];
  const smoothNormals: number[] = [];

  const accumFaceNormal = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    na: [number, number, number],
    nb: [number, number, number],
    nc: [number, number, number]
  ) => {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    na[0] += nx; na[1] += ny; na[2] += nz;
    nb[0] += nx; nb[1] += ny; nb[2] += nz;
    nc[0] += nx; nc[1] += ny; nc[2] += nz;
  };

  interface TriRef {
    p: [[number, number, number], [number, number, number], [number, number, number]];
    n: [[number, number, number], [number, number, number], [number, number, number]];
  }
  const tris: TriRef[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    na: [number, number, number],
    nb: [number, number, number],
    nc: [number, number, number]
  ) => {
    accumFaceNormal(a, b, c, na, nb, nc);
    tris.push({ p: [a, b, c], n: [na, nb, nc] });
  };

  // Side walls: increasing theta goes +X -> +Z, so (a, c, b) and (b, c, d) are outward CCW
  for (let r = 0; r < ringPts.length - 1; r++) {
    const r0 = ringPts[r];
    const r1 = ringPts[r + 1];
    const s0 = ringSmooth[r];
    const s1 = ringSmooth[r + 1];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if ((r + i) % 2 === 0) {
        pushTri(r0[i], r1[i], r0[j], s0[i], s1[i], s0[j]);
        pushTri(r0[j], r1[i], r1[j], s0[j], s1[i], s1[j]);
      } else {
        pushTri(r0[i], r1[i], r1[j], s0[i], s1[i], s1[j]);
        pushTri(r0[i], r1[j], r0[j], s0[i], s1[j], s0[j]);
      }
    }
  }

  // Bottom cap (outward normal -Y)
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    pushTri(botCenter, ringPts[0][i], ringPts[0][j], botSmooth, ringSmooth[0][i], ringSmooth[0][j]);
  }

  // Top cap (outward normal +Y)
  const lastR = ringPts.length - 1;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    pushTri(topCenter, ringPts[lastR][j], ringPts[lastR][i], topSmooth, ringSmooth[lastR][j], ringSmooth[lastR][i]);
  }

  // Normalize accumulated smooth normals
  const normOne = (n: [number, number, number]) => {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n[0] /= l;
    n[1] /= l;
    n[2] /= l;
  };
  for (let r = 0; r < ringSmooth.length; r++) {
    for (let i = 0; i < sides; i++) normOne(ringSmooth[r][i]);
  }
  normOne(botSmooth);
  normOne(topSmooth);

  for (let t = 0; t < tris.length; t++) {
    const tri = tris[t];
    for (let k = 0; k < 3; k++) {
      positions.push(tri.p[k][0], tri.p[k][1], tri.p[k][2]);
      smoothNormals.push(tri.n[k][0], tri.n[k][1], tri.n[k][2]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aSmoothNormal', new THREE.Float32BufferAttribute(smoothNormals, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a low-poly faceted boot/foot wedge anchored at the ankle pivot (0, 0, 0).
 * Flat sole sits exactly at y = -0.06 (matching world ground y = 0.00).
 * Forward toe extends to z = -0.165, heel extends to z = +0.055.
 */
function buildFootCrystal(): THREE.BufferGeometry {
  return buildLoftedCrystal(
    [
      { y: -0.06, rx: 0.052, rz: 0.112, zOff: -0.052, frontBulge: 0.012 }, // flat sole
      { y: -0.032, rx: 0.054, rz: 0.106, zOff: -0.05, frontBulge: 0.008 }, // toe box edge
      { y: 0.004, rx: 0.044, rz: 0.064, zOff: -0.016, backBulge: 0.012 }, // sloped instep
      { y: 0.025, rx: 0.042, rz: 0.048, zOff: 0.0 }, // ankle collar
    ],
    6,
    false
  );
}

// Shared sculpted humanoid crystal geometries (built once, zero per-spawn GPU leaks)
const GEO_PELVIS = buildLoftedCrystal(
  [
    { y: 0.84, rx: 0.125, rz: 0.095, backBulge: 0.012 }, // hip-socket base
    { y: 0.9, rx: 0.156, rz: 0.116, backBulge: 0.022 }, // glutes / hip curve
    { y: 0.96, rx: 0.162, rz: 0.116, backBulge: 0.01 }, // iliac crest
    { y: 1.02, rx: 0.138, rz: 0.104 }, // waist overlap
  ],
  8,
  false
);

const GEO_TORSO = buildLoftedCrystal(
  [
    { y: -0.02, rx: 0.138, rz: 0.102 }, // waist overlap into pelvis
    { y: 0.09, rx: 0.134, rz: 0.102, frontBulge: 0.008 }, // narrow athletic waist
    { y: 0.19, rx: 0.168, rz: 0.125, frontBulge: 0.014, backBulge: 0.008 }, // lower ribs
    { y: 0.31, rx: 0.215, rz: 0.145, zOff: -0.01, frontBulge: 0.024, backBulge: 0.016 }, // pectorals / lats
    { y: 0.43, rx: 0.238, rz: 0.135, zOff: -0.005, frontBulge: 0.012, backBulge: 0.012 }, // clavicles / broad shoulders
    { y: 0.51, rx: 0.095, rz: 0.088, zOff: -0.005 }, // traps / collar base
  ],
  8,
  true
);

// Head + integrated neck + chiseled jaw + brow ridge + cranium (torso local y = 0.50 -> world 1.46..1.79)
const GEO_HEAD = buildLoftedCrystal(
  [
    { y: -0.02, rx: 0.066, rz: 0.07 }, // neck base tucked into traps
    { y: 0.055, rx: 0.055, rz: 0.06 }, // upper neck column
    { y: 0.088, rx: 0.062, rz: 0.092, zOff: -0.022, frontBulge: 0.016 }, // chiseled chin / jawline
    { y: 0.148, rx: 0.084, rz: 0.106, zOff: -0.016, frontBulge: 0.018 }, // cheekbones / face ridge
    { y: 0.205, rx: 0.088, rz: 0.112, zOff: -0.01, frontBulge: 0.02 }, // sharp brow overhang
    { y: 0.268, rx: 0.08, rz: 0.104, zOff: 0.006, backBulge: 0.012 }, // upper cranium
    { y: 0.312, rx: 0.046, rz: 0.062, zOff: 0.01 }, // crown
  ],
  8,
  false
);

// Upper arm with deltoid shoulder cap tucked into clavicle -> bicep -> elbow
const GEO_UPPER_ARM = buildLoftedCrystal(
  [
    { y: -0.29, rx: 0.05, rz: 0.054 }, // elbow joint
    { y: -0.14, rx: 0.064, rz: 0.07, frontBulge: 0.008, backBulge: 0.006 }, // bicep / tricep
    { y: -0.02, rx: 0.074, rz: 0.08, backBulge: 0.008 }, // deltoid bulge
    { y: 0.055, rx: 0.06, rz: 0.065 }, // rounded shoulder cap
  ],
  7,
  true
);

// Forearm overlapping elbow -> muscular forearm belly -> slim wrist
const GEO_FOREARM = buildLoftedCrystal(
  [
    { y: -0.25, rx: 0.036, rz: 0.044 }, // slim wrist
    { y: -0.14, rx: 0.048, rz: 0.054 }, // mid forearm
    { y: -0.065, rx: 0.056, rz: 0.06, frontBulge: 0.005 }, // forearm belly
    { y: 0.025, rx: 0.05, rz: 0.054 }, // elbow overlap
  ],
  6,
  false
);

// Sculpted faceted hand / fist with thumb & knuckle ridge
const GEO_HAND = buildLoftedCrystal(
  [
    { y: -0.105, rx: 0.03, rz: 0.036, frontBulge: 0.008 }, // curled fingers / tips
    { y: -0.06, rx: 0.038, rz: 0.052, frontBulge: 0.012 }, // knuckles / thumb ridge
    { y: -0.02, rx: 0.042, rz: 0.048, frontBulge: 0.006 }, // palm
    { y: 0.012, rx: 0.035, rz: 0.042 }, // wrist overlap
  ],
  6,
  false
);

// Thigh overlapping pelvis -> athletic quad/hamstring sweep -> knee cap
const GEO_THIGH = buildLoftedCrystal(
  [
    { y: -0.455, rx: 0.064, rz: 0.072, frontBulge: 0.012 }, // knee cap
    { y: -0.32, rx: 0.076, rz: 0.086, frontBulge: 0.008 }, // lower thigh
    { y: -0.16, rx: 0.096, rz: 0.108, zOff: -0.006, frontBulge: 0.014, backBulge: 0.01 }, // quad / hamstring
    { y: -0.02, rx: 0.098, rz: 0.104, backBulge: 0.01 }, // upper hip
    { y: 0.05, rx: 0.08, rz: 0.084 }, // hip joint ball inside pelvis
  ],
  8,
  true
);

// Shin overlapping knee -> sharp shin front & gastrocnemius calf -> slim ankle
const GEO_SHIN = buildLoftedCrystal(
  [
    { y: -0.395, rx: 0.042, rz: 0.05 }, // ankle / Achilles
    { y: -0.26, rx: 0.054, rz: 0.064, backBulge: 0.008 }, // lower calf
    { y: -0.13, rx: 0.068, rz: 0.082, zOff: 0.012, frontBulge: 0.008, backBulge: 0.02 }, // calf muscle
    { y: -0.02, rx: 0.064, rz: 0.07, frontBulge: 0.01 }, // upper knee
    { y: 0.03, rx: 0.058, rz: 0.064 }, // knee socket overlap
  ],
  8,
  false
);

const GEO_FOOT = buildFootCrystal();
const GEO_CORE = new THREE.OctahedronGeometry(1, 0);

function makeCrystalPart(geo: THREE.BufferGeometry, mats: MaterialLibrary, isChallenger = false): THREE.Mesh {
  const m = new THREE.Mesh(geo, isChallenger ? mats.challengerShell : mats.enemyShell);
  m.castShadow = true;
  m.receiveShadow = false;
  const outline = new THREE.Mesh(geo, isChallenger ? mats.challengerOutline : mats.enemyOutline);
  outline.castShadow = false;
  outline.receiveShadow = false;
  m.add(outline);
  return m;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class EnemyView {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly foreL = new THREE.Group();
  private readonly foreR = new THREE.Group();
  private readonly handL = new THREE.Group();
  private readonly handR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly shinL = new THREE.Group();
  private readonly shinR = new THREE.Group();
  private readonly footL = new THREE.Group();
  private readonly footR = new THREE.Group();
  private readonly core: THREE.Mesh;
  private readonly weaponModels = new Map<WeaponType, THREE.Group>();
  private currentWeapon: WeaponType | null = null;
  private readonly smoothPos = new THREE.Vector3();
  private readonly smoothPose = new Float32Array(POSE_PARAM_COUNT);
  private hasSnapped = false;

  constructor(mats: MaterialLibrary, isChallenger = false) {
    this.root.add(this.body);

    // Sculpted pelvis girdle (world y ~ 0.84..1.02)
    this.body.add(makeCrystalPart(GEO_PELVIS, mats, isChallenger));

    // Torso pivot at lower waist (y = 0.98)
    this.torso.position.set(0, 0.98, 0);
    this.body.add(this.torso);
    this.torso.add(makeCrystalPart(GEO_TORSO, mats, isChallenger));

    // Visible glowing ruby / cyan sternum crystal inset into chest cleft
    this.core = new THREE.Mesh(GEO_CORE, isChallenger ? mats.challengerCore : mats.enemyCore);
    this.core.scale.set(0.052, 0.088, 0.042);
    this.core.position.set(0, 0.31, -0.146);
    this.torso.add(this.core);

    // Head + integrated neck pivot (world y ~ 1.46..1.79)
    this.head.position.set(0, 0.5, -0.008);
    this.torso.add(this.head);
    this.head.add(makeCrystalPart(GEO_HEAD, mats, isChallenger));

    // Use YXZ order on arms & forearms so +X raises forward (-Z) and Y yaws inward toward grip
    this.armL.rotation.order = 'YXZ';
    this.foreL.rotation.order = 'YXZ';
    this.armR.rotation.order = 'YXZ';
    this.foreR.rotation.order = 'YXZ';

    // Left arm hierarchy (shoulder -> elbow -> hand)
    this.armL.position.set(-0.235, 0.425, 0.005);
    this.torso.add(this.armL);
    this.armL.add(makeCrystalPart(GEO_UPPER_ARM, mats, isChallenger));

    this.foreL.position.set(0, -0.285, 0);
    this.armL.add(this.foreL);
    this.foreL.add(makeCrystalPart(GEO_FOREARM, mats, isChallenger));

    this.handL.position.set(0, -0.25, 0);
    this.foreL.add(this.handL);
    this.handL.add(makeCrystalPart(GEO_HAND, mats, isChallenger));

    // Right arm hierarchy (shoulder -> elbow -> hand -> weapon)
    this.armR.position.set(0.235, 0.425, 0.005);
    this.torso.add(this.armR);
    this.armR.add(makeCrystalPart(GEO_UPPER_ARM, mats, isChallenger));

    this.foreR.position.set(0, -0.285, 0);
    this.armR.add(this.foreR);
    this.foreR.add(makeCrystalPart(GEO_FOREARM, mats, isChallenger));

    this.handR.position.set(0, -0.25, 0);
    this.foreR.add(this.handR);
    this.handR.add(makeCrystalPart(GEO_HAND, mats, isChallenger));

    // Weapon mounted directly inside the right palm: -PI/2 aligns barrel along -Z and upright +Y when arm+forearm ≈ +PI/2
    const handAnchor = new THREE.Group();
    handAnchor.position.set(0, -0.055, -0.032);
    handAnchor.rotation.x = -Math.PI * 0.5;
    this.handR.add(handAnchor);

    const wTypes: WeaponType[] = [
      'pistol',
      'revolver',
      'shotgun',
      'smg',
      'dual',
      'ak47',
      'railgun',
      'rpg',
      'katana',
      'shuriken',
    ];
    for (const wt of wTypes) {
      const wm = buildItemModel(wt, mats);
      wm.visible = false;
      wm.scale.setScalar(1.05);
      handAnchor.add(wm);
      this.weaponModels.set(wt, wm);
    }

    // Left leg hierarchy (hip -> knee -> ankle/boot landing at world y = 0.00)
    this.legL.position.set(-0.105, 0.9, 0);
    this.body.add(this.legL);
    this.legL.add(makeCrystalPart(GEO_THIGH, mats, isChallenger));

    this.shinL.position.set(0, -0.45, 0);
    this.legL.add(this.shinL);
    this.shinL.add(makeCrystalPart(GEO_SHIN, mats, isChallenger));

    this.footL.position.set(0, -0.39, 0);
    this.shinL.add(this.footL);
    this.footL.add(makeCrystalPart(GEO_FOOT, mats, isChallenger));

    // Right leg hierarchy (hip -> knee -> ankle/boot landing at world y = 0.00)
    this.legR.position.set(0.105, 0.9, 0);
    this.body.add(this.legR);
    this.legR.add(makeCrystalPart(GEO_THIGH, mats, isChallenger));

    this.shinR.position.set(0, -0.45, 0);
    this.legR.add(this.shinR);
    this.shinR.add(makeCrystalPart(GEO_SHIN, mats, isChallenger));

    this.footR.position.set(0, -0.39, 0);
    this.shinR.add(this.footR);
    this.footR.add(makeCrystalPart(GEO_FOOT, mats, isChallenger));
  }

  setWeapon(w: WeaponType | null): void {
    if (this.currentWeapon === w) return;
    this.currentWeapon = w;
    for (const [k, m] of this.weaponModels) {
      m.visible = k === w;
    }
  }

  snapTo(pos: THREE.Vector3, yaw: number, pose: Float32Array | number[]): void {
    this.smoothPos.copy(pos);
    this.root.position.copy(pos);
    this.root.rotation.y = yaw;
    for (let i = 0; i < POSE_PARAM_COUNT; i++) {
      this.smoothPose[i] = pose[i];
    }
    this.applyPose(this.smoothPose);
    this.hasSnapped = true;
  }

  updateSmoothed(targetPos: THREE.Vector3, targetYaw: number, targetPose: Float32Array, dtReal: number): void {
    if (!this.hasSnapped || this.smoothPos.distanceToSquared(targetPos) > 9) {
      this.snapTo(targetPos, targetYaw, targetPose);
      return;
    }
    const dt = Math.min(dtReal, 0.1);
    const aY = 1 - Math.exp(-dt * 24);
    // Exact frame-synced horizontal, yaw, and pose (zero lag); gentle Y glide for stairs
    this.smoothPos.x = targetPos.x;
    this.smoothPos.z = targetPos.z;
    this.smoothPos.y += (targetPos.y - this.smoothPos.y) * aY;
    this.root.position.copy(this.smoothPos);

    this.root.rotation.y = targetYaw;

    for (let i = 0; i < POSE_PARAM_COUNT; i++) {
      this.smoothPose[i] = targetPose[i];
    }
    this.applyPose(this.smoothPose);
  }

  applyPose(pose: ArrayLike<number>): void {
    const stride = pose[POSE_STRIDE];
    const speed = pose[POSE_SPEED];
    const crouch = pose[POSE_CROUCH];
    const lean = pose[POSE_LEAN];
    const aimPitch = pose[POSE_AIM_PITCH];
    const armed = pose[POSE_ARMED_BLEND];
    const recoil = pose[POSE_RECOIL];
    const stagger = pose[POSE_STAGGER];
    const melee = pose[POSE_MELEE];
    const telegraph = pose[POSE_TELEGRAPH];

    const s = Math.sin(stride) * speed;
    const bounce = Math.abs(Math.sin(stride)) * 0.042 * speed;
    const breath = Math.sin(stride * 0.5) * 0.014 * (1 - speed * 0.6);

    const isLongGun = this.currentWeapon === 'shotgun' || this.currentWeapon === 'smg' || this.currentWeapon === 'ak47';
    const isRpg = this.currentWeapon === 'rpg';
    const isKatana = this.currentWeapon === 'katana';

    // Pelvis bounce, hip roll, and athletic crouch
    this.body.position.y = -crouch * 0.4 + bounce + breath * 0.55;
    this.body.rotation.z = Math.sin(stride) * 0.03 * speed;

    // Slight combat blading when aiming (stronger for shouldered shotgun/SMG/AK-47/RPG)
    const stanceYaw = isLongGun || isRpg ? 0.22 * armed : isKatana ? 0.28 : 0.1 * armed;
    const runTwist = Math.sin(stride) * 0.15 * speed * (1 - armed * 0.65);

    // Three.js right-handed +X swings top backward (+Z), so forward crouch/run lean is negative X
    this.torso.rotation.z = -lean * 0.34;
    this.torso.rotation.x =
      -crouch * 0.28 - speed * 0.11 + stagger * 0.42 + recoil * 0.09 + breath + aimPitch * 0.14 * armed;
    this.torso.rotation.y = stagger * 0.28 + melee * 0.58 + runTwist + stanceYaw;

    // Head looks up with positive X and counter-rotates torso blade onto target
    this.head.rotation.x = aimPitch * 0.65 * armed + stagger * 0.22 + crouch * 0.2;
    this.head.rotation.y = -runTwist * 0.55 - stanceYaw * 0.72;

    // Correct human gait: +X swings thigh FORWARD (-Z); -X bends knee BACKWARD (+Z)
    const kneeL = -Math.pow(0.5 + 0.5 * Math.cos(stride + 0.4), 1.5) * 0.92 * speed;
    const kneeR = -Math.pow(0.5 + 0.5 * Math.cos(stride + Math.PI + 0.4), 1.5) * 0.92 * speed;
    const hipL = s * 0.68 + crouch * 0.72;
    const hipR = -s * 0.68 + crouch * 0.72;
    const bendL = kneeL - crouch * 1.18;
    const bendR = kneeR - crouch * 1.18;

    this.legL.rotation.x = hipL;
    this.legR.rotation.x = hipR;
    this.shinL.rotation.x = bendL;
    this.shinR.rotation.x = bendR;

    // Grounded ankle counter-rotation + heel strike / toe push-off
    const footPushL = -Math.max(0, -s) * 0.22 + Math.max(0, s) * 0.12;
    const footPushR = -Math.max(0, s) * 0.22 + Math.max(0, -s) * 0.12;
    this.footL.rotation.x = -(hipL + bendL) * (0.72 + crouch * 0.24) + footPushL;
    this.footR.rotation.x = -(hipR + bendR) * (0.72 + crouch * 0.24) + footPushR;

    // Unarmed athletic fighter guard / opposite-arm sprint swing (+X forward, +foreX elbow bend forward)
    const idleGuard = (1 - speed) * 0.55;
    let unArmRX = s * 0.62 + 0.16 + idleGuard * 0.45 - stagger * 0.6;
    let unArmRY = 0.14;
    let unArmRZ = 0.06;
    let unForeRX = 0.42 + Math.max(0, s) * 0.35 + idleGuard * 0.72;

    let unArmLX = -s * 0.62 + 0.16 + idleGuard * 0.55 - stagger * 0.6;
    let unArmLY = -0.16;
    let unArmLZ = -0.06;
    let unForeLX = 0.42 + Math.max(0, -s) * 0.35 + idleGuard * 0.82;

    // Poised diagonal martial-arts ready guard when holding katana
    if (isKatana) {
      unArmRX = 0.85 + s * 0.18 - stagger * 0.5;
      unArmRY = 0.22;
      unArmRZ = -0.18;
      unForeRX = 0.62;

      unArmLX = 0.72 - s * 0.18 - stagger * 0.5;
      unArmLY = -0.38;
      unArmLZ = 0.16;
      unForeLX = 0.78;
    }

    // Per-weapon forward ranged combat stances (YXZ: +X forward, +foreX bend forward, +R/-L Y inward)
    let aimArmRX: number;
    let aimArmRY: number;
    let aimArmRZ: number;
    let aimForeRX: number;
    let aimArmLX: number;
    let aimArmLY: number;
    let aimArmLZ: number;
    let aimForeLX: number;

    if (isRpg) {
      // Shoulder-mounted RPG-7: tube resting beside right shoulder pointing straight -Z
      aimArmRX = 1.18 + aimPitch * 0.72 + recoil * 0.35 - stagger * 0.6;
      aimArmRY = 0.08;
      aimArmRZ = -0.08;
      aimForeRX = 0.39;

      aimArmLX = 1.24 + aimPitch * 0.7 + recoil * 0.18 - stagger * 0.6;
      aimArmLY = -0.46;
      aimArmLZ = 0.14;
      aimForeLX = 0.34;
    } else if (isLongGun) {
      // Shouldered shotgun/SMG: arm+forearm ≈ +1.57 so barrel points straight -Z
      aimArmRX = 0.98 + aimPitch * 0.78 + recoil * 0.26 - stagger * 0.6;
      aimArmRY = 0.2;
      aimArmRZ = -0.06;
      aimForeRX = 0.59;

      aimArmLX = 1.12 + aimPitch * 0.72 + recoil * 0.14 - stagger * 0.6;
      aimArmLY = -0.48;
      aimArmLZ = 0.16;
      aimForeLX = 0.46;
    } else {
      // Pistol two-handed combat stance: arm+forearm ≈ +1.57, left hand converges onto grip
      aimArmRX = 1.36 + aimPitch * 0.82 + recoil * 0.32 - stagger * 0.6;
      aimArmRY = 0.16;
      aimArmRZ = -0.04;
      aimForeRX = 0.21;

      aimArmLX = 1.18 + aimPitch * 0.76 + recoil * 0.14 - stagger * 0.6;
      aimArmLY = -0.44;
      aimArmLZ = 0.18;
      aimForeLX = 0.42;
    }

    // Smoothly blend unarmed <-> armed so disarm/scavenge never snaps
    let armRX = lerp(unArmRX, aimArmRX, armed);
    let armRY = lerp(unArmRY, aimArmRY, armed);
    let armRZ = lerp(unArmRZ, aimArmRZ, armed);
    let foreRX = lerp(unForeRX, aimForeRX, armed);
    let foreRY = lerp(0, isLongGun ? 0.16 : 0.1, armed);

    let armLX = lerp(unArmLX, aimArmLX, armed);
    let armLY = lerp(unArmLY, aimArmLY, armed);
    let armLZ = lerp(unArmLZ, aimArmLZ, armed);
    let foreLX = lerp(unForeLX, aimForeLX, armed);
    let foreLY = lerp(0, isLongGun ? -0.18 : -0.32, armed);

    // Smooth overhead melee windup & forward slash overlay
    if (melee > 0.001) {
      const mArc = Math.sin(Math.min(1, melee) * Math.PI * 0.85);
      armRX = lerp(armRX, isKatana ? 2.45 - melee * 1.95 : 2.35 - melee * 1.55, mArc);
      armRY = lerp(armRY, isKatana ? 0.38 - melee * 0.85 : 0.14, mArc);
      armRZ = lerp(armRZ, -0.26, mArc);
      foreRX = lerp(foreRX, isKatana ? 0.18 : 0.25, mArc);
      armLX = lerp(armLX, 0.72, mArc);
      foreLX = lerp(foreLX, 0.6, mArc);
    }

    this.armR.rotation.set(armRX, armRY, armRZ);
    this.foreR.rotation.set(foreRX, foreRY, 0);
    this.handR.rotation.set(-0.04 * armed, 0, 0);

    this.armL.rotation.set(armLX, armLY, armLZ);
    this.foreL.rotation.set(foreLX, foreLY, 0);
    this.handL.rotation.set(-0.04 * armed, 0, 0);

    // Glowing ruby sternum crystal pulse on telegraph / stagger / breath
    const coreScale = 1.0 + telegraph * 0.45 + stagger * 0.25 + breath * 1.4;
    this.core.scale.set(0.052 * coreScale, 0.088 * coreScale, 0.042 * coreScale);
  }
}
