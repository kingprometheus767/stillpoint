import * as THREE from 'three';
import { evalMoverCenter } from '../engine/Physics.ts';
import type { BoxDef, HazardDef, JumpPadDef, LevelDef, MoverDef, RampDef } from '../levels/types.ts';
import type { MaterialLibrary } from './ProceduralMaterials.ts';

function buildRampGeometry(r: RampDef): THREE.BufferGeometry {
  const x0 = r.min[0];
  const x1 = r.max[0];
  const z0 = r.min[1];
  const z1 = r.max[1];
  const yBase = Math.min(r.y0, r.y1) - 0.01;
  const h = (x: number, z: number): number => {
    if (r.axis === 'x') {
      return x === x0 ? r.y0 : r.y1;
    }
    return z === z0 ? r.y0 : r.y1;
  };

  const bl = [x0, yBase, z0];
  const br = [x1, yBase, z0];
  const fl = [x0, yBase, z1];
  const fr = [x1, yBase, z1];
  const tbl = [x0, h(x0, z0), z0];
  const tbr = [x1, h(x1, z0), z0];
  const tfl = [x0, h(x0, z1), z1];
  const tfr = [x1, h(x1, z1), z1];

  const verts: number[] = [];
  const pushTri = (a: number[], b: number[], c: number[]) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  pushQuad(tfl, tfr, tbr, tbl);
  pushQuad(bl, fl, tfl, tbl);
  pushQuad(fr, br, tbr, tfr);
  pushQuad(br, bl, tbl, tbr);
  pushQuad(fl, fr, tfr, tfl);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

interface GeoBucket {
  pos: number[];
  norm: number[];
}

function appendGeoToBucket(bucket: GeoBucket, raw: THREE.BufferGeometry, ox: number, oy: number, oz: number): void {
  const geo = raw.index ? raw.toNonIndexed() : raw;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    bucket.pos.push(pos.getX(i) + ox, pos.getY(i) + oy, pos.getZ(i) + oz);
    bucket.norm.push(norm.getX(i), norm.getY(i), norm.getZ(i));
  }
  if (geo !== raw) geo.dispose();
}

function appendEdges(out: number[], edgeGeo: THREE.EdgesGeometry, ox: number, oy: number, oz: number): void {
  const pos = edgeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    out.push(pos.getX(i) + ox, pos.getY(i) + oy, pos.getZ(i) + oz);
  }
}

function bucketToMesh(
  bucket: GeoBucket,
  mat: THREE.Material,
  castShadow: boolean,
  receiveShadow: boolean
): THREE.Mesh | null {
  if (bucket.pos.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

const _moverPos = { x: 0, y: 0, z: 0 };

/** Builds static level geometry merged into ~5 draw calls plus interactive hazards, launch pads & movers. */
export class LevelBuilder {
  readonly root = new THREE.Group();
  readonly edgesRoot = new THREE.Group();
  readonly glassMeshes = new Map<string, THREE.Object3D>();
  readonly hazardMeshes = new Map<string, THREE.Object3D>();
  readonly moverMeshes = new Map<string, { def: MoverDef; obj: THREE.Object3D }>();
  private readonly disposables: THREE.BufferGeometry[] = [];

  constructor() {
    this.root.add(this.edgesRoot);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.push(g);
    return g;
  }

  build(def: LevelDef, mats: MaterialLibrary): void {
    this.clear();

    const whiteBucket: GeoBucket = { pos: [], norm: [] };
    const concreteBucket: GeoBucket = { pos: [], norm: [] };
    const floorBucket: GeoBucket = { pos: [], norm: [] };
    const trimBucket: GeoBucket = { pos: [], norm: [] };
    const ricochetBucket: GeoBucket = { pos: [], norm: [] };
    const edgePositions: number[] = [];
    const ricochetEdgePositions: number[] = [];

    for (let i = 0; i < def.boxes.length; i++) {
      const b: BoxDef = def.boxes[i];
      const sx = Math.max(0.01, b.max[0] - b.min[0]);
      const sy = Math.max(0.01, b.max[1] - b.min[1]);
      const sz = Math.max(0.01, b.max[2] - b.min[2]);
      const cx = (b.min[0] + b.max[0]) * 0.5;
      const cy = (b.min[1] + b.max[1]) * 0.5;
      const cz = (b.min[2] + b.max[2]) * 0.5;

      const geo = new THREE.BoxGeometry(sx, sy, sz);

      if (b.kind === 'glass') {
        this.trackGeo(geo);
        const group = new THREE.Group();
        group.position.set(cx, cy, cz);
        const mesh = new THREE.Mesh(geo, mats.glass);
        mesh.renderOrder = 2;
        group.add(mesh);

        const edgeGeo = this.trackGeo(new THREE.EdgesGeometry(geo));
        group.add(new THREE.LineSegments(edgeGeo, mats.glassEdge));

        this.root.add(group);
        if (b.id) {
          this.glassMeshes.set(b.id, group);
        }
        continue;
      }

      if (b.kind === 'ricochet') {
        appendGeoToBucket(ricochetBucket, geo, cx, cy, cz);
        const edgeGeo = new THREE.EdgesGeometry(geo, 30);
        appendEdges(ricochetEdgePositions, edgeGeo, cx, cy, cz);
        edgeGeo.dispose();
        geo.dispose();
        continue;
      }

      if (b.kind === 'floor' && b.max[1] <= 0.05) {
        appendGeoToBucket(floorBucket, geo, cx, cy, cz);
      } else if (b.finish === 'dark' || b.kind === 'trim') {
        appendGeoToBucket(trimBucket, geo, cx, cy, cz);
      } else if (b.finish === 'concrete') {
        appendGeoToBucket(concreteBucket, geo, cx, cy, cz);
      } else {
        appendGeoToBucket(whiteBucket, geo, cx, cy, cz);
      }

      if (b.kind !== 'floor' && b.kind !== 'trim') {
        const edgeGeo = new THREE.EdgesGeometry(geo, 30);
        appendEdges(edgePositions, edgeGeo, cx, cy, cz);
        edgeGeo.dispose();
      }
      geo.dispose();
    }

    for (let i = 0; i < def.ramps.length; i++) {
      const geo = buildRampGeometry(def.ramps[i]);
      appendGeoToBucket(concreteBucket, geo, 0, 0, 0);
      const edgeGeo = new THREE.EdgesGeometry(geo, 22);
      appendEdges(edgePositions, edgeGeo, 0, 0, 0);
      edgeGeo.dispose();
      geo.dispose();
    }

    const meshes = [
      bucketToMesh(whiteBucket, mats.wallWhite, true, true),
      bucketToMesh(concreteBucket, mats.concrete, true, true),
      bucketToMesh(floorBucket, mats.concrete, false, true),
      bucketToMesh(trimBucket, mats.trimDark, false, true),
      bucketToMesh(ricochetBucket, mats.ricochetMat, true, true),
    ];
    for (const m of meshes) {
      if (!m) continue;
      this.trackGeo(m.geometry);
      this.root.add(m);
    }

    if (edgePositions.length > 0) {
      const lineGeo = this.trackGeo(new THREE.BufferGeometry());
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
      this.edgesRoot.add(new THREE.LineSegments(lineGeo, mats.edgeLine));
    }

    if (ricochetEdgePositions.length > 0) {
      const lineGeo = this.trackGeo(new THREE.BufferGeometry());
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(ricochetEdgePositions, 3));
      this.edgesRoot.add(new THREE.LineSegments(lineGeo, mats.ricochetEdge));
    }

    // Build Volatile Fusion Cores (chain-reaction hazards)
    const hazards = def.hazards ?? [];
    if (hazards.length > 0) {
      const capGeo = this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 8));
      const coreGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.88, 8));
      const strutGeo = this.trackGeo(new THREE.BoxGeometry(0.055, 1.0, 0.055));
      for (let i = 0; i < hazards.length; i++) {
        this.addHazardMesh(hazards[i], mats, capGeo, coreGeo, strutGeo);
      }
    }

    // Build Kinetic Impulse Launch Pads
    const pads = def.jumpPads ?? [];
    for (let i = 0; i < pads.length; i++) {
      this.addJumpPadMesh(pads[i], mats);
    }

    // Build Time-Dilated Kinematic Movers (monorail trains, shutters, sky-platforms)
    const movers = def.movers ?? [];
    for (let i = 0; i < movers.length; i++) {
      this.addMoverMesh(movers[i], mats);
    }
    this.updateMovers(0);
  }

  private addHazardMesh(
    h: HazardDef,
    mats: MaterialLibrary,
    capGeo: THREE.BufferGeometry,
    coreGeo: THREE.BufferGeometry,
    strutGeo: THREE.BufferGeometry
  ): void {
    const g = new THREE.Group();
    g.position.set(h.pos[0], h.pos[1], h.pos[2]);

    const bot = new THREE.Mesh(capGeo, mats.weaponObsidian);
    bot.position.y = 0.07;
    bot.castShadow = true;
    g.add(bot);

    const top = new THREE.Mesh(capGeo, mats.weaponObsidian);
    top.position.y = 1.1;
    top.castShadow = true;
    g.add(top);

    const core = new THREE.Mesh(coreGeo, mats.hazardCore);
    core.position.y = 0.59;
    core.castShadow = true;
    g.add(core);

    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const strut = new THREE.Mesh(strutGeo, mats.weaponSteel);
      strut.position.set(Math.cos(a) * 0.29, 0.59, Math.sin(a) * 0.29);
      g.add(strut);
    }

    this.root.add(g);
    this.hazardMeshes.set(h.id, g);
  }

  private addJumpPadMesh(pad: JumpPadDef, mats: MaterialLibrary): void {
    const w = pad.size ? pad.size[0] : 1.9;
    const d = pad.size ? pad.size[1] : 1.9;
    const g = new THREE.Group();
    g.position.set(pad.pos[0], pad.pos[1], pad.pos[2]);

    const baseGeo = this.trackGeo(new THREE.BoxGeometry(w, 0.07, d));
    const base = new THREE.Mesh(baseGeo, mats.weaponObsidian);
    base.position.y = 0.035;
    base.receiveShadow = true;
    g.add(base);

    const baseEdge = this.trackGeo(new THREE.EdgesGeometry(baseGeo));
    const el = new THREE.LineSegments(baseEdge, mats.ricochetEdge);
    el.position.y = 0.035;
    g.add(el);

    const bx = pad.boost[0];
    const bz = pad.boost[2];
    const hSpeed = Math.hypot(bx, bz);

    if (hSpeed > 0.6) {
      // Directional chevron arrows pointing toward launch trajectory
      const yaw = Math.atan2(bx, bz);
      const arrowGroup = new THREE.Group();
      arrowGroup.rotation.y = yaw;
      const barGeo = this.trackGeo(new THREE.BoxGeometry(w * 0.34, 0.025, 0.12));
      for (const zOff of [-0.36, 0.12]) {
        const left = new THREE.Mesh(barGeo, mats.jumpPadMat);
        left.position.set(-w * 0.13, 0.08, zOff);
        left.rotation.y = -0.58;
        arrowGroup.add(left);

        const right = new THREE.Mesh(barGeo, mats.jumpPadMat);
        right.position.set(w * 0.13, 0.08, zOff);
        right.rotation.y = 0.58;
        arrowGroup.add(right);
      }
      g.add(arrowGroup);
    } else {
      // Pure vertical thruster ring pad
      const ringGeo = this.trackGeo(new THREE.BoxGeometry(w * 0.58, 0.025, 0.12));
      const sideGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 0.025, d * 0.58));
      for (const oz of [-d * 0.25, d * 0.25]) {
        const m = new THREE.Mesh(ringGeo, mats.jumpPadMat);
        m.position.set(0, 0.08, oz);
        g.add(m);
      }
      for (const ox of [-w * 0.25, w * 0.25]) {
        const m = new THREE.Mesh(sideGeo, mats.jumpPadMat);
        m.position.set(ox, 0.08, 0);
        g.add(m);
      }
    }

    this.root.add(g);
  }

  private addMoverMesh(m: MoverDef, mats: MaterialLibrary): void {
    const [w, h, d] = m.size;
    const g = new THREE.Group();
    const bodyGeo = this.trackGeo(new THREE.BoxGeometry(w, h, d));
    const edgeGeo = this.trackGeo(new THREE.EdgesGeometry(bodyGeo, 28));

    if (m.lethal) {
      // Streamlined Express Monorail Train Car
      const body = new THREE.Mesh(bodyGeo, mats.wallWhite);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      g.add(new THREE.LineSegments(edgeGeo, mats.edgeLine));

      // Wraparound dark glass cabin stripe
      const winGeo = this.trackGeo(new THREE.BoxGeometry(w * 0.94, h * 0.34, d + 0.04));
      const win = new THREE.Mesh(winGeo, mats.weaponObsidian);
      win.position.y = h * 0.14;
      g.add(win);

      // Steel roof rib
      const roofGeo = this.trackGeo(new THREE.BoxGeometry(w * 0.9, 0.12, d * 0.65));
      const roof = new THREE.Mesh(roofGeo, mats.weaponSteel);
      roof.position.y = h * 0.5 + 0.05;
      g.add(roof);

      // Glowing crimson headlights/taillights on both ends
      const lightGeo = this.trackGeo(new THREE.BoxGeometry(0.12, h * 0.22, d * 0.78));
      const frontL = new THREE.Mesh(lightGeo, mats.enemyCore);
      frontL.position.set(w * 0.5 + 0.03, -h * 0.12, 0);
      g.add(frontL);
      const rearL = new THREE.Mesh(lightGeo, mats.enemyCore);
      rearL.position.set(-w * 0.5 - 0.03, -h * 0.12, 0);
      g.add(rearL);
    } else if (m.rideable) {
      // Aerial Hover Sky-Platform
      const body = new THREE.Mesh(bodyGeo, mats.wallWhite);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      g.add(new THREE.LineSegments(edgeGeo, mats.ricochetEdge));

      // Underside cyan thruster trim
      const thrGeo = this.trackGeo(new THREE.BoxGeometry(w * 0.78, 0.08, d * 0.78));
      const thr = new THREE.Mesh(thrGeo, mats.jumpPadMat);
      thr.position.y = -h * 0.5 - 0.03;
      g.add(thr);
    } else {
      // Armored Reciprocating Blast Shutter
      const body = new THREE.Mesh(bodyGeo, mats.trimDark);
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      g.add(new THREE.LineSegments(edgeGeo, mats.weaponEdge));

      const ribGeo = this.trackGeo(new THREE.BoxGeometry(w * 0.92, 0.16, d + 0.06));
      for (const ry of [-h * 0.26, h * 0.26]) {
        const rib = new THREE.Mesh(ribGeo, mats.weaponSteel);
        rib.position.y = ry;
        g.add(rib);
      }
      const warnGeo = this.trackGeo(new THREE.BoxGeometry(w * 0.96, 0.09, d + 0.08));
      const warn = new THREE.Mesh(warnGeo, mats.enemyCore);
      warn.position.y = -h * 0.5 + 0.08;
      g.add(warn);
    }

    this.root.add(g);
    this.moverMeshes.set(m.id, { def: m, obj: g });
  }

  updateMovers(worldTime: number): void {
    for (const entry of this.moverMeshes.values()) {
      evalMoverCenter(entry.def, worldTime, _moverPos);
      entry.obj.position.set(_moverPos.x, _moverPos.y, _moverPos.z);
    }
  }

  setGlassVisible(id: string, visible: boolean): void {
    const obj = this.glassMeshes.get(id);
    if (obj) obj.visible = visible;
  }

  resetAllGlass(): void {
    for (const obj of this.glassMeshes.values()) {
      obj.visible = true;
    }
  }

  setHazardVisible(id: string, visible: boolean): void {
    const obj = this.hazardMeshes.get(id);
    if (obj) obj.visible = visible;
  }

  resetAllHazards(): void {
    for (const obj of this.hazardMeshes.values()) {
      obj.visible = true;
    }
  }

  clear(): void {
    while (this.edgesRoot.children.length > 0) {
      this.edgesRoot.remove(this.edgesRoot.children[0]);
    }
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.root.add(this.edgesRoot);
    this.glassMeshes.clear();
    this.hazardMeshes.clear();
    this.moverMeshes.clear();
    for (const g of this.disposables) {
      g.dispose();
    }
    this.disposables.length = 0;
  }

  dispose(): void {
    this.clear();
  }
}
