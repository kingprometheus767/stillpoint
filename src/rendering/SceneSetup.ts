import * as THREE from 'three';
import { COLORS, type Quality } from '../config.ts';
import type { LevelDef } from '../levels/types.ts';
import { createSkyDome, type SkyDomeHandle } from './CustomShaders.ts';

export class SceneSetup {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly vmScene: THREE.Scene;
  readonly vmCamera: THREE.PerspectiveCamera;
  readonly sunLight: THREE.DirectionalLight;
  readonly rimLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly muzzleLight: THREE.PointLight;
  readonly skyDome: SkyDomeHandle;

  constructor(container: HTMLElement, fov: number) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Fast hardware 4-tap bilinear PCF shadow map (no heavy soft-shadow kernels)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);

    const aspect =
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.fogBg);
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.05, 220);

    // 3-point architectural lighting rig calibrated for NoToneMapping (crisp contrast + specular headroom)
    this.hemiLight = new THREE.HemisphereLight(0xdce8ff, 0xc4cbd6, 1.36);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8ee, 1.46);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 125;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Shadowless cool rim/bounce fill light to sculpt back-facing planes and crystal facets
    this.rimLight = new THREE.DirectionalLight(0x9ec0ff, 0.54);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // Single pooled point light for muzzle flashes (always present so shaders never recompile)
    this.muzzleLight = new THREE.PointLight(COLORS.bulletHot, 0, 12, 2);
    this.muzzleLight.castShadow = false;
    this.scene.add(this.muzzleLight);

    // Separate 3-point viewmodel lighting so blade bevels & machined gunmetal read sharply
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(62, aspect, 0.02, 20);
    const vmHemi = new THREE.HemisphereLight(0xdce8ff, 0xb8c0cc, 1.55);
    this.vmScene.add(vmHemi);
    const vmKey = new THREE.DirectionalLight(0xfffaf0, 1.75);
    vmKey.position.set(2.4, 4.2, 2.8);
    this.vmScene.add(vmKey);
    const vmRim = new THREE.DirectionalLight(0x9ec4ff, 1.05);
    vmRim.position.set(-3.2, 2.0, -2.2);
    this.vmScene.add(vmRim);
  }

  fitSunToLevel(def: LevelDef): void {
    const cx = (def.bounds.min[0] + def.bounds.max[0]) * 0.5;
    const cz = (def.bounds.min[2] + def.bounds.max[2]) * 0.5;
    const spanX = (def.bounds.max[0] - def.bounds.min[0]) * 0.5 + 2.5;
    const spanZ = (def.bounds.max[2] - def.bounds.min[2]) * 0.5 + 2.5;
    const span = Math.max(spanX, spanZ);

    const dir = new THREE.Vector3(def.sunDir[0], def.sunDir[1], def.sunDir[2]).normalize();
    this.sunLight.target.position.set(cx, 0, cz);
    this.sunLight.position.copy(this.sunLight.target.position).addScaledVector(dir, 52);

    const cam = this.sunLight.shadow.camera;
    cam.left = -span;
    cam.right = span;
    cam.top = span;
    cam.bottom = -span;
    cam.near = 2;
    cam.far = 125;
    cam.updateProjectionMatrix();

    const rimDir = new THREE.Vector3(-dir.x, Math.max(0.35, dir.y * 0.65), -dir.z).normalize();
    this.rimLight.target.position.set(cx, 0, cz);
    this.rimLight.position.copy(this.rimLight.target.position).addScaledVector(rimDir, 45);
    this.skyDome.setSunDir(dir.x, dir.y, dir.z);
  }

  setQuality(q: Quality): void {
    const dpr = window.devicePixelRatio || 1;
    const pr = q === 'high' ? Math.min(dpr, 2) : q === 'medium' ? Math.min(dpr, 1.5) : 1;
    this.renderer.setPixelRatio(pr);

    const shadowsOn = q !== 'low';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;

    if (shadowsOn) {
      const shadowSize = q === 'high' ? 1536 : 1024;
      if (this.sunLight.shadow.mapSize.x !== shadowSize) {
        this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = aspect;
    this.vmCamera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  dispose(): void {
    this.skyDome.dispose();
    this.renderer.dispose();
  }
}
