import * as THREE from 'three';
import type { NavGrid } from '../ai/NavGrid.ts';
import type { GameWorld } from '../gameplay/GameWorld.ts';

const _proj = new THREE.Vector3();

export class DebugOverlay {
  readonly root = new THREE.Group();
  private readonly coverPointsGroup = new THREE.Group();
  private readonly dynamicGroup = new THREE.Group();
  private readonly panel: HTMLDivElement;
  private readonly labelsRoot: HTMLDivElement;
  private labelPool: HTMLDivElement[] = [];
  enabled = false;

  private readonly lineMatPath = new THREE.LineBasicMaterial({ color: 0x0088ff, transparent: true, opacity: 0.9 });
  private readonly lineMatSightClear = new THREE.LineBasicMaterial({ color: 0x00cc44, transparent: true, opacity: 0.75 });
  private readonly lineMatSightBlocked = new THREE.LineBasicMaterial({ color: 0xdd2233, transparent: true, opacity: 0.45 });
  private readonly lineMatSightToken = new THREE.LineBasicMaterial({ color: 0xff9900, transparent: true, opacity: 0.95 });
  private readonly coverMarkerGeo = new THREE.SphereGeometry(0.14, 6, 4);
  private readonly coverMarkerMat = new THREE.MeshBasicMaterial({ color: 0x00aaff });

  constructor(overlayRoot: HTMLElement) {
    this.root.visible = false;
    this.root.add(this.coverPointsGroup);
    this.root.add(this.dynamicGroup);

    this.panel = document.createElement('div');
    this.panel.className = 'debug-panel hidden';
    overlayRoot.appendChild(this.panel);

    this.labelsRoot = document.createElement('div');
    this.labelsRoot.className = 'debug-labels hidden';
    overlayRoot.appendChild(this.labelsRoot);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.root.visible = on;
    this.panel.classList.toggle('hidden', !on);
    this.labelsRoot.classList.toggle('hidden', !on);
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  rebuildStatic(nav: NavGrid): void {
    while (this.coverPointsGroup.children.length > 0) {
      const c = this.coverPointsGroup.children[0] as THREE.Points;
      c.geometry?.dispose();
      this.coverPointsGroup.remove(c);
    }

    const fullPts: number[] = [];
    const halfPts: number[] = [];
    const cornerPts: number[] = [];

    for (const n of nav.coverNodes) {
      if (n.coverType === 'full') fullPts.push(n.x, n.y + 0.18, n.z);
      else if (n.coverType === 'half') halfPts.push(n.x, n.y + 0.18, n.z);
      else if (n.coverType === 'corner') cornerPts.push(n.x, n.y + 0.18, n.z);
    }

    const addCloud = (pts: number[], color: number) => {
      if (pts.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const mat = new THREE.PointsMaterial({ color, size: 0.18, sizeAttenuation: true });
      this.coverPointsGroup.add(new THREE.Points(geo, mat));
    };

    addCloud(fullPts, 0x00cc44);
    addCloud(halfPts, 0xffaa00);
    addCloud(cornerPts, 0xcc22ff);
  }

  update(world: GameWorld, camera: THREE.PerspectiveCamera, timeScale: number, fps: number, frameMs: number): void {
    if (!this.enabled) return;

    // Clear previous frame dynamic lines (cheap with < 10 enemies)
    while (this.dynamicGroup.children.length > 0) {
      const obj = this.dynamicGroup.children[0] as THREE.Line | THREE.Mesh;
      if (obj instanceof THREE.Line) obj.geometry.dispose();
      this.dynamicGroup.remove(obj);
    }

    const roleCounts = { suppressor: 0, flanker: 0, pressurer: 0 };
    let alive = 0;

    // Ensure enough DOM labels
    while (this.labelPool.length < world.enemies.length) {
      const el = document.createElement('div');
      el.className = 'debug-label';
      this.labelsRoot.appendChild(el);
      this.labelPool.push(el);
    }
    for (const el of this.labelPool) el.style.display = 'none';

    const w = window.innerWidth;
    const h = window.innerHeight;

    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!e.alive) continue;
      alive++;
      roleCounts[e.role]++;

      // Path polyline
      if (e.path.length > 1) {
        const pts: number[] = [e.pos.x, e.pos.y + 0.15, e.pos.z];
        for (let k = e.pathIndex; k < e.path.length; k++) {
          pts.push(e.path[k].x, e.path[k].y + 0.15, e.path[k].z);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        this.dynamicGroup.add(new THREE.Line(geo, this.lineMatPath));
      }

      // Claimed cover node marker
      if (e.coverChoice) {
        const m = new THREE.Mesh(this.coverMarkerGeo, this.coverMarkerMat);
        m.position.set(e.coverChoice.node.x, e.coverChoice.node.y + 0.35, e.coverChoice.node.z);
        this.dynamicGroup.add(m);
      }

      // Sightline
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [e.pos.x, e.eyeY(), e.pos.z, world.player.eye.x, world.player.eye.y - 0.1, world.player.eye.z],
          3
        )
      );
      const sMat = e.debugHasToken
        ? this.lineMatSightToken
        : e.hasLOS
          ? this.lineMatSightClear
          : this.lineMatSightBlocked;
      this.dynamicGroup.add(new THREE.Line(sGeo, sMat));

      // Projected head label
      _proj.set(e.pos.x, e.pos.y + 2.1, e.pos.z);
      _proj.project(camera);
      const label = this.labelPool[i];
      if (_proj.z < 1 && _proj.z > -1) {
        const sx = (_proj.x * 0.5 + 0.5) * w;
        const sy = (-_proj.y * 0.5 + 0.5) * h;
        label.style.display = 'block';
        label.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px)`;
        const tok = e.debugHasToken ? ' [TOK]' : '';
        const wpn = e.weapon ?? 'unarmed';
        label.textContent = `${e.role.toUpperCase()} / ${e.state} / ${wpn} / ${e.debugScore.toFixed(2)}${tok}`;
      }
    }

    this.panel.innerHTML =
      `<div><b>AI DEBUG [F2]</b></div>` +
      `<div>ts: ${timeScale.toFixed(3)} | fps: ${fps.toFixed(0)} (${frameMs.toFixed(1)} ms)</div>` +
      `<div>enemies: ${alive} | sup:${roleCounts.suppressor} flk:${roleCounts.flanker} prs:${roleCounts.pressurer}</div>` +
      `<div><span style="color:#0c4">■</span> full <span style="color:#fa0">■</span> half <span style="color:#c2f">■</span> corner | <span style="color:#08f">—</span> path <span style="color:#f90">—</span> token</div>`;
  }

  dispose(): void {
    this.coverMarkerGeo.dispose();
    this.coverMarkerMat.dispose();
    this.panel.remove();
    this.labelsRoot.remove();
  }
}
