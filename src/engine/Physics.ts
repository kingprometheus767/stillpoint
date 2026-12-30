import { Vector3 } from 'three';
import type { BoxDef, BoxKind, JumpPadDef, LevelDef, MoverDef, RampDef } from '../levels/types.ts';

export interface BoxCollider {
  index: number;
  id: string;
  kind: BoxKind;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  blocksSight: boolean;
  blocksMove: boolean;
  blocksBullets: boolean;
  alive: boolean;
  isHazard?: boolean;
  blastRadius?: number;
  def: BoxDef;
}

export interface MoverCollider {
  def: MoverDef;
  box: BoxCollider;
  cx: number;
  cy: number;
  cz: number;
  dx: number;
  dy: number;
  dz: number;
  sweptMinX: number;
  sweptMinY: number;
  sweptMinZ: number;
  sweptMaxX: number;
  sweptMaxY: number;
  sweptMaxZ: number;
}

export interface RampCollider {
  index: number;
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  y0: number;
  y1: number;
  axis: 'x' | 'z';
  minY: number;
  maxY: number;
  heightAt(x: number, z: number): number;
}

export interface RayHit {
  dist: number;
  nx: number;
  ny: number;
  nz: number;
  x: number;
  y: number;
  z: number;
  box: BoxCollider | null;
  ramp: RampCollider | null;
}

export const RAY_MASK_SOLID = 1;
export const RAY_MASK_GLASS = 2;
export const RAY_MASK_SIGHT = 4; // excludes glass
export const RAY_MASK_BULLET = RAY_MASK_SOLID | RAY_MASK_GLASS;

const CELL_SIZE = 2.0;

export function createRayHit(): RayHit {
  return { dist: Infinity, nx: 0, ny: 1, nz: 0, x: 0, y: 0, z: 0, box: null, ramp: null };
}

/** Deterministic kinematic mover evaluation shared by headless physics and rendering/replay */
export function evalMoverCenter(
  def: MoverDef,
  worldTime: number,
  out: { x: number; y: number; z: number }
): void {
  const p = Math.max(0.1, def.period);
  const raw = (worldTime / p + (def.phase ?? 0)) % 1;
  const u = raw < 0 ? raw + 1 : raw;
  const t = def.mode === 'pingpong' ? 0.5 - 0.5 * Math.cos(u * Math.PI * 2) : u;
  out.x = def.from[0] + (def.to[0] - def.from[0]) * t;
  out.y = def.from[1] + (def.to[1] - def.from[1]) * t;
  out.z = def.from[2] + (def.to[2] - def.from[2]) * t;
}

const _moverTmp = { x: 0, y: 0, z: 0 };

export class PhysicsWorld {
  readonly boxes: BoxCollider[] = [];
  readonly ramps: RampCollider[] = [];
  readonly glassById = new Map<string, BoxCollider>();
  readonly hazardById = new Map<string, BoxCollider>();
  readonly jumpPads: JumpPadDef[] = [];
  readonly movers: MoverCollider[] = [];
  minX = -20;
  minZ = -20;
  maxX = 20;
  maxZ = 20;

  private gridW = 1;
  private gridH = 1;
  private cells: number[][] = [];
  private rampCells: number[][] = [];
  private queryStamp = 1;
  private boxStamp: Int32Array = new Int32Array(0);

  build(def: LevelDef): void {
    this.boxes.length = 0;
    this.ramps.length = 0;
    this.glassById.clear();
    this.hazardById.clear();
    this.jumpPads.length = 0;
    this.movers.length = 0;

    this.minX = def.bounds.min[0] - 2;
    this.minZ = def.bounds.min[2] - 2;
    this.maxX = def.bounds.max[0] + 2;
    this.maxZ = def.bounds.max[2] + 2;

    this.gridW = Math.max(1, Math.ceil((this.maxX - this.minX) / CELL_SIZE));
    this.gridH = Math.max(1, Math.ceil((this.maxZ - this.minZ) / CELL_SIZE));
    this.cells = Array.from({ length: this.gridW * this.gridH }, () => []);
    this.rampCells = Array.from({ length: this.gridW * this.gridH }, () => []);

    for (let i = 0; i < def.boxes.length; i++) {
      const b = def.boxes[i];
      const isGlass = b.kind === 'glass';
      const isBeam = b.kind === 'beam';
      const isTrim = b.kind === 'trim';
      const col: BoxCollider = {
        index: this.boxes.length,
        id: b.id ?? `box_${i}`,
        kind: b.kind,
        minX: b.min[0],
        minY: b.min[1],
        minZ: b.min[2],
        maxX: b.max[0],
        maxY: b.max[1],
        maxZ: b.max[2],
        blocksSight: !isGlass && !isBeam && !isTrim,
        blocksMove: !isBeam && !isTrim,
        blocksBullets: !isBeam && !isTrim,
        alive: true,
        def: b,
      };
      this.boxes.push(col);
      if (isGlass) {
        this.glassById.set(col.id, col);
      }
      if (col.blocksMove || col.blocksBullets || col.blocksSight) {
        this.insertBox(col);
      }
    }

    // Volatile fusion cores (hazards)
    const hazards = def.hazards ?? [];
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      const bDef: BoxDef = {
        id: h.id,
        min: [h.pos[0] - 0.38, h.pos[1], h.pos[2] - 0.38],
        max: [h.pos[0] + 0.38, h.pos[1] + 1.18, h.pos[2] + 0.38],
        kind: 'cover',
      };
      const col: BoxCollider = {
        index: this.boxes.length,
        id: h.id,
        kind: 'cover',
        minX: bDef.min[0],
        minY: bDef.min[1],
        minZ: bDef.min[2],
        maxX: bDef.max[0],
        maxY: bDef.max[1],
        maxZ: bDef.max[2],
        blocksSight: false,
        blocksMove: true,
        blocksBullets: true,
        alive: true,
        isHazard: true,
        blastRadius: h.blastRadius ?? 5.2,
        def: bDef,
      };
      this.boxes.push(col);
      this.insertBox(col);
      this.hazardById.set(h.id, col);
    }

    // Kinetic impulse launch pads
    if (def.jumpPads) {
      for (let i = 0; i < def.jumpPads.length; i++) {
        this.jumpPads.push(def.jumpPads[i]);
      }
    }

    // Time-dilated kinematic movers (trains, shutters, sky-platforms)
    const movers = def.movers ?? [];
    for (let i = 0; i < movers.length; i++) {
      const m = movers[i];
      const hx = m.size[0] * 0.5;
      const hy = m.size[1] * 0.5;
      const hz = m.size[2] * 0.5;
      const bDef: BoxDef = {
        id: m.id,
        min: [m.from[0] - hx, m.from[1] - hy, m.from[2] - hz],
        max: [m.from[0] + hx, m.from[1] + hy, m.from[2] + hz],
        kind: m.rideable ? 'floor' : 'wall',
        finish: m.finish ?? 'dark',
      };
      const box: BoxCollider = {
        index: this.boxes.length + i,
        id: m.id,
        kind: bDef.kind,
        minX: bDef.min[0],
        minY: bDef.min[1],
        minZ: bDef.min[2],
        maxX: bDef.max[0],
        maxY: bDef.max[1],
        maxZ: bDef.max[2],
        blocksSight: true,
        blocksMove: true,
        blocksBullets: true,
        alive: true,
        def: bDef,
      };
      this.movers.push({
        def: m,
        box,
        cx: m.from[0],
        cy: m.from[1],
        cz: m.from[2],
        dx: 0,
        dy: 0,
        dz: 0,
        sweptMinX: Math.min(m.from[0], m.to[0]) - hx,
        sweptMinY: Math.min(m.from[1], m.to[1]) - hy,
        sweptMinZ: Math.min(m.from[2], m.to[2]) - hz,
        sweptMaxX: Math.max(m.from[0], m.to[0]) + hx,
        sweptMaxY: Math.max(m.from[1], m.to[1]) + hy,
        sweptMaxZ: Math.max(m.from[2], m.to[2]) + hz,
      });
    }
    this.updateMovers(0);
    for (let i = 0; i < this.movers.length; i++) {
      this.movers[i].dx = 0;
      this.movers[i].dy = 0;
      this.movers[i].dz = 0;
    }

    for (let i = 0; i < def.ramps.length; i++) {
      const r: RampDef = def.ramps[i];
      const col: RampCollider = {
        index: this.ramps.length,
        minX: r.min[0],
        minZ: r.min[1],
        maxX: r.max[0],
        maxZ: r.max[1],
        y0: r.y0,
        y1: r.y1,
        axis: r.axis,
        minY: Math.min(r.y0, r.y1),
        maxY: Math.max(r.y0, r.y1),
        heightAt(x: number, z: number): number {
          if (this.axis === 'x') {
            const t = Math.max(0, Math.min(1, (x - this.minX) / Math.max(1e-5, this.maxX - this.minX)));
            return this.y0 + (this.y1 - this.y0) * t;
          } else {
            const t = Math.max(0, Math.min(1, (z - this.minZ) / Math.max(1e-5, this.maxZ - this.minZ)));
            return this.y0 + (this.y1 - this.y0) * t;
          }
        },
      };
      this.ramps.push(col);
      this.insertRamp(col);
    }

    this.boxStamp = new Int32Array(this.boxes.length + this.movers.length + 4);
  }

  resetGlass(): void {
    for (const g of this.glassById.values()) {
      g.alive = true;
    }
  }

  breakGlass(id: string): BoxCollider | null {
    const g = this.glassById.get(id);
    if (!g || !g.alive) return null;
    g.alive = false;
    return g;
  }

  detonateHazard(id: string): BoxCollider | null {
    const h = this.hazardById.get(id);
    if (!h || !h.alive) return null;
    h.alive = false;
    return h;
  }

  updateMovers(worldTime: number): void {
    for (let i = 0; i < this.movers.length; i++) {
      const m = this.movers[i];
      const prevX = m.cx;
      const prevY = m.cy;
      const prevZ = m.cz;
      evalMoverCenter(m.def, worldTime, _moverTmp);
      m.cx = _moverTmp.x;
      m.cy = _moverTmp.y;
      m.cz = _moverTmp.z;
      const ddx = m.cx - prevX;
      const ddy = m.cy - prevY;
      const ddz = m.cz - prevZ;
      if (Math.hypot(ddx, ddy, ddz) > 6) {
        // Loop wrap teleport — don't fling riders
        m.dx = 0;
        m.dy = 0;
        m.dz = 0;
      } else {
        m.dx = ddx;
        m.dy = ddy;
        m.dz = ddz;
      }
      const hx = m.def.size[0] * 0.5;
      const hy = m.def.size[1] * 0.5;
      const hz = m.def.size[2] * 0.5;
      m.box.minX = m.cx - hx;
      m.box.maxX = m.cx + hx;
      m.box.minY = m.cy - hy;
      m.box.maxY = m.cy + hy;
      m.box.minZ = m.cz - hz;
      m.box.maxZ = m.cz + hz;
    }
  }

  standingMover(x: number, z: number, feetY: number, radius: number): MoverCollider | null {
    for (let i = 0; i < this.movers.length; i++) {
      const m = this.movers[i];
      if (!m.def.rideable) continue;
      if (Math.abs(feetY - m.box.maxY) > 0.22) continue;
      if (
        x >= m.box.minX - radius * 0.5 &&
        x <= m.box.maxX + radius * 0.5 &&
        z >= m.box.minZ - radius * 0.5 &&
        z <= m.box.maxZ + radius * 0.5
      ) {
        return m;
      }
    }
    return null;
  }

  overlapsMoverSwept(x: number, y: number, z: number, pad: number): boolean {
    for (let i = 0; i < this.movers.length; i++) {
      const m = this.movers[i];
      if (
        x >= m.sweptMinX - pad &&
        x <= m.sweptMaxX + pad &&
        z >= m.sweptMinZ - pad &&
        z <= m.sweptMaxZ + pad &&
        y + 1.8 > m.sweptMinY &&
        y < m.sweptMaxY + 0.35
      ) {
        return true;
      }
    }
    return false;
  }

  private cellX(x: number): number {
    return Math.max(0, Math.min(this.gridW - 1, Math.floor((x - this.minX) / CELL_SIZE)));
  }

  private cellZ(z: number): number {
    return Math.max(0, Math.min(this.gridH - 1, Math.floor((z - this.minZ) / CELL_SIZE)));
  }

  private insertBox(col: BoxCollider): void {
    const cx0 = this.cellX(col.minX);
    const cx1 = this.cellX(col.maxX);
    const cz0 = this.cellZ(col.minZ);
    const cz1 = this.cellZ(col.maxZ);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        this.cells[cz * this.gridW + cx].push(col.index);
      }
    }
  }

  private insertRamp(col: RampCollider): void {
    const cx0 = this.cellX(col.minX);
    const cx1 = this.cellX(col.maxX);
    const cz0 = this.cellZ(col.minZ);
    const cz1 = this.cellZ(col.maxZ);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        this.rampCells[cz * this.gridW + cx].push(col.index);
      }
    }
  }

  groundHeight(x: number, z: number, feetY: number, stepH: number, radius: number): number {
    let best = 0;
    const maxTop = feetY + stepH;
    const cx0 = this.cellX(x - radius);
    const cx1 = this.cellX(x + radius);
    const cz0 = this.cellZ(z - radius);
    const cz1 = this.cellZ(z + radius);
    const stamp = ++this.queryStamp;

    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const list = this.cells[cz * this.gridW + cx];
        for (let i = 0; i < list.length; i++) {
          const bi = list[i];
          if (this.boxStamp[bi] === stamp) continue;
          this.boxStamp[bi] = stamp;
          const b = this.boxes[bi];
          if (!b.alive || !b.blocksMove || b.kind === 'glass') continue;
          if (b.maxY <= maxTop && b.maxY > best) {
            const qx = Math.max(b.minX, Math.min(b.maxX, x));
            const qz = Math.max(b.minZ, Math.min(b.maxZ, z));
            const dx = x - qx;
            const dz = z - qz;
            if (dx * dx + dz * dz <= radius * radius * 0.65) {
              best = b.maxY;
            }
          }
        }
      }
    }

    // Dynamic movers (rideable sky-platforms, train roofs)
    for (let i = 0; i < this.movers.length; i++) {
      const b = this.movers[i].box;
      if (b.maxY <= maxTop && b.maxY > best) {
        const qx = Math.max(b.minX, Math.min(b.maxX, x));
        const qz = Math.max(b.minZ, Math.min(b.maxZ, z));
        const dx = x - qx;
        const dz = z - qz;
        if (dx * dx + dz * dz <= radius * radius * 0.65) {
          best = b.maxY;
        }
      }
    }

    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const rlist = this.rampCells[cz * this.gridW + cx];
        for (let i = 0; i < rlist.length; i++) {
          const r = this.ramps[rlist[i]];
          const qx = Math.max(r.minX, Math.min(r.maxX, x));
          const qz = Math.max(r.minZ, Math.min(r.maxZ, z));
          const dx = x - qx;
          const dz = z - qz;
          if (dx * dx + dz * dz <= radius * radius * 0.5) {
            const h = r.heightAt(qx, qz);
            if (h <= maxTop && h > best) {
              best = h;
            }
          }
        }
      }
    }

    return best;
  }

  ceilingHeight(x: number, z: number, feetY: number, headY: number, radius: number): number {
    let best = Infinity;
    const cx0 = this.cellX(x - radius);
    const cx1 = this.cellX(x + radius);
    const cz0 = this.cellZ(z - radius);
    const cz1 = this.cellZ(z + radius);
    const stamp = ++this.queryStamp;

    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const list = this.cells[cz * this.gridW + cx];
        for (let i = 0; i < list.length; i++) {
          const bi = list[i];
          if (this.boxStamp[bi] === stamp) continue;
          this.boxStamp[bi] = stamp;
          const b = this.boxes[bi];
          if (!b.alive || !b.blocksMove || b.kind === 'glass') continue;
          if (b.minY >= feetY + 0.5 && b.minY <= headY + 0.5 && b.minY < best) {
            const qx = Math.max(b.minX, Math.min(b.maxX, x));
            const qz = Math.max(b.minZ, Math.min(b.maxZ, z));
            const dx = x - qx;
            const dz = z - qz;
            if (dx * dx + dz * dz <= radius * radius * 0.7) {
              best = b.minY;
            }
          }
        }
      }
    }

    for (let i = 0; i < this.movers.length; i++) {
      const b = this.movers[i].box;
      if (b.minY >= feetY + 0.5 && b.minY <= headY + 0.5 && b.minY < best) {
        const qx = Math.max(b.minX, Math.min(b.maxX, x));
        const qz = Math.max(b.minZ, Math.min(b.maxZ, z));
        const dx = x - qx;
        const dz = z - qz;
        if (dx * dx + dz * dz <= radius * radius * 0.7) {
          best = b.minY;
        }
      }
    }
    return best;
  }

  private pushOutBox(b: BoxCollider, pos: Vector3, radius: number, minCheckY: number, headY: number): void {
    if (!b.alive || !b.blocksMove) return;
    if (b.maxY <= minCheckY || b.minY >= headY) return;

    const qx = Math.max(b.minX, Math.min(b.maxX, pos.x));
    const qz = Math.max(b.minZ, Math.min(b.maxZ, pos.z));
    const dx = pos.x - qx;
    const dz = pos.z - qz;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) return;

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    } else {
      const dLeft = pos.x - b.minX;
      const dRight = b.maxX - pos.x;
      const dBack = pos.z - b.minZ;
      const dFront = b.maxZ - pos.z;
      const minD = Math.min(dLeft, dRight, dBack, dFront);
      if (minD === dLeft) pos.x = b.minX - radius;
      else if (minD === dRight) pos.x = b.maxX + radius;
      else if (minD === dBack) pos.z = b.minZ - radius;
      else pos.z = b.maxZ + radius;
    }
  }

  resolveCapsuleXZ(pos: Vector3, radius: number, feetY: number, headY: number, stepH: number): void {
    const minCheckY = feetY + stepH;
    for (let iter = 0; iter < 3; iter++) {
      const cx0 = this.cellX(pos.x - radius - 0.1);
      const cx1 = this.cellX(pos.x + radius + 0.1);
      const cz0 = this.cellZ(pos.z - radius - 0.1);
      const cz1 = this.cellZ(pos.z + radius + 0.1);
      const stamp = ++this.queryStamp;

      for (let cz = cz0; cz <= cz1; cz++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const list = this.cells[cz * this.gridW + cx];
          for (let i = 0; i < list.length; i++) {
            const bi = list[i];
            if (this.boxStamp[bi] === stamp) continue;
            this.boxStamp[bi] = stamp;
            this.pushOutBox(this.boxes[bi], pos, radius, minCheckY, headY);
          }
        }
      }

      for (let i = 0; i < this.movers.length; i++) {
        this.pushOutBox(this.movers[i].box, pos, radius, minCheckY, headY);
      }

      // Ramps push only where ramp surface is higher than stepH above feet
      for (let i = 0; i < this.ramps.length; i++) {
        const r = this.ramps[i];
        if (pos.x + radius < r.minX || pos.x - radius > r.maxX || pos.z + radius < r.minZ || pos.z - radius > r.maxZ) {
          continue;
        }
        const qx = Math.max(r.minX, Math.min(r.maxX, pos.x));
        const qz = Math.max(r.minZ, Math.min(r.maxZ, pos.z));
        const h = r.heightAt(qx, qz);
        if (h <= minCheckY) continue;
        if (feetY >= h - stepH - 0.15) continue;
        const dx = pos.x - qx;
        const dz = pos.z - qz;
        const distSq = dx * dx + dz * dz;
        if (distSq > 1e-8 && distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        }
      }
    }
  }

  hasClearance(x: number, y: number, z: number, radius: number, height: number, includeGlass = true): boolean {
    const minY = y + 0.46;
    const maxY = y + height;
    const cx0 = this.cellX(x - radius);
    const cx1 = this.cellX(x + radius);
    const cz0 = this.cellZ(z - radius);
    const cz1 = this.cellZ(z + radius);
    const stamp = ++this.queryStamp;

    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const list = this.cells[cz * this.gridW + cx];
        for (let i = 0; i < list.length; i++) {
          const bi = list[i];
          if (this.boxStamp[bi] === stamp) continue;
          this.boxStamp[bi] = stamp;
          const b = this.boxes[bi];
          if (!b.alive || !b.blocksMove) continue;
          if (!includeGlass && b.kind === 'glass') continue;
          if (b.maxY <= minY || b.minY >= maxY) continue;
          const qx = Math.max(b.minX, Math.min(b.maxX, x));
          const qz = Math.max(b.minZ, Math.min(b.maxZ, z));
          const dx = x - qx;
          const dz = z - qz;
          if (dx * dx + dz * dz < radius * radius) {
            return false;
          }
        }
      }
    }
    return true;
  }

  private testRayBox(
    b: BoxCollider,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    invX: number,
    invY: number,
    invZ: number,
    includeGlass: boolean,
    isSight: boolean,
    outHit: RayHit
  ): boolean {
    if (!b.alive) return false;
    if (b.kind === 'glass') {
      if (!includeGlass || isSight) return false;
    } else {
      if (isSight && !b.blocksSight) return false;
      if (!isSight && !b.blocksBullets) return false;
    }

    let tmin = 0;
    let tmax = outHit.dist;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    const tx1 = (b.minX - ox) * invX;
    const tx2 = (b.maxX - ox) * invX;
    const txmin = Math.min(tx1, tx2);
    const txmax = Math.max(tx1, tx2);
    if (txmin > tmin) {
      tmin = txmin;
      nx = dx > 0 ? -1 : 1;
      ny = 0;
      nz = 0;
    }
    tmax = Math.min(tmax, txmax);
    if (tmin > tmax) return false;

    const ty1 = (b.minY - oy) * invY;
    const ty2 = (b.maxY - oy) * invY;
    const tymin = Math.min(ty1, ty2);
    const tymax = Math.max(ty1, ty2);
    if (tymin > tmin) {
      tmin = tymin;
      nx = 0;
      ny = dy > 0 ? -1 : 1;
      nz = 0;
    }
    tmax = Math.min(tmax, tymax);
    if (tmin > tmax) return false;

    const tz1 = (b.minZ - oz) * invZ;
    const tz2 = (b.maxZ - oz) * invZ;
    const tzmin = Math.min(tz1, tz2);
    const tzmax = Math.max(tz1, tz2);
    if (tzmin > tmin) {
      tmin = tzmin;
      nx = 0;
      ny = 0;
      nz = dz > 0 ? -1 : 1;
    }
    tmax = Math.min(tmax, tzmax);
    if (tmin > tmax) return false;

    if (tmin > 1e-5 && tmin < outHit.dist) {
      outHit.dist = tmin;
      outHit.nx = nx;
      outHit.ny = ny;
      outHit.nz = nz;
      outHit.box = b;
      outHit.ramp = null;
      return true;
    }
    return false;
  }

  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    mask: number,
    outHit: RayHit
  ): boolean {
    outHit.dist = maxDist;
    outHit.box = null;
    outHit.ramp = null;
    let hit = false;

    const invX = Math.abs(dx) > 1e-8 ? 1 / dx : 1e12;
    const invY = Math.abs(dy) > 1e-8 ? 1 / dy : 1e12;
    const invZ = Math.abs(dz) > 1e-8 ? 1 / dz : 1e12;

    const includeGlass = (mask & RAY_MASK_GLASS) !== 0;
    const isSight = (mask & RAY_MASK_SIGHT) !== 0;

    const ex = ox + dx * maxDist;
    const ez = oz + dz * maxDist;
    const cx0 = this.cellX(Math.min(ox, ex) - 0.5);
    const cx1 = this.cellX(Math.max(ox, ex) + 0.5);
    const cz0 = this.cellZ(Math.min(oz, ez) - 0.5);
    const cz1 = this.cellZ(Math.max(oz, ez) + 0.5);
    const stamp = ++this.queryStamp;

    if (dy < -1e-6 && oy >= 0) {
      const t = -oy / dy;
      if (t >= 0 && t < outHit.dist) {
        outHit.dist = t;
        outHit.nx = 0;
        outHit.ny = 1;
        outHit.nz = 0;
        outHit.box = null;
        outHit.ramp = null;
        hit = true;
      }
    }

    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const list = this.cells[cz * this.gridW + cx];
        for (let i = 0; i < list.length; i++) {
          const bi = list[i];
          if (this.boxStamp[bi] === stamp) continue;
          this.boxStamp[bi] = stamp;
          if (this.testRayBox(this.boxes[bi], ox, oy, oz, dx, dy, dz, invX, invY, invZ, includeGlass, isSight, outHit)) {
            hit = true;
          }
        }
      }
    }

    // Dynamic movers (trains, shutters, sky-platforms)
    for (let i = 0; i < this.movers.length; i++) {
      if (this.testRayBox(this.movers[i].box, ox, oy, oz, dx, dy, dz, invX, invY, invZ, includeGlass, isSight, outHit)) {
        hit = true;
      }
    }

    // Ramps: slope plane intersection inside XZ footprint
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const len = r.axis === 'x' ? r.maxX - r.minX : r.maxZ - r.minZ;
      if (len < 1e-5) continue;
      const slope = (r.y1 - r.y0) / len;
      const pnx = r.axis === 'x' ? -slope : 0;
      const pny = 1;
      const pnz = r.axis === 'z' ? -slope : 0;
      const denom = dx * pnx + dy * pny + dz * pnz;
      if (Math.abs(denom) > 1e-6) {
        const refVal = r.axis === 'x' ? r.minX : r.minZ;
        const currVal = r.axis === 'x' ? ox : oz;
        const numer = r.y0 + slope * (currVal - refVal) - oy;
        const t = numer / denom;
        if (t > 1e-5 && t < outHit.dist) {
          const hx = ox + dx * t;
          const hz = oz + dz * t;
          if (hx >= r.minX && hx <= r.maxX && hz >= r.minZ && hz <= r.maxZ) {
            const nLen = Math.hypot(pnx, pny, pnz);
            outHit.dist = t;
            outHit.nx = pnx / nLen;
            outHit.ny = pny / nLen;
            outHit.nz = pnz / nLen;
            outHit.box = null;
            outHit.ramp = r;
            hit = true;
          }
        }
      }
    }

    if (hit) {
      outHit.x = ox + dx * outHit.dist;
      outHit.y = oy + dy * outHit.dist;
      outHit.z = oz + dz * outHit.dist;
    }
    return hit;
  }

  private tempHit = createRayHit();

  hasLOS(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ignoreGlass: boolean): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-4) return true;
    const inv = 1 / dist;
    const mask = ignoreGlass ? RAY_MASK_SIGHT : RAY_MASK_BULLET;
    return !this.raycast(ax, ay, az, dx * inv, dy * inv, dz * inv, dist - 0.05, mask, this.tempHit);
  }
}

export function segmentSphereHit(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const vz = bz - az;
  const wx = ax - cx;
  const wy = ay - cy;
  const wz = az - cz;
  const vv = vx * vx + vy * vy + vz * vz;
  if (vv < 1e-10) {
    return wx * wx + wy * wy + wz * wz <= radius * radius ? 0 : -1;
  }
  const t = Math.max(0, Math.min(1, -(wx * vx + wy * vy + wz * vz) / vv));
  const px = ax + vx * t - cx;
  const py = ay + vy * t - cy;
  const pz = az + vz * t - cz;
  return px * px + py * py + pz * pz <= radius * radius ? t : -1;
}

export function segmentCapsuleHit(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cFeetY: number,
  cHeadY: number,
  cz: number,
  radius: number
): number {
  const y0 = cFeetY + radius * 0.5;
  const y1 = Math.max(y0, cHeadY - radius * 0.5);
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vLenSq = (y1 - y0) * (y1 - y0);
  const a = ux * ux + uy * uy + uz * uz;
  if (a < 1e-10) {
    const cy = Math.max(y0, Math.min(y1, ay));
    const dx = ax - cx;
    const dy = ay - cy;
    const dz = az - cz;
    return dx * dx + dy * dy + dz * dz <= radius * radius ? 0 : -1;
  }
  const b = uy * (y1 - y0);
  const wx = ax - cx;
  const wy = ay - y0;
  const wz = az - cz;
  const d = ux * wx + uy * wy + uz * wz;
  const e = wy * (y1 - y0);
  const denom = a * vLenSq - b * b;
  let s = 0;
  if (denom > 1e-8) {
    s = Math.max(0, Math.min(1, (b * e - vLenSq * d) / denom));
  } else {
    s = Math.max(0, Math.min(1, -d / a));
  }
  const cy = Math.max(
    y0,
    Math.min(y1, y0 + (y1 - y0) * (vLenSq > 1e-8 ? Math.max(0, Math.min(1, (b * s + e) / vLenSq)) : 0))
  );
  const px = ax + ux * s - cx;
  const py = ay + uy * s - cy;
  const pz = az + uz * s - cz;
  return px * px + py * py + pz * pz <= radius * radius ? s : -1;
}
