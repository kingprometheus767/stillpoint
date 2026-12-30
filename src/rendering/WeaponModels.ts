import * as THREE from 'three';
import type { ItemType } from '../levels/types.ts';
import type { MaterialLibrary } from './ProceduralMaterials.ts';

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  edgeMat?: THREE.LineBasicMaterial,
  castShadow = true
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  parent.add(mesh);
  if (edgeMat) {
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), edgeMat));
  }
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  len: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  rotX = Math.PI * 0.5,
  edgeMat?: THREE.LineBasicMaterial,
  castShadow = true
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, segs);
  if (rotX !== 0) geo.rotateX(rotX);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  parent.add(mesh);
  if (edgeMat) {
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), edgeMat));
  }
  return mesh;
}

function pushTri(out: number[], a: [number, number, number], b: [number, number, number], c: [number, number, number]): void {
  out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

/**
 * Builds an authentic curved shinogi-zukuri Japanese katana blade facing -Z:
 * - Graceful torii-zori upward curve (sori = 3.4 cm)
 * - Two-tone flat-shaded steel: darker satin spine flats (mune/shinogi-ji)
 *   + mirror-bright silver cutting bevels (hamon/ji)
 * - Curved fukura chu-kissaki point sweeping upward to a needle tip
 * - Crisp curved edge highlight line tracing the razor cutting edge (ha)
 */
function buildKatanaBladeGeometries(): {
  bevelGeo: THREE.BufferGeometry;
  spineGeo: THREE.BufferGeometry;
  edgeGeo: THREE.BufferGeometry;
  yokoteLineGeo: THREE.BufferGeometry;
} {
  const STATIONS = 14;
  const YOKOTE_U = 0.88;
  const Z_START = -0.048;
  const LENGTH = 0.792; // ~79.2 cm curved blade

  const M: [number, number, number][] = [];
  const SL: [number, number, number][] = [];
  const SR: [number, number, number][] = [];
  const H: [number, number, number][] = [];

  for (let i = 0; i <= STATIONS; i++) {
    const u = i / STATIONS;
    const z = Z_START - u * LENGTH;
    const soriY = 0.034 * u * u;

    // Distal taper along spine
    const bodyT = Math.min(1, u / YOKOTE_U);
    const totalH = 0.032 - bodyT * 0.007; // 32mm near habaki -> 25mm at yokote
    const halfThickBase = 0.0039 - bodyT * 0.0012;

    const yMune = soriY + totalH * 0.42;
    let yHa = soriY - totalH * 0.58;
    let yShinogi = soriY + totalH * 0.08;
    let halfThick = halfThickBase;

    // Curved fukura chu-kissaki tip sweeping up to meet spine at needle point
    if (u > YOKOTE_U) {
      const k = (u - YOKOTE_U) / (1 - YOKOTE_U); // 0 -> 1
      const fukura = Math.pow(k, 1.65);
      yHa = yHa + (yMune - yHa) * fukura;
      yShinogi = yShinogi + (yMune - yShinogi) * Math.pow(k, 1.2);
      halfThick = halfThickBase * (1 - k);
    }

    M.push([0, yMune, z]);
    SL.push([-halfThick, yShinogi, z]);
    SR.push([halfThick, yShinogi, z]);
    H.push([0, yHa, z]);
  }

  const spineVerts: number[] = [];
  const bevelVerts: number[] = [];
  const edgePts: number[] = [];

  for (let i = 0; i < STATIONS; i++) {
    const m0 = M[i];
    const m1 = M[i + 1];
    const sl0 = SL[i];
    const sl1 = SL[i + 1];
    const sr0 = SR[i];
    const sr1 = SR[i + 1];
    const h0 = H[i];
    const h1 = H[i + 1];

    if (i < STATIONS - 1) {
      // Right upper flat (outward +X, +Y)
      pushTri(spineVerts, m0, sr0, sr1);
      pushTri(spineVerts, m0, sr1, m1);
      // Right lower cutting bevel (outward +X, -Y)
      pushTri(bevelVerts, sr0, h0, h1);
      pushTri(bevelVerts, sr0, h1, sr1);

      // Left upper flat (outward -X, +Y)
      pushTri(spineVerts, m0, m1, sl1);
      pushTri(spineVerts, m0, sl1, sl0);
      // Left lower cutting bevel (outward -X, -Y)
      pushTri(bevelVerts, sl0, sl1, h1);
      pushTri(bevelVerts, sl0, h1, h0);
    } else {
      // Converge cleanly into single kissaki tip point
      const tip = m1;
      pushTri(spineVerts, m0, sr0, tip);
      pushTri(bevelVerts, sr0, h0, tip);
      pushTri(spineVerts, m0, tip, sl0);
      pushTri(bevelVerts, sl0, tip, h0);
    }

    // Razor ha cutting edge highlight
    edgePts.push(h0[0], h0[1], h0[2], h1[0], h1[1], h1[2]);
  }

  // Close rear face inside habaki
  pushTri(spineVerts, M[0], SL[0], SR[0]);
  pushTri(bevelVerts, SR[0], SL[0], H[0]);

  const spineGeo = new THREE.BufferGeometry();
  spineGeo.setAttribute('position', new THREE.Float32BufferAttribute(spineVerts, 3));
  spineGeo.computeVertexNormals();

  const bevelGeo = new THREE.BufferGeometry();
  bevelGeo.setAttribute('position', new THREE.Float32BufferAttribute(bevelVerts, 3));
  bevelGeo.computeVertexNormals();

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePts, 3));

  // Yokote dividing line marking the kissaki tip geometry
  const yi = Math.round(YOKOTE_U * STATIONS);
  const yokoteLineGeo = new THREE.BufferGeometry();
  yokoteLineGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        SL[yi][0], SL[yi][1], SL[yi][2], H[yi][0], H[yi][1], H[yi][2],
        SR[yi][0], SR[yi][1], SR[yi][2], H[yi][0], H[yi][1], H[yi][2],
      ],
      3
    )
  );

  return { bevelGeo, spineGeo, edgeGeo, yokoteLineGeo };
}

function buildKatanaModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();

  // 1. Curved two-tone shinogi-zukuri blade
  const { bevelGeo, spineGeo, edgeGeo, yokoteLineGeo } = buildKatanaBladeGeometries();
  const spineMesh = new THREE.Mesh(spineGeo, mats.bladeSpine);
  spineMesh.castShadow = true;
  g.add(spineMesh);

  const bevelMesh = new THREE.Mesh(bevelGeo, mats.bladeMat);
  bevelMesh.castShadow = true;
  g.add(bevelMesh);

  g.add(new THREE.LineSegments(edgeGeo, mats.bladeEdge));
  g.add(new THREE.LineSegments(yokoteLineGeo, mats.bladeEdge));

  // 2. Brass habaki collar clasping blade root
  const habaki = addBox(g, 0.0115, 0.036, 0.028, 0, -0.002, -0.035, mats.brassMat, undefined, true);
  habaki.scale.set(0.95, 1.0, 1.0);
  // Subtle ridge along top of habaki
  addBox(g, 0.007, 0.008, 0.027, 0, 0.017, -0.035, mats.brassMat, undefined, false);

  // 3. Brass seppa spacer washers sandwiching the tsuba guard
  const seppaGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.0025, 12);
  seppaGeo.rotateX(Math.PI * 0.5);
  const seppaF = new THREE.Mesh(seppaGeo, mats.brassMat);
  seppaF.position.set(0, -0.001, -0.0205);
  seppaF.scale.set(0.76, 1.15, 1.0);
  g.add(seppaF);

  const seppaR = new THREE.Mesh(seppaGeo, mats.brassMat);
  seppaR.position.set(0, -0.001, -0.0115);
  seppaR.scale.set(0.76, 1.15, 1.0);
  g.add(seppaR);

  // 4. Sculpted oval iron tsuba handguard with polished brass outer rim
  const tsubaGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.006, 18);
  tsubaGeo.rotateX(Math.PI * 0.5);
  const tsuba = new THREE.Mesh(tsubaGeo, mats.weaponObsidian);
  tsuba.position.set(0, -0.001, -0.016);
  tsuba.scale.set(0.84, 1.08, 1.0);
  tsuba.castShadow = true;
  g.add(tsuba);

  const tsubaRimGeo = new THREE.TorusGeometry(0.042, 0.0026, 6, 20);
  const tsubaRim = new THREE.Mesh(tsubaRimGeo, mats.brassMat);
  tsubaRim.position.set(0, -0.001, -0.016);
  tsubaRim.scale.set(0.84, 1.08, 1.0);
  g.add(tsubaRim);

  // Subtle decorative steel sukashi cutouts / studs on tsuba face
  for (const sy of [-0.024, 0.022]) {
    addBox(g, 0.006, 0.01, 0.008, 0, sy, -0.016, mats.brassMat, undefined, false);
  }

  // 5. Fuchi ferrule collar directly behind the guard
  const fuchi = addCyl(g, 0.0165, 0.016, 0.018, 10, 0, -0.001, -0.001, mats.weaponSteel);
  fuchi.scale.set(0.76, 1.14, 1.0);
  const fuchiRing = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.0018, 6, 14), mats.brassMat);
  fuchiRing.position.set(0, -0.001, -0.009);
  fuchiRing.scale.set(0.76, 1.14, 1.0);
  g.add(fuchiRing);

  // 6. Two-handed curved crimson samegawa ray-skin core
  const tsukaLen = 0.255;
  const tsukaCore = addCyl(g, 0.0145, 0.0155, tsukaLen, 10, 0, -0.002, 0.128, mats.crimsonWrap);
  tsukaCore.scale.set(0.74, 1.08, 1.0);
  tsukaCore.rotation.x = 0.028;

  // 7. 9 alternating angled black silk tsuka-ito wrap bands exposing crimson diamonds
  const wrapGeo = new THREE.CylinderGeometry(0.0162, 0.0162, 0.0155, 10);
  wrapGeo.rotateX(Math.PI * 0.5);
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const z = 0.02 + t * 0.214;
    const y = -0.002 + (z - 0.128) * 0.028;
    const band = new THREE.Mesh(wrapGeo, mats.weaponGrip);
    band.position.set(0, y, z);
    band.scale.set(0.76, 1.11, 1.0);
    band.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.3;
    band.castShadow = true;
    g.add(band);
  }

  // Tiny brass menuki palm ornaments peeking on opposite sides
  addBox(g, 0.003, 0.008, 0.018, 0.012, -0.001, 0.082, mats.brassMat, undefined, false);
  addBox(g, 0.003, 0.008, 0.018, -0.012, 0.001, 0.172, mats.brassMat, undefined, false);

  // 8. Kashira metal pommel cap
  const kashira = addCyl(g, 0.016, 0.0145, 0.022, 10, 0, 0.002, 0.262, mats.weaponSteel);
  kashira.scale.set(0.76, 1.14, 1.0);
  const kashiraCap = addCyl(g, 0.012, 0.015, 0.008, 10, 0, 0.002, 0.275, mats.brassMat);
  kashiraCap.scale.set(0.76, 1.12, 1.0);

  return g;
}

function buildPistolModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const grp = mats.weaponGrip;
  const edge = mats.weaponEdge;

  // Machined steel upper slide with tapered top bevel
  addBox(g, 0.044, 0.044, 0.23, 0, 0.036, -0.055, stl, edge);
  addBox(g, 0.034, 0.01, 0.215, 0, 0.06, -0.055, stl);
  // Dark ejection port cutout inset
  addBox(g, 0.046, 0.018, 0.058, 0.002, 0.046, -0.035, obs, undefined, false);
  // Rear slide cocking serrations
  for (let i = 0; i < 4; i++) {
    addBox(g, 0.046, 0.028, 0.004, 0, 0.038, 0.02 + i * 0.01, obs, undefined, false);
  }
  // Protruding threaded barrel & dark bore
  addCyl(g, 0.011, 0.011, 0.045, 8, 0, 0.035, -0.184, stl);
  addCyl(g, 0.006, 0.006, 0.006, 8, 0, 0.035, -0.206, obs, Math.PI * 0.5, undefined, false);

  // Anodized lower frame + picatinny rail under muzzle
  addBox(g, 0.04, 0.026, 0.2, 0, 0.002, -0.042, obs, edge);
  for (let i = 0; i < 3; i++) {
    addBox(g, 0.032, 0.006, 0.012, 0, -0.013, -0.102 + i * 0.02, stl, undefined, false);
  }
  // Trigger guard & trigger
  addBox(g, 0.012, 0.006, 0.068, 0, -0.042, -0.008, obs, undefined, false);
  addBox(g, 0.012, 0.03, 0.008, 0, -0.026, -0.039, obs, undefined, false);
  const trig = addBox(g, 0.007, 0.022, 0.006, 0, -0.022, -0.002, stl, undefined, false);
  trig.rotation.x = 0.25;

  // Angled ergonomic grip + matte panels + flared mag baseplate
  const grip = addBox(g, 0.038, 0.132, 0.056, 0, -0.068, 0.046, obs, edge);
  grip.rotation.x = 0.24;
  const gripPanel = addBox(g, 0.042, 0.095, 0.044, 0, -0.068, 0.048, grp);
  gripPanel.rotation.x = 0.24;
  const basePlate = addBox(g, 0.042, 0.014, 0.066, 0, -0.134, 0.065, stl);
  basePlate.rotation.x = 0.24;

  // Rear notch sights + glowing crimson front dot
  addBox(g, 0.012, 0.012, 0.012, -0.012, 0.068, 0.048, obs, undefined, false);
  addBox(g, 0.012, 0.012, 0.012, 0.012, 0.068, 0.048, obs, undefined, false);
  addBox(g, 0.009, 0.013, 0.014, 0, 0.069, -0.158, obs, undefined, false);
  addBox(g, 0.006, 0.006, 0.004, 0, 0.072, -0.15, mats.enemyCore, undefined, false);

  return g;
}

function buildShotgunModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const grp = mats.weaponGrip;
  const edge = mats.weaponEdge;

  // Upper heavy steel barrel + ventilated top rib + crimson front bead
  addCyl(g, 0.016, 0.017, 0.62, 10, 0, 0.036, -0.25, stl);
  addBox(g, 0.012, 0.008, 0.56, 0, 0.054, -0.25, obs, undefined, false);
  addBox(g, 0.007, 0.009, 0.009, 0, 0.061, -0.535, mats.enemyCore, undefined, false);

  // Full-length lower tubular magazine + barrel clamp
  addCyl(g, 0.015, 0.015, 0.56, 10, 0, 0.002, -0.22, obs);
  addBox(g, 0.038, 0.064, 0.022, 0, 0.018, -0.45, stl);

  // Grooved ribbed pump forend
  addCyl(g, 0.026, 0.026, 0.21, 8, 0, 0.002, -0.24, grp);
  for (let i = 0; i < 5; i++) {
    addCyl(g, 0.029, 0.029, 0.014, 8, 0, 0.002, -0.32 + i * 0.04, obs, Math.PI * 0.5, undefined, false);
  }

  // Receiver with machined silver bolt carrier port
  addBox(g, 0.056, 0.072, 0.22, 0, 0.02, 0.045, obs, edge);
  addBox(g, 0.058, 0.022, 0.088, 0.002, 0.032, 0.02, stl, undefined, false);
  // Trigger guard
  addBox(g, 0.014, 0.006, 0.065, 0, -0.04, 0.09, obs, undefined, false);
  addBox(g, 0.014, 0.026, 0.008, 0, -0.025, 0.058, obs, undefined, false);

  // Angled pistol grip & contoured shoulder stock with buttpad
  const pGrip = addBox(g, 0.036, 0.115, 0.048, 0, -0.066, 0.145, grp);
  pGrip.rotation.x = 0.28;
  const stock = addBox(g, 0.046, 0.094, 0.28, 0, -0.028, 0.295, grp, edge);
  stock.rotation.x = 0.16;
  const pad = addBox(g, 0.048, 0.106, 0.022, 0, -0.054, 0.435, obs);
  pad.rotation.x = 0.16;

  return g;
}

function buildSmgModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const grp = mats.weaponGrip;
  const edge = mats.weaponEdge;

  // Compact tactical receiver + silver bolt port & side charging handle
  addBox(g, 0.058, 0.086, 0.3, 0, 0.02, -0.04, obs, edge);
  addBox(g, 0.06, 0.02, 0.065, 0.002, 0.034, -0.03, stl, undefined, false);
  addBox(g, 0.036, 0.01, 0.012, -0.038, 0.042, -0.14, stl, undefined, false);

  // Vented cylindrical suppressor / shroud
  addCyl(g, 0.022, 0.022, 0.22, 10, 0, 0.026, -0.29, stl);
  for (let i = 0; i < 4; i++) {
    addCyl(g, 0.024, 0.024, 0.009, 10, 0, 0.026, -0.22 - i * 0.045, obs, Math.PI * 0.5, undefined, false);
  }

  // Top picatinny rail & open reflex optic hood with crimson dot
  addBox(g, 0.028, 0.012, 0.22, 0, 0.068, -0.05, stl);
  addBox(g, 0.034, 0.01, 0.044, 0, 0.078, -0.025, obs);
  addBox(g, 0.005, 0.028, 0.03, -0.016, 0.095, -0.025, obs);
  addBox(g, 0.005, 0.028, 0.03, 0.016, 0.095, -0.025, obs);
  addBox(g, 0.036, 0.005, 0.03, 0, 0.11, -0.025, obs);
  addBox(g, 0.005, 0.005, 0.005, 0, 0.094, -0.025, mats.enemyCore, undefined, false);

  // Vertical foregrip & extended stick mag
  addCyl(g, 0.015, 0.014, 0.1, 8, 0, -0.064, -0.145, grp, 0);
  const mag = addBox(g, 0.028, 0.195, 0.046, 0, -0.1, -0.065, obs, edge);
  mag.rotation.x = -0.1;

  // Pistol grip & twin-rod collapsible skeleton stock
  const grip = addBox(g, 0.034, 0.118, 0.048, 0, -0.072, 0.07, grp);
  grip.rotation.x = 0.22;
  addCyl(g, 0.006, 0.006, 0.21, 6, -0.022, 0.028, 0.21, stl);
  addCyl(g, 0.006, 0.006, 0.21, 6, 0.022, 0.028, 0.21, stl);
  addBox(g, 0.048, 0.095, 0.018, 0, 0.0, 0.315, obs, edge);

  return g;
}

function buildAk47Model(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const grp = mats.weaponGrip;
  const wood = mats.weaponWood;
  const edge = mats.weaponEdge;

  // Stamped receiver + ribbed dust cover + steel bolt carrier
  addBox(g, 0.052, 0.072, 0.33, 0, 0.018, 0.01, obs, edge);
  addBox(g, 0.042, 0.022, 0.26, 0, 0.062, 0.03, stl);
  addBox(g, 0.014, 0.018, 0.11, 0.028, 0.036, -0.02, stl, undefined, false); // charging handle + bolt

  // Warm mahogany wood upper & lower handguards
  addBox(g, 0.054, 0.048, 0.19, 0, 0.008, -0.25, wood, edge);
  addBox(g, 0.038, 0.024, 0.165, 0, 0.052, -0.24, wood);
  // Rear iron sight block
  addBox(g, 0.034, 0.03, 0.065, 0, 0.062, -0.125, obs);

  // Machined 10-sided steel barrel + gas tube + 45° gas block
  addCyl(g, 0.012, 0.013, 0.44, 10, 0, 0.024, -0.44, stl);
  addCyl(g, 0.011, 0.011, 0.24, 8, 0, 0.055, -0.34, stl);
  const gasBlock = addBox(g, 0.026, 0.046, 0.034, 0, 0.042, -0.455, obs);
  gasBlock.rotation.x = 0.28;

  // Hooded A-frame front sight post + slant muzzle brake
  addBox(g, 0.022, 0.058, 0.024, 0, 0.054, -0.605, obs);
  addBox(g, 0.006, 0.026, 0.01, 0, 0.088, -0.605, stl, undefined, false);
  const brake = addCyl(g, 0.014, 0.015, 0.052, 8, 0, 0.024, -0.665, stl);
  brake.rotation.x = 0.08;

  // 3-segment smooth curved ribbed banana magazine
  const mag1 = addBox(g, 0.032, 0.088, 0.064, 0, -0.052, -0.09, obs, edge);
  mag1.rotation.x = -0.2;
  const mag2 = addBox(g, 0.031, 0.088, 0.06, 0, -0.122, -0.118, obs, edge);
  mag2.rotation.x = -0.45;
  const mag3 = addBox(g, 0.03, 0.082, 0.056, 0, -0.184, -0.165, obs, edge);
  mag3.rotation.x = -0.7;

  // Dark polymer grip & classic angled wooden buttstock
  const grip = addBox(g, 0.034, 0.118, 0.048, 0, -0.072, 0.11, grp);
  grip.rotation.x = 0.28;
  const stock = addBox(g, 0.042, 0.094, 0.3, 0, -0.022, 0.315, wood, edge);
  stock.rotation.x = 0.17;
  const buttPlate = addBox(g, 0.044, 0.104, 0.016, 0, -0.048, 0.465, stl);
  buttPlate.rotation.x = 0.17;

  return g;
}

function buildRpgModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const grp = mats.weaponGrip;
  const wood = mats.weaponWood;
  const edge = mats.weaponEdge;

  // Main shoulder launch tube
  addCyl(g, 0.04, 0.04, 0.84, 12, 0, 0.025, 0.02, obs, Math.PI * 0.5, edge);
  // Iconic mahogany wooden heat-shield sleeve along shoulder rest section
  addCyl(g, 0.048, 0.048, 0.36, 10, 0, 0.025, 0.08, wood);
  addCyl(g, 0.05, 0.05, 0.02, 10, 0, 0.025, -0.095, stl);
  addCyl(g, 0.05, 0.05, 0.02, 10, 0, 0.025, 0.255, stl);

  // Flared rear steel venturi exhaust nozzle (narrow 0.042 at tube -Z -> flared 0.078 at rear +Z)
  addCyl(g, 0.042, 0.078, 0.19, 12, 0, 0.025, 0.5, stl, -Math.PI * 0.5, edge);
  addCyl(g, 0.078, 0.072, 0.026, 12, 0, 0.025, 0.605, obs, -Math.PI * 0.5);

  // Forward firing grip + trigger guard + rear support handle
  const grip = addBox(g, 0.036, 0.135, 0.048, 0, -0.072, -0.15, grp);
  grip.rotation.x = 0.18;
  addBox(g, 0.012, 0.006, 0.05, 0, -0.048, -0.19, obs, undefined, false);
  const foreGrip = addBox(g, 0.032, 0.11, 0.044, 0, -0.064, 0.085, grp);
  foreGrip.rotation.x = -0.08;

  // Flip-up front & rear iron ladder sights
  addBox(g, 0.016, 0.092, 0.02, 0, 0.105, -0.27, stl);
  addBox(g, 0.016, 0.066, 0.02, 0, 0.09, 0.14, stl);
  addBox(g, 0.008, 0.008, 0.008, 0, 0.146, -0.27, mats.enemyCore, undefined, false);

  // PG-7V Warhead protruding from muzzle: tail boom + double-tapered cone + crimson band + nose fuse
  addCyl(g, 0.024, 0.032, 0.16, 8, 0, 0.025, -0.44, stl);
  addCyl(g, 0.072, 0.028, 0.14, 10, 0, 0.025, -0.56, obs, -Math.PI * 0.5, edge);
  addCyl(g, 0.012, 0.072, 0.16, 10, 0, 0.025, -0.71, obs, -Math.PI * 0.5, edge);
  addCyl(g, 0.066, 0.066, 0.028, 10, 0, 0.025, -0.585, mats.enemyCore);
  addCyl(g, 0.01, 0.016, 0.042, 8, 0, 0.025, -0.805, stl);

  return g;
}

function buildRevolverModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const wood = mats.weaponWood;
  const edge = mats.weaponEdge;

  // Long heavy vented-rib steel barrel
  addCyl(g, 0.015, 0.016, 0.34, 8, 0, 0.044, -0.175, stl, Math.PI * 0.5, edge);
  addBox(g, 0.02, 0.016, 0.32, 0, 0.06, -0.17, stl, edge);
  addBox(g, 0.022, 0.016, 0.24, 0, 0.024, -0.15, obs); // underlug ejector housing
  addCyl(g, 0.008, 0.008, 0.01, 8, 0, 0.044, -0.348, obs, Math.PI * 0.5, undefined, false);

  // Sculpted frame + 6-chamber fluted steel cylinder
  addBox(g, 0.036, 0.072, 0.125, 0, 0.028, 0.018, stl, edge);
  const cyl = addCyl(g, 0.027, 0.027, 0.068, 12, 0, 0.028, -0.015, obs, Math.PI * 0.5, edge);
  cyl.rotation.z = 0.26;
  // External hammer spur + trigger guard
  const hammer = addBox(g, 0.012, 0.026, 0.022, 0, 0.064, 0.074, stl);
  hammer.rotation.x = 0.65;
  addBox(g, 0.012, 0.006, 0.062, 0, -0.034, -0.006, obs, undefined, false);
  addBox(g, 0.012, 0.028, 0.008, 0, -0.019, -0.035, obs, undefined, false);

  // Classic mahogany curved grip + brass cap
  const grip = addBox(g, 0.034, 0.132, 0.056, 0, -0.068, 0.062, wood, edge);
  grip.rotation.x = 0.36;
  const butt = addBox(g, 0.036, 0.014, 0.06, 0, -0.134, 0.088, mats.brassMat);
  butt.rotation.x = 0.36;

  // Crimson front blade sight
  addBox(g, 0.008, 0.018, 0.016, 0, 0.078, -0.31, mats.enemyCore, undefined, false);
  return g;
}

function buildRailgunModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const edge = mats.weaponEdge;

  // Main electromagnetic chassis + buttstock
  addBox(g, 0.072, 0.105, 0.36, 0, 0.022, 0.02, obs, edge);
  const stock = addBox(g, 0.048, 0.11, 0.28, 0, -0.018, 0.32, obs, edge);
  stock.rotation.x = 0.14;
  addBox(g, 0.052, 0.115, 0.02, 0, -0.036, 0.46, stl);
  const grip = addBox(g, 0.036, 0.125, 0.052, 0, -0.076, 0.1, mats.weaponGrip);
  grip.rotation.x = 0.26;

  // Twin parallel split accelerator rails flanking glowing cyan plasma channel
  addBox(g, 0.024, 0.026, 0.56, -0.028, 0.034, -0.4, stl, mats.ricochetEdge);
  addBox(g, 0.024, 0.026, 0.56, 0.028, 0.034, -0.4, stl, mats.ricochetEdge);
  addBox(g, 0.018, 0.014, 0.52, 0, 0.034, -0.39, mats.jumpPadMat, undefined, false);

  // Brass/copper magnetic induction coil bands
  for (let i = 0; i < 4; i++) {
    addBox(g, 0.088, 0.064, 0.022, 0, 0.034, -0.22 - i * 0.12, mats.brassMat, undefined, false);
  }

  // Holographic precision optic hood
  addBox(g, 0.044, 0.042, 0.15, 0, 0.095, -0.02, obs, mats.ricochetEdge);
  addBox(g, 0.016, 0.016, 0.006, 0, 0.095, -0.095, mats.jumpPadMat, undefined, false);

  // Under-barrel capacitor pack
  addBox(g, 0.058, 0.052, 0.24, 0, -0.046, -0.14, stl, edge);
  return g;
}

function buildDualModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const obs = mats.weaponObsidian;
  const stl = mats.weaponSteel;
  const edge = mats.weaponEdge;

  // Sleek ported machine pistol with extended mag & compensator
  addBox(g, 0.042, 0.048, 0.24, 0, 0.034, -0.05, obs, edge);
  addBox(g, 0.036, 0.014, 0.22, 0, 0.06, -0.045, stl);
  addBox(g, 0.032, 0.034, 0.06, 0, 0.034, -0.195, stl, edge); // ported compensator
  addBox(g, 0.038, 0.026, 0.18, 0, 0.0, -0.035, obs, edge);
  const grip = addBox(g, 0.034, 0.125, 0.048, 0, -0.066, 0.045, mats.weaponGrip);
  grip.rotation.x = 0.22;
  const extMag = addBox(g, 0.028, 0.12, 0.038, 0, -0.155, 0.072, stl, edge);
  extMag.rotation.x = 0.22;
  addBox(g, 0.007, 0.007, 0.006, 0, 0.07, -0.15, mats.enemyCore, undefined, false);
  return g;
}

function buildShurikenModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const bladeGeo = new THREE.ConeGeometry(0.032, 0.115, 4);
  bladeGeo.scale(0.32, 1.0, 1.0);
  // 4 razor-sharp bevel points radiating horizontally in XZ plane
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Mesh(bladeGeo, mats.bladeMat);
    const a = (i * Math.PI) / 2;
    arm.rotation.z = -Math.PI * 0.5;
    arm.rotation.y = a;
    arm.position.set(Math.cos(a) * 0.072, 0, -Math.sin(a) * 0.072);
    arm.castShadow = true;
    g.add(arm);
    arm.add(new THREE.LineSegments(new THREE.EdgesGeometry(bladeGeo, 25), mats.bladeEdge));
  }
  const hubGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.012, 8);
  const hub = new THREE.Mesh(hubGeo, mats.weaponObsidian);
  g.add(hub);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 12), mats.enemyCore);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 0.005;
  g.add(ring);
  return g;
}

function buildBottleModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const body = addCyl(g, 0.055, 0.058, 0.21, 10, 0, -0.02, 0, mats.bottleMat, 0, mats.glassEdge, false);
  body.castShadow = true;
  addCyl(g, 0.024, 0.055, 0.065, 10, 0, 0.115, 0, mats.bottleMat, 0, undefined, false);
  addCyl(g, 0.02, 0.022, 0.085, 10, 0, 0.185, 0, mats.bottleMat, 0, undefined, false);
  addCyl(g, 0.025, 0.025, 0.014, 10, 0, 0.228, 0, mats.brassMat, 0, undefined, false);
  // Dark label band
  addCyl(g, 0.057, 0.058, 0.075, 10, 0, -0.03, 0, mats.weaponGrip, 0, undefined, false);
  return g;
}

function buildMonitorModel(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.4, 0.27, 0.045, 0, 0.03, -0.02, mats.weaponObsidian, mats.weaponEdge);
  addBox(g, 0.34, 0.21, 0.012, 0, 0.03, -0.045, mats.glass, mats.weaponEdge, false);
  addBox(g, 0.22, 0.16, 0.06, 0, 0.03, 0.025, mats.weaponObsidian);
  addBox(g, 0.05, 0.11, 0.03, 0, -0.11, 0.02, mats.weaponSteel);
  addBox(g, 0.18, 0.016, 0.13, 0, -0.165, 0.01, mats.weaponSteel, mats.weaponEdge);
  return g;
}

// Cache one sculpted prototype per (MaterialLibrary, ItemType) so clones share GPU buffers cleanly
const TEMPLATE_CACHE = new WeakMap<MaterialLibrary, Map<ItemType, THREE.Group>>();

function getTemplate(type: ItemType, mats: MaterialLibrary): THREE.Group {
  let map = TEMPLATE_CACHE.get(mats);
  if (!map) {
    map = new Map();
    TEMPLATE_CACHE.set(mats, map);
  }
  let tpl = map.get(type);
  if (!tpl) {
    if (type === 'katana') tpl = buildKatanaModel(mats);
    else if (type === 'pistol') tpl = buildPistolModel(mats);
    else if (type === 'revolver') tpl = buildRevolverModel(mats);
    else if (type === 'shotgun') tpl = buildShotgunModel(mats);
    else if (type === 'smg') tpl = buildSmgModel(mats);
    else if (type === 'dual') tpl = buildDualModel(mats);
    else if (type === 'ak47') tpl = buildAk47Model(mats);
    else if (type === 'railgun') tpl = buildRailgunModel(mats);
    else if (type === 'rpg') tpl = buildRpgModel(mats);
    else if (type === 'shuriken') tpl = buildShurikenModel(mats);
    else if (type === 'bottle') tpl = buildBottleModel(mats);
    else tpl = buildMonitorModel(mats);
    map.set(type, tpl);
  }
  return tpl;
}

/** Returns a lightweight clone sharing GPU geometry/materials for sculpted low-poly weapons facing -Z */
export function buildItemModel(type: ItemType, mats: MaterialLibrary): THREE.Group {
  return getTemplate(type, mats).clone(true);
}
