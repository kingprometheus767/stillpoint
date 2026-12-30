import * as THREE from 'three';
import type { Quality } from '../config.ts';

/**
 * Direct hardware-antialiased forward renderer (no EffectComposer, no GTAO,
 * no UnrealBloomPass, no vignette/aberration shaders, no offscreen render targets).
 */
export class PostProcessing {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly vmScene: THREE.Scene;
  private readonly vmCamera: THREE.PerspectiveCamera;
  private readonly flashOverlay: HTMLDivElement | null = null;
  private flashAmount = 0;
  private lastOpacity = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    vmScene: THREE.Scene,
    vmCamera: THREE.PerspectiveCamera,
    _width: number,
    _height: number,
    _excludeFromAO: THREE.Object3D[] = []
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.vmScene = vmScene;
    this.vmCamera = vmCamera;

    const parent = renderer.domElement.parentElement;
    if (parent) {
      const div = document.createElement('div');
      div.style.cssText =
        'position:fixed;inset:0;pointer-events:none;opacity:0;will-change:opacity;z-index:1;';
      parent.appendChild(div);
      this.flashOverlay = div;
    }
  }

  pulseAberration(_amount: number): void {}

  pulseFlash(colorHex: number, amount: number): void {
    if (!this.flashOverlay) return;
    const hex = '#' + colorHex.toString(16).padStart(6, '0');
    this.flashOverlay.style.backgroundColor = hex;
    this.flashAmount = Math.max(this.flashAmount, Math.min(0.45, amount));
  }

  setBaseVignette(_v: number): void {}

  update(dtReal: number): void {
    if (!this.flashOverlay) return;
    if (this.flashAmount > 0.001) {
      this.flashAmount *= Math.exp(-dtReal * 7.0);
      if (this.flashAmount <= 0.001) this.flashAmount = 0;
      const op = Number(this.flashAmount.toFixed(3));
      if (op !== this.lastOpacity) {
        this.lastOpacity = op;
        this.flashOverlay.style.opacity = String(op);
      }
    } else if (this.lastOpacity !== 0) {
      this.lastOpacity = 0;
      this.flashOverlay.style.opacity = '0';
    }
  }

  setQuality(_q: Quality, _width: number, _height: number): void {}

  resize(_width: number, _height: number): void {}

  render(): void {
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.renderer.setRenderTarget(null);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.vmScene, this.vmCamera);
    this.renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.flashOverlay?.remove();
  }
}
