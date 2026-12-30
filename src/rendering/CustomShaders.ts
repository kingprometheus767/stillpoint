import * as THREE from 'three';

/**
 * Pure-ALU single-pass GLSL shader enhancements (zero offscreen passes,
 * zero texture fetches, zero frame lag at 144Hz/240Hz).
 */

export function enhanceCrystalMaterial(
  mat: THREE.MeshPhongMaterial,
  timeUniform: { value: number },
  rimHex = 0xff2448,
  rimStrength = 1.05
): void {
  const rimCol = new THREE.Color(rimHex);
  mat.customProgramCacheKey = () => `sp_crystal_${rimHex.toString(16)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uRimStrength = { value: rimStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSpWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 spWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  spWp = instanceMatrix * spWp;
#endif
spWp = modelMatrix * spWp;
vSpWorldPos = spWp.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform vec3 uRimColor;
uniform float uRimStrength;
varying vec3 vSpWorldPos;`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 spViewDir = normalize( vViewPosition );
float spFresnel = pow( 1.0 - clamp( abs( dot( normal, spViewDir ) ), 0.0, 1.0 ), 2.35 );
float spPulse = 0.72 + 0.28 * sin( vSpWorldPos.y * 5.2 - uTime * 3.4 );
outgoingLight += uRimColor * ( spFresnel * uRimStrength * spPulse );
#include <opaque_fragment>`
      );
  };
}

export function enhanceArchitecturalMaterial(
  mat: THREE.MeshLambertMaterial,
  gridStrength = 0.045,
  contactStrength = 0.085
): void {
  mat.customProgramCacheKey = () => `sp_arch_${gridStrength}_${contactStrength}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGridStrength = { value: gridStrength };
    shader.uniforms.uContactStrength = { value: contactStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSpArchPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vSpArchPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uGridStrength;
uniform float uContactStrength;
varying vec3 vSpArchPos;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float spDist = length( vViewPosition );
float spFade = 1.0 - smoothstep( 16.0, 38.0, spDist );
vec3 spCoord = vSpArchPos * 0.5;
vec3 spGrid = abs( fract( spCoord - 0.5 ) - 0.5 ) / max( fwidth( spCoord ), vec3( 0.0005 ) );
float spLine = 1.0 - min( min( min( spGrid.x, spGrid.y ), spGrid.z ), 1.0 );
outgoingLight *= 1.0 - spLine * uGridStrength * spFade;
float spContact = mix( 1.0 - uContactStrength, 1.0, smoothstep( 0.0, 1.35, clamp( vSpArchPos.y, 0.0, 2.0 ) ) );
outgoingLight *= spContact;
#include <opaque_fragment>`
      );
  };
}

export function enhanceWeaponMaterial(mat: THREE.MeshPhongMaterial, rimStrength = 0.22): void {
  mat.customProgramCacheKey = () => `sp_wpn_${rimStrength}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWpnRim = { value: rimStrength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWpnRim;`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 spWView = normalize( vViewPosition );
float spWFres = pow( 1.0 - clamp( abs( dot( normal, spWView ) ), 0.0, 1.0 ), 3.0 );
outgoingLight += vec3( 0.68, 0.8, 0.96 ) * ( spWFres * uWpnRim );
#include <opaque_fragment>`
      );
  };
}

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  setSunDir(x: number, y: number, z: number): void;
  dispose(): void;
}

export function createSkyDome(): SkyDomeHandle {
  const geo = new THREE.SphereGeometry(175, 24, 14);
  const sunDir = new THREE.Vector3(0.45, 0.82, 0.35).normalize();
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDir },
      uZenith: { value: new THREE.Color(0xc8d9f0) },
      uHorizon: { value: new THREE.Color(0xf2f5fa) },
      uGround: { value: new THREE.Color(0xdbe2ec) },
      uSunColor: { value: new THREE.Color(0xfff6e0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.65))
          : mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.55));
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(sunDot, 140.0) * 0.42 + pow(sunDot, 14.0) * 0.08);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    setSunDir(x: number, y: number, z: number) {
      sunDir.set(x, y, z).normalize();
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
