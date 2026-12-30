import * as THREE from 'three';
import { COLORS } from '../config.ts';

export class MaterialLibrary {
  readonly wallWhite: THREE.MeshLambertMaterial;
  readonly concrete: THREE.MeshLambertMaterial;
  readonly trimDark: THREE.MeshPhongMaterial;
  readonly edgeLine: THREE.LineBasicMaterial;
  readonly glass: THREE.MeshPhongMaterial;
  readonly glassEdge: THREE.LineBasicMaterial;

  readonly enemyShell: THREE.MeshPhongMaterial;
  readonly enemyOutline: THREE.ShaderMaterial;
  readonly enemyCore: THREE.MeshBasicMaterial;
  readonly enemyShard: THREE.MeshPhongMaterial;
  readonly glassShard: THREE.MeshPhongMaterial;
  readonly bottleShard: THREE.MeshPhongMaterial;
  readonly monitorShard: THREE.MeshPhongMaterial;

  readonly weaponObsidian: THREE.MeshPhongMaterial;
  readonly weaponSteel: THREE.MeshPhongMaterial;
  readonly weaponGrip: THREE.MeshLambertMaterial;
  readonly weaponWood: THREE.MeshPhongMaterial;
  readonly brassMat: THREE.MeshPhongMaterial;
  readonly crimsonWrap: THREE.MeshLambertMaterial;
  readonly weaponEdge: THREE.LineBasicMaterial;
  readonly bladeMat: THREE.MeshPhongMaterial;
  readonly bladeSpine: THREE.MeshPhongMaterial;
  readonly bladeEdge: THREE.LineBasicMaterial;
  readonly bottleMat: THREE.MeshPhongMaterial;

  readonly bulletEnemy: THREE.MeshBasicMaterial;
  readonly bulletPlayer: THREE.MeshBasicMaterial;
  readonly muzzleFlash: THREE.MeshBasicMaterial;
  readonly telegraphLine: THREE.LineBasicMaterial;

  readonly ricochetMat: THREE.MeshPhongMaterial;
  readonly ricochetEdge: THREE.LineBasicMaterial;
  readonly hazardCore: THREE.MeshPhongMaterial;
  readonly jumpPadMat: THREE.MeshBasicMaterial;

  constructor() {
    this.wallWhite = new THREE.MeshLambertMaterial({ color: COLORS.worldWhite });
    this.concrete = new THREE.MeshLambertMaterial({ color: COLORS.concrete });
    this.trimDark = new THREE.MeshPhongMaterial({
      color: COLORS.trimDark,
      specular: 0x4a5362,
      shininess: 35,
    });

    this.edgeLine = new THREE.LineBasicMaterial({
      color: COLORS.edgeLine,
      transparent: true,
      opacity: 0.38,
    });

    this.glass = new THREE.MeshPhongMaterial({
      color: 0xb8d8f0,
      specular: 0xffffff,
      shininess: 110,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.glassEdge = new THREE.LineBasicMaterial({
      color: 0x5c728a,
      transparent: true,
      opacity: 0.65,
    });

    // Faceted maroon crystal enemies with crisp specular facet glints (fast Blinn-Phong)
    this.enemyShell = new THREE.MeshPhongMaterial({
      color: 0x9e1329,
      emissive: 0x36040c,
      specular: 0xff92a4,
      shininess: 74,
      flatShading: true,
    });

    // Smooth-normal BackSide crimson silhouette outline
    this.enemyOutline = new THREE.ShaderMaterial({
      uniforms: {
        uThickness: { value: 0.015 },
        uColor: { value: new THREE.Color(0xff1e3c) },
        uOpacity: { value: 0.88 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSmoothNormal;
        uniform float uThickness;
        void main() {
          vec3 extruded = position + normalize(aSmoothNormal) * uThickness;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });

    this.enemyCore = new THREE.MeshBasicMaterial({ color: 0xff1e3c });

    this.enemyShard = new THREE.MeshPhongMaterial({
      color: 0x9e1329,
      emissive: 0x3a050e,
      specular: 0xff92a4,
      shininess: 74,
      flatShading: true,
    });

    this.glassShard = new THREE.MeshPhongMaterial({
      color: 0xbcd8ee,
      specular: 0xffffff,
      shininess: 95,
      flatShading: true,
      transparent: true,
      opacity: 0.65,
    });

    this.bottleShard = new THREE.MeshPhongMaterial({
      color: 0x2a7a6a,
      specular: 0xbfffe8,
      shininess: 85,
      flatShading: true,
      transparent: true,
      opacity: 0.75,
    });

    this.monitorShard = new THREE.MeshPhongMaterial({
      color: 0x161a22,
      specular: 0x556275,
      shininess: 50,
      flatShading: true,
    });

    // Multi-material weapon palette (lightweight Blinn-Phong + Lambert)
    this.weaponObsidian = new THREE.MeshPhongMaterial({
      color: 0x12161f,
      specular: 0x4c596e,
      shininess: 52,
    });

    this.weaponSteel = new THREE.MeshPhongMaterial({
      color: 0x3c4758,
      specular: 0xb8cae0,
      shininess: 85,
      flatShading: true,
    });

    this.weaponGrip = new THREE.MeshLambertMaterial({ color: 0x1d212a });

    this.weaponWood = new THREE.MeshPhongMaterial({
      color: 0x632919,
      specular: 0x422318,
      shininess: 28,
    });

    this.brassMat = new THREE.MeshPhongMaterial({
      color: 0xd8a642,
      specular: 0xfff0b8,
      shininess: 98,
    });

    this.crimsonWrap = new THREE.MeshLambertMaterial({ color: 0x7e1224 });

    this.weaponEdge = new THREE.LineBasicMaterial({
      color: COLORS.weaponEdge,
      transparent: true,
      opacity: 0.78,
    });

    // Two-tone folded katana steel: mirror-bright hamon bevel + satin spine flat
    this.bladeMat = new THREE.MeshPhongMaterial({
      color: 0xe2ecf8,
      emissive: 0x141b24,
      specular: 0xffffff,
      shininess: 140,
      flatShading: true,
    });

    this.bladeSpine = new THREE.MeshPhongMaterial({
      color: 0x5d6b7e,
      specular: 0xc2d4ea,
      shininess: 78,
      flatShading: true,
    });

    this.bladeEdge = new THREE.LineBasicMaterial({
      color: 0xf0f7ff,
      transparent: true,
      opacity: 0.92,
    });

    this.bottleMat = new THREE.MeshPhongMaterial({
      color: 0x1d5c50,
      specular: 0xc8fff0,
      shininess: 95,
      transparent: true,
      opacity: 0.84,
    });

    this.bulletEnemy = new THREE.MeshBasicMaterial({ color: 0xe61224 });
    this.bulletPlayer = new THREE.MeshBasicMaterial({ color: 0xff5500 });

    this.muzzleFlash = new THREE.MeshBasicMaterial({
      color: 0xff621a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.telegraphLine = new THREE.LineBasicMaterial({
      color: 0xff1730,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });

    // Interactive arena mechanic materials (lightweight Blinn-Phong / Basic)
    this.ricochetMat = new THREE.MeshPhongMaterial({
      color: 0xc2d6ec,
      emissive: 0x101c2b,
      specular: 0xffffff,
      shininess: 145,
    });

    this.ricochetEdge = new THREE.LineBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.9,
    });

    this.hazardCore = new THREE.MeshPhongMaterial({
      color: 0xff2a1a,
      emissive: 0xb81108,
      specular: 0xffb899,
      shininess: 95,
      flatShading: true,
    });

    this.jumpPadMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
  }

  dispose(): void {}
}
