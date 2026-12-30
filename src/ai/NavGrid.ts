import { Vector3 } from 'three';
import type { BoxCollider, PhysicsWorld } from '../engine/Physics.ts';
import type { LevelDef } from '../levels/types.ts';

export type CoverType = 'none' | 'half' | 'full' | 'corner';

export interface NavNode {
  id: number;
  cx: number;
  cz: number;
  x: number;
  y: number;
  z: number;
  neighbors: number[];
  costs: number[];
  coverType: CoverType;
  coverDirX: number;
  coverDirZ: number;
  peekSideX: number;
  peekSideZ: number;
}

const CELL = 0.5;
const CLEAR_RADIUS = 0.34;
const CLEAR_HEIGHT = 1.75;
const STEP_MAX = 0.55;

const DIRS_8: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export class NavGrid {
  nodes: NavNode[] = [];
  coverNodes: NavNode[] = [];
  minX = -20;
  minZ = -20;
  width = 1;
  depth = 1;
  private cellBuckets: number[][] = [];
  private physics!: PhysicsWorld;

  build(def: LevelDef, physics: PhysicsWorld): void {
    this.physics = physics;
    this.nodes = [];
    this.coverNodes = [];
    this.minX = def.bounds.min[0];
    this.minZ = def.bounds.min[2];
    const maxX = def.bounds.max[0];
    const maxZ = def.bounds.max[2];

    this.width = Math.ceil((maxX - this.minX) / CELL);
    this.depth = Math.ceil((maxZ - this.minZ) / CELL);
    this.cellBuckets = Array.from({ length: this.width * this.depth }, () => []);

    // Generate candidate heights per cell: ground 0, walkable box tops, ramp heights
    for (let cz = 0; cz < this.depth; cz++) {
      const z = this.minZ + (cz + 0.5) * CELL;
      for (let cx = 0; cx < this.width; cx++) {
        const x = this.minX + (cx + 0.5) * CELL;
        const heights: number[] = [];

        // Ramp check takes priority near ramp footprint
        let onRamp = false;
        for (let r = 0; r < physics.ramps.length; r++) {
          const ramp = physics.ramps[r];
          if (x >= ramp.minX && x <= ramp.maxX && z >= ramp.minZ && z <= ramp.maxZ) {
            heights.push(ramp.heightAt(x, z));
            onRamp = true;
          }
        }

        // Ground floor
        if (!onRamp) {
          heights.push(0);
        }

        // Elevated walkable surfaces (floors/balconies/platforms >= 0.35m up to 7.5m)
        for (let bi = 0; bi < physics.boxes.length; bi++) {
          const b = physics.boxes[bi];
          if (!b.blocksMove || b.isHazard || b.kind === 'glass' || b.kind === 'wall' || b.kind === 'pillar' || b.kind === 'ricochet') continue;
          if (b.maxY < 0.35 || b.maxY > 7.5) continue;
          // Exclude narrow half-cover blocks from being walkable tops unless wide enough (>= 1.8m both ways)
          const bw = b.maxX - b.minX;
          const bd = b.maxZ - b.minZ;
          if (b.kind === 'cover' && (bw < 1.8 || bd < 1.8)) continue;
          if (x >= b.minX + 0.1 && x <= b.maxX - 0.1 && z >= b.minZ + 0.1 && z <= b.maxZ - 0.1) {
            // Deduplicate close heights
            let dup = false;
            for (const h of heights) {
              if (Math.abs(h - b.maxY) < 0.25) {
                dup = true;
                break;
              }
            }
            if (!dup) heights.push(b.maxY);
          }
        }

        for (const h of heights) {
          if (!physics.hasClearance(x, h, z, CLEAR_RADIUS, CLEAR_HEIGHT, true)) continue;
          if (physics.overlapsMoverSwept(x, h, z, CLEAR_RADIUS + 0.15)) continue;
          const id = this.nodes.length;
          const node: NavNode = {
            id,
            cx,
            cz,
            x,
            y: h,
            z,
            neighbors: [],
            costs: [],
            coverType: 'none',
            coverDirX: 0,
            coverDirZ: 0,
            peekSideX: 0,
            peekSideZ: 0,
          };
          this.nodes.push(node);
          this.cellBuckets[cz * this.width + cx].push(id);
        }
      }
    }

    // Connect 8-neighbors with |dh| <= STEP_MAX and no corner cutting
    for (let i = 0; i < this.nodes.length; i++) {
      this.connectNode(this.nodes[i]);
    }

    // Tag cover nodes
    this.tagAllCover();
  }

  private connectNode(a: NavNode): void {
    a.neighbors.length = 0;
    a.costs.length = 0;
    for (let d = 0; d < 8; d++) {
      const [dx, dz] = DIRS_8[d];
      const ncx = a.cx + dx;
      const ncz = a.cz + dz;
      if (ncx < 0 || ncx >= this.width || ncz < 0 || ncz >= this.depth) continue;
      const bucket = this.cellBuckets[ncz * this.width + ncx];
      for (let bi = 0; bi < bucket.length; bi++) {
        const b = this.nodes[bucket[bi]];
        if (Math.abs(b.y - a.y) > STEP_MAX) continue;
        // Diagonal requires both orthogonal neighbors to exist at compatible height
        if (dx !== 0 && dz !== 0) {
          if (!this.hasCompatibleInCell(a.cx + dx, a.cz, a.y, b.y)) continue;
          if (!this.hasCompatibleInCell(a.cx, a.cz + dz, a.y, b.y)) continue;
        }
        const dist = Math.hypot(b.x - a.x, b.z - a.z) + Math.abs(b.y - a.y) * 0.5;
        a.neighbors.push(b.id);
        a.costs.push(dist);
      }
    }
  }

  private hasCompatibleInCell(cx: number, cz: number, ya: number, yb: number): boolean {
    if (cx < 0 || cx >= this.width || cz < 0 || cz >= this.depth) return false;
    const bucket = this.cellBuckets[cz * this.width + cx];
    for (let i = 0; i < bucket.length; i++) {
      const n = this.nodes[bucket[i]];
      if (Math.abs(n.y - ya) <= STEP_MAX && Math.abs(n.y - yb) <= STEP_MAX) return true;
    }
    return false;
  }

  onGlassBroken(box: BoxCollider): void {
    // Re-add newly cleared nodes around the broken glass box and reconnect neighbors
    const cx0 = Math.max(0, Math.floor((box.minX - 1.0 - this.minX) / CELL));
    const cx1 = Math.min(this.width - 1, Math.floor((box.maxX + 1.0 - this.minX) / CELL));
    const cz0 = Math.max(0, Math.floor((box.minZ - 1.0 - this.minZ) / CELL));
    const cz1 = Math.min(this.depth - 1, Math.floor((box.maxZ + 1.0 - this.minZ) / CELL));

    const touched: NavNode[] = [];
    for (let cz = cz0; cz <= cz1; cz++) {
      const z = this.minZ + (cz + 0.5) * CELL;
      for (let cx = cx0; cx <= cx1; cx++) {
        const x = this.minX + (cx + 0.5) * CELL;
        const bucket = this.cellBuckets[cz * this.width + cx];
        if (bucket.length === 0) {
          const h = box.minY;
          if (
            this.physics.hasClearance(x, h, z, CLEAR_RADIUS, CLEAR_HEIGHT, true) &&
            !this.physics.overlapsMoverSwept(x, h, z, CLEAR_RADIUS + 0.15)
          ) {
            const node: NavNode = {
              id: this.nodes.length,
              cx,
              cz,
              x,
              y: h,
              z,
              neighbors: [],
              costs: [],
              coverType: 'none',
              coverDirX: 0,
              coverDirZ: 0,
              peekSideX: 0,
              peekSideZ: 0,
            };
            this.nodes.push(node);
            bucket.push(node.id);
            touched.push(node);
          }
        } else {
          for (const id of bucket) touched.push(this.nodes[id]);
        }
      }
    }

    // Reconnect touched cells and their ring
    for (const n of touched) {
      this.connectNode(n);
      for (const nbId of n.neighbors) {
        const nb = this.nodes[nbId];
        if (!nb.neighbors.includes(n.id)) {
          nb.neighbors.push(n.id);
          nb.costs.push(Math.hypot(nb.x - n.x, nb.z - n.z) + Math.abs(nb.y - n.y) * 0.5);
        }
      }
    }
  }

  onHazardDetonated(box: BoxCollider): void {
    this.onGlassBroken(box);
  }

  private sampleCoverHeight(x: number, y: number, z: number): number {
    let maxH = 0;
    for (let i = 0; i < this.physics.boxes.length; i++) {
      const b = this.physics.boxes[i];
      if (!b.alive || !b.blocksSight || b.kind === 'floor' || b.kind === 'trim' || b.kind === 'beam') continue;
      if (b.minY > y + 0.5 || b.maxY <= y + 0.5) continue;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        const h = b.maxY - y;
        if (h > maxH) maxH = h;
      }
    }
    return maxH;
  }

  private tagAllCover(): void {
    this.coverNodes = [];
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      let bestH = 0;
      let bestDX = 0;
      let bestDZ = 0;

      for (let d = 0; d < 8; d++) {
        const [dx, dz] = DIRS_8[d];
        const len = Math.hypot(dx, dz);
        const ux = dx / len;
        const uz = dz / len;
        const sx = n.x + ux * 0.72;
        const sz = n.z + uz * 0.72;
        const ch = this.sampleCoverHeight(sx, n.y, sz);
        if (ch > bestH) {
          bestH = ch;
          bestDX = ux;
          bestDZ = uz;
        }
      }

      if (bestH >= 0.78 && bestH < 1.5) {
        n.coverType = 'half';
        n.coverDirX = bestDX;
        n.coverDirZ = bestDZ;
        this.coverNodes.push(n);
      } else if (bestH >= 1.5) {
        n.coverType = 'full';
        n.coverDirX = bestDX;
        n.coverDirZ = bestDZ;
        // Check if corner (cover opens up 1.0m along ±tangent)
        const tx = -bestDZ;
        const tz = bestDX;
        const hLeft = this.sampleCoverHeight(n.x + bestDX * 0.72 - tx * 1.0, n.y, n.z + bestDZ * 0.72 - tz * 1.0);
        const hRight = this.sampleCoverHeight(n.x + bestDX * 0.72 + tx * 1.0, n.y, n.z + bestDZ * 0.72 + tz * 1.0);
        if (hLeft < 0.75 && hRight >= 1.2) {
          n.coverType = 'corner';
          n.peekSideX = -tx;
          n.peekSideZ = -tz;
        } else if (hRight < 0.75 && hLeft >= 1.2) {
          n.coverType = 'corner';
          n.peekSideX = tx;
          n.peekSideZ = tz;
        } else if (hLeft < 0.75 && hRight < 0.75) {
          n.coverType = 'corner';
          n.peekSideX = tx;
          n.peekSideZ = tz;
        }
        this.coverNodes.push(n);
      }
    }
  }

  nearestNode(x: number, y: number, z: number): NavNode | null {
    const cx = Math.max(0, Math.min(this.width - 1, Math.floor((x - this.minX) / CELL)));
    const cz = Math.max(0, Math.min(this.depth - 1, Math.floor((z - this.minZ) / CELL)));
    let best: NavNode | null = null;
    let bestDist = Infinity;

    for (let r = 0; r <= 6; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const ncx = cx + dx;
          const ncz = cz + dz;
          if (ncx < 0 || ncx >= this.width || ncz < 0 || ncz >= this.depth) continue;
          const bucket = this.cellBuckets[ncz * this.width + ncx];
          for (let i = 0; i < bucket.length; i++) {
            const n = this.nodes[bucket[i]];
            const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y) * 2.2;
            if (d < bestDist) {
              bestDist = d;
              best = n;
            }
          }
        }
      }
      if (best && r >= 1) return best;
    }
    return best;
  }

  /** Reused typed arrays for Dijkstra / A* */
  private gScore = new Float32Array(0);
  private fScore = new Float32Array(0);
  private cameFrom = new Int32Array(0);
  private closed = new Uint8Array(0);
  private heapNodes = new Int32Array(0);
  private heapPriorities = new Float32Array(0);

  private ensureScratch(): void {
    const n = this.nodes.length;
    if (this.gScore.length < n) {
      this.gScore = new Float32Array(n);
      this.fScore = new Float32Array(n);
      this.cameFrom = new Int32Array(n);
      this.closed = new Uint8Array(n);
      this.heapNodes = new Int32Array(n + 16);
      this.heapPriorities = new Float32Array(n + 16);
    }
  }

  dijkstra(startId: number, maxCost = 40): Float32Array {
    this.ensureScratch();
    const out = new Float32Array(this.nodes.length);
    out.fill(Infinity);
    if (startId < 0 || startId >= this.nodes.length) return out;
    this.closed.fill(0);

    let heapSize = 0;
    const push = (id: number, p: number) => {
      let i = heapSize++;
      this.heapNodes[i] = id;
      this.heapPriorities[i] = p;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (this.heapPriorities[parent] <= this.heapPriorities[i]) break;
        const tn = this.heapNodes[parent];
        const tp = this.heapPriorities[parent];
        this.heapNodes[parent] = this.heapNodes[i];
        this.heapPriorities[parent] = this.heapPriorities[i];
        this.heapNodes[i] = tn;
        this.heapPriorities[i] = tp;
        i = parent;
      }
    };
    const pop = (): number => {
      const top = this.heapNodes[0];
      heapSize--;
      if (heapSize > 0) {
        this.heapNodes[0] = this.heapNodes[heapSize];
        this.heapPriorities[0] = this.heapPriorities[heapSize];
        let i = 0;
        while (true) {
          const l = i * 2 + 1;
          const r = l + 1;
          let s = i;
          if (l < heapSize && this.heapPriorities[l] < this.heapPriorities[s]) s = l;
          if (r < heapSize && this.heapPriorities[r] < this.heapPriorities[s]) s = r;
          if (s === i) break;
          const tn = this.heapNodes[s];
          const tp = this.heapPriorities[s];
          this.heapNodes[s] = this.heapNodes[i];
          this.heapPriorities[s] = this.heapPriorities[i];
          this.heapNodes[i] = tn;
          this.heapPriorities[i] = tp;
          i = s;
        }
      }
      return top;
    };

    out[startId] = 0;
    push(startId, 0);

    while (heapSize > 0) {
      const cur = pop();
      if (this.closed[cur]) continue;
      this.closed[cur] = 1;
      const curCost = out[cur];
      if (curCost >= maxCost) continue;
      const node = this.nodes[cur];
      for (let i = 0; i < node.neighbors.length; i++) {
        const nb = node.neighbors[i];
        if (this.closed[nb]) continue;
        const nc = curCost + node.costs[i];
        if (nc < out[nb] && nc <= maxCost) {
          out[nb] = nc;
          push(nb, nc);
        }
      }
    }
    return out;
  }

  findPath(
    startId: number,
    goalId: number,
    extraCostFn?: (node: NavNode) => number
  ): Vector3[] {
    if (startId < 0 || goalId < 0 || startId >= this.nodes.length || goalId >= this.nodes.length) return [];
    if (startId === goalId) {
      const n = this.nodes[goalId];
      return [new Vector3(n.x, n.y, n.z)];
    }

    this.ensureScratch();
    this.gScore.fill(Infinity);
    this.fScore.fill(Infinity);
    this.cameFrom.fill(-1);
    this.closed.fill(0);

    const goal = this.nodes[goalId];
    let heapSize = 0;
    const push = (id: number, p: number) => {
      let i = heapSize++;
      this.heapNodes[i] = id;
      this.heapPriorities[i] = p;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (this.heapPriorities[parent] <= this.heapPriorities[i]) break;
        const tn = this.heapNodes[parent];
        const tp = this.heapPriorities[parent];
        this.heapNodes[parent] = this.heapNodes[i];
        this.heapPriorities[parent] = this.heapPriorities[i];
        this.heapNodes[i] = tn;
        this.heapPriorities[i] = tp;
        i = parent;
      }
    };
    const pop = (): number => {
      const top = this.heapNodes[0];
      heapSize--;
      if (heapSize > 0) {
        this.heapNodes[0] = this.heapNodes[heapSize];
        this.heapPriorities[0] = this.heapPriorities[heapSize];
        let i = 0;
        while (true) {
          const l = i * 2 + 1;
          const r = l + 1;
          let s = i;
          if (l < heapSize && this.heapPriorities[l] < this.heapPriorities[s]) s = l;
          if (r < heapSize && this.heapPriorities[r] < this.heapPriorities[s]) s = r;
          if (s === i) break;
          const tn = this.heapNodes[s];
          const tp = this.heapPriorities[s];
          this.heapNodes[s] = this.heapNodes[i];
          this.heapPriorities[s] = this.heapPriorities[i];
          this.heapNodes[i] = tn;
          this.heapPriorities[i] = tp;
          i = s;
        }
      }
      return top;
    };

    this.gScore[startId] = 0;
    const sn = this.nodes[startId];
    this.fScore[startId] = Math.hypot(goal.x - sn.x, goal.z - sn.z) + Math.abs(goal.y - sn.y);
    push(startId, this.fScore[startId]);

    let found = false;
    while (heapSize > 0) {
      const cur = pop();
      if (cur === goalId) {
        found = true;
        break;
      }
      if (this.closed[cur]) continue;
      this.closed[cur] = 1;
      const node = this.nodes[cur];
      const baseG = this.gScore[cur];

      for (let i = 0; i < node.neighbors.length; i++) {
        const nbId = node.neighbors[i];
        if (this.closed[nbId]) continue;
        const nb = this.nodes[nbId];
        const extra = extraCostFn ? extraCostFn(nb) : 0;
        const tentative = baseG + node.costs[i] * (1 + extra);
        if (tentative < this.gScore[nbId]) {
          this.cameFrom[nbId] = cur;
          this.gScore[nbId] = tentative;
          const h = Math.hypot(goal.x - nb.x, goal.z - nb.z) + Math.abs(goal.y - nb.y);
          const f = tentative + h;
          this.fScore[nbId] = f;
          push(nbId, f);
        }
      }
    }

    if (!found) return [];

    const raw: NavNode[] = [];
    let cur = goalId;
    while (cur !== -1) {
      raw.push(this.nodes[cur]);
      cur = this.cameFrom[cur];
    }
    raw.reverse();

    // String-pull path smoothing via walkable segment sampling
    const out: Vector3[] = [];
    let idx = 0;
    while (idx < raw.length - 1) {
      out.push(new Vector3(raw[idx].x, raw[idx].y, raw[idx].z));
      let next = idx + 1;
      for (let k = Math.min(raw.length - 1, idx + 10); k > idx + 1; k--) {
        if (this.isSegmentWalkable(raw[idx], raw[k])) {
          next = k;
          break;
        }
      }
      idx = next;
    }
    const last = raw[raw.length - 1];
    out.push(new Vector3(last.x, last.y, last.z));
    return out;
  }

  private isSegmentWalkable(a: NavNode, b: NavNode): boolean {
    if (Math.abs(a.y - b.y) > 0.35) return false;
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(2, Math.ceil(dist / 0.35));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      if (!this.physics.hasClearance(x, y, z, CLEAR_RADIUS * 1.05, CLEAR_HEIGHT, true)) {
        return false;
      }
      const g = this.physics.groundHeight(x, z, y, 0.3, 0.15);
      if (Math.abs(g - y) > 0.38) return false;
    }
    return true;
  }
}
