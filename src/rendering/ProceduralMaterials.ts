import * as THREE from 'three';
import { COLORS } from '../config.ts';
import {
  enhanceArchitecturalMaterial,
  enhanceCrystalMaterial,
  enhanceWeaponMaterial,
} from './CustomShaders.ts';

function makeOutlineMaterial(hex: number, thickness = 0.015, opacity = 0.88): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(hex) },
      uOpacity: { value: opacity },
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
}

export class MaterialLibrary {
  readonly uTime = { value: 0 };

  readonly wallWhite: THREE.MeshLambertMaterial;
  readonly concrete: THREE.MeshLambertMaterial;
  readonly trimDark: THREE.MeshPhongMaterial;
  readonly edgeLine: THREE.LineBasicMaterial;
  readonly glass: THREE.MeshPhongMaterial;
  readonly glassEdge: THREE.LineBasicMaterial;

  readonly enemyShell: THREE.MeshPhongMaterial;
  readonly enemyOutline: THREE.ShaderMaterial;
  readonly enemyCore: THREE.MeshBasicMaterial;
  readonly challengerShell: THREE.MeshPhongMaterial;
  readonly challengerOutline: THREE.ShaderMaterial;
  readonly challengerCore: THREE.MeshBasicMaterial;

  readonly enemyShard: THREE.MeshPhongMaterial;
  readonly challengerShard: THREE.MeshPhongMaterial;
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
    enhanceArchitecturalMaterial(this.wallWhite, 0.042, 0.085);

    this.concrete = new THREE.MeshLambertMaterial({ color: COLORS.concrete });
    enhanceArchitecturalMaterial(this.concrete, 0.055, 0.095);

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

    // Faceted maroon crystal enemies with Fresnel rim & upward energy pulse GLSL shader
    this.enemyShell = new THREE.MeshPhongMaterial({
      color: 0x9e1329,
      emissive: 0x36040c,
      specular: 0xff92a4,
      shininess: 78,
      flatShading: true,
    });
    enhanceCrystalMaterial(this.enemyShell, this.uTime, 0xff2448, 0.92);
    this.enemyOutline = makeOutlineMaterial(0xff1e3c, 0.015, 0.88);
    this.enemyCore = new THREE.MeshBasicMaterial({ color: 0xff1e3c });

    // Electric cyan-cobalt crystal variant for remote multiplayer opponents
    this.challengerShell = new THREE.MeshPhongMaterial({
      color: 0x0b5ed7,
      emissive: 0x03224d,
      specular: 0x8be9ff,
      shininess: 88,
      flatShading: true,
    });
    enhanceCrystalMaterial(this.challengerShell, this.uTime, 0x22d3ee, 1.0);
    this.challengerOutline = makeOutlineMaterial(0x0ea5e9, 0.016, 0.9);
    this.challengerCore = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    this.enemyShard = new THREE.MeshPhongMaterial({
      color: 0x9e1329,
      emissive: 0x3a050e,
      specular: 0xff92a4,
      shininess: 74,
      flatShading: true,
    });

    this.challengerShard = new THREE.MeshPhongMaterial({
      color: 0x0b5ed7,
      emissive: 0x052c65,
      specular: 0x7dd3fc,
      shininess: 80,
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

    // Multi-material weapon palette with lightweight Fresnel steel sheen
    this.weaponObsidian = new THREE.MeshPhongMaterial({
      color: 0x12161f,
      specular: 0x4c596e,
      shininess: 54,
    });
    enhanceWeaponMaterial(this.weaponObsidian, 0.16);

    this.weaponSteel = new THREE.MeshPhongMaterial({
      color: 0x3c4758,
      specular: 0xb8cae0,
      shininess: 88,
      flatShading: true,
    });
    enhanceWeaponMaterial(this.weaponSteel, 0.24);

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

    // Two-tone folded katana steel
    this.bladeMat = new THREE.MeshPhongMaterial({
      color: 0xe2ecf8,
      emissive: 0x141b24,
      specular: 0xffffff,
      shininess: 140,
      flatShading: true,
    });
    enhanceWeaponMaterial(this.bladeMat, 0.28);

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

    this.ricochetMat = new THREE.MeshPhongMaterial({
      color: 0xc2d6ec,
      emissive: 0x101c2b,
      specular: 0xffffff,
      shininess: 145,
    });
    enhanceWeaponMaterial(this.ricochetMat, 0.34);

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
    enhanceCrystalMaterial(this.hazardCore, this.uTime, 0xff6b2b, 0.85);

    this.jumpPadMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
  }

  updateTime(t: number): void {
    this.uTime.value = t;
  }

  dispose(): void {}
}
