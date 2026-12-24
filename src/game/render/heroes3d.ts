import * as THREE from 'three';
import type { CharacterId } from '../types';
import {
  finalizeRig,
  lathe,
  makeDrapedSheet,
  makePivot,
  type Rig3D,
  type SharedMaterials,
} from './materials3d';

export function buildHeroRig(id: CharacterId, m: SharedMaterials): Rig3D {
  if (id === 'lyra') return buildLyraRig(m);
  if (id === 'kael') return buildKaelRig(m);
  return buildVaelenRig(m);
}

/**
 * VAELEN — Inquisidor de Brasa:
 * Armadura gótica de acero gris forjado con filigrana dorada, hombreras curvas,
 * bufanda ocre-dorada, yelmo gótico con cresta central y guadaña creciente.
 */
export function buildVaelenRig(m: SharedMaterials): Rig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const makeKnightLeg = (x: number) => {
    const leg = makePivot(x, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.25, 8, 16), m.steelDark);
    thigh.position.y = -0.2;
    const poleyn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 6), m.steelBright);
    poleyn.rotation.x = Math.PI * 0.5;
    poleyn.position.set(0, -0.4, 0.08);
    const poleynTrim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 14), m.bronze);
    poleynTrim.position.set(0, -0.4, 0.03);
    const greave = lathe(
      [
        [0.078, -0.74],
        [0.105, -0.54],
        [0.095, -0.4],
      ],
      m.steelDark,
      16
    );
    const sabaton = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 6, 12), m.steelBright);
    sabaton.rotation.x = Math.PI * 0.5;
    sabaton.position.set(0, -0.77, 0.07);
    leg.add(thigh, poleyn, poleynTrim, greave, sabaton);
    return leg;
  };
  const leftLeg = makeKnightLeg(-0.17);
  const rightLeg = makeKnightLeg(0.17);
  body.add(leftLeg, rightLeg);

  const cuirass = lathe(
    [
      [0.21, 0.82],
      [0.195, 0.96],
      [0.27, 1.18],
      [0.33, 1.38],
      [0.24, 1.5],
      [0.14, 1.54],
    ],
    m.steelDark,
    24
  );
  cuirass.scale.set(1.1, 1, 0.82);
  body.add(cuirass);

  const sternumRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.56, 8), m.steelBright);
  sternumRidge.position.set(0, 1.2, 0.25);
  sternumRidge.rotation.x = -0.14;
  const chestFiligree = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), m.bronze);
  chestFiligree.scale.set(1.0, 1.45, 0.32);
  chestFiligree.position.set(0, 1.24, 0.26);
  body.add(sternumRidge, chestFiligree);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.068, 12, 24), m.ochreCloth);
  scarf.rotation.x = Math.PI * 0.5 + 0.14;
  scarf.position.set(0, 1.52, 0.02);
  body.add(scarf);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.036, 10, 22), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.y = 0.88;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), m.bronze);
  buckle.scale.set(1.1, 1.1, 0.45);
  buckle.position.set(0, 0.88, 0.24);
  body.add(belt, buckle);

  for (const side of [-1, 1]) {
    const tasset = makeDrapedSheet(0.24, 0.28, 0.4, 0.07, 0.008, true, m.steelDark);
    tasset.position.set(side * 0.22, 0.88, 0.06);
    tasset.rotation.y = side * 0.95;
    const tassetTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), m.bronze);
    tassetTrim.position.set(side * 0.26, 0.72, 0.12);
    tassetTrim.rotation.z = side * 0.15;
    body.add(tasset, tassetTrim);
  }
  const darkSkirt = makeDrapedSheet(0.28, 0.34, 0.54, 0.05, 0.015, true, m.obsidian);
  darkSkirt.position.set(0, 0.86, 0.14);
  body.add(darkSkirt);

  for (const side of [-1, 1]) {
    const pauldronGrp = new THREE.Group();
    pauldronGrp.position.set(side * 0.38, 1.44, 0);
    pauldronGrp.rotation.z = -side * 0.42;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      m.steelDark
    );
    dome.scale.set(1.05, 0.92, 1.15);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 10, 22), m.bronze);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = -0.04;
    rim.scale.set(1.04, 1.12, 1);
    pauldronGrp.add(dome, rim);

    for (let l = 1; l <= 3; l++) {
      const lame = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155 - l * 0.012, 0.17 - l * 0.012, 0.075, 16, 1, true),
        l % 2 === 1 ? m.steelBright : m.steelDark
      );
      lame.position.set(side * 0.02, -0.06 - l * 0.075, 0);
      pauldronGrp.add(lame);
    }
    body.add(pauldronGrp);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), m.steelDark);
  cranium.scale.set(0.92, 1.14, 1.08);
  head.add(cranium);

  const crestShape = new THREE.Shape();
  crestShape.moveTo(0, -0.02);
  crestShape.quadraticCurveTo(0.24, 0.12, 0.04, 0.32);
  crestShape.quadraticCurveTo(-0.18, 0.22, -0.22, -0.02);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  crestGeo.center();
  const crest = new THREE.Mesh(crestGeo, m.steelBright);
  crest.rotation.y = Math.PI * 0.5;
  crest.position.set(0, 0.14, -0.02);
  head.add(crest);

  const visorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.145, 0.26, 6), m.steelDark);
  visorBase.position.set(0, -0.04, 0.06);
  const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.08), m.steelBright);
  noseBridge.position.set(0, -0.03, 0.19);
  const browRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.018, 8, 18, Math.PI * 0.85),
    m.bronze
  );
  browRim.rotation.x = Math.PI * 0.5;
  browRim.rotation.z = -Math.PI * 0.42;
  browRim.position.set(0, 0.05, 0.03);
  const darkSlitH = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.03, 0.05), m.obsidian);
  darkSlitH.position.set(0, 0.02, 0.185);
  const darkSlitV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.05), m.obsidian);
  darkSlitV.position.set(0, -0.06, 0.185);
  head.add(visorBase, noseBridge, browRim, darkSlitH, darkSlitV);
  body.add(head);

  const cape = makePivot(0, 1.48, -0.18);
  const capeMesh = makeDrapedSheet(0.68, 1.38, 1.42, 0.22, 0.055, false, m.ochreCloth);
  capeMesh.position.set(-0.08, 0, -0.02);
  cape.add(capeMesh);
  body.add(cape);

  const makeKnightArm = (x: number) => {
    const arm = makePivot(x, 1.38, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 8, 12), m.steelDark);
    upper.position.y = -0.18;
    const elbow = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), m.steelBright);
    elbow.position.y = -0.35;
    const vambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.065, 0.26, 12), m.steelDark);
    vambrace.position.y = -0.5;
    const gauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), m.bronze);
    gauntlet.position.y = -0.64;
    arm.add(upper, elbow, vambrace, gauntlet);
    return arm;
  };
  const leftArm = makeKnightArm(-0.42);
  const rightArm = makeKnightArm(0.42);
  body.add(leftArm, rightArm);

  const scythe = new THREE.Group();
  scythe.position.set(0.06, -0.58, 0.08);
  scythe.rotation.set(-0.28, 0.25, -0.22);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 2.65, 12), m.obsidian);
  shaft.position.y = 0.65;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.22, 12), m.bronze);
  collar.position.y = 1.92;

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.08, 0.06);
  bladeShape.bezierCurveTo(-0.45, 0.28, -1.08, 0.08, -1.48, -0.58);
  bladeShape.bezierCurveTo(-1.05, -0.18, -0.48, -0.02, -0.02, -0.08);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.016);
  const blade = new THREE.Mesh(bladeGeo, m.steelBright);
  blade.position.set(0, 1.92, 0);
  blade.rotation.y = Math.PI * 0.5;

  const filigreeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.96, 0.02),
    new THREE.Vector3(0, 2.08, 0.46),
    new THREE.Vector3(0, 1.88, 0.98),
    new THREE.Vector3(0, 1.42, 1.38),
  ]);
  const filigree = new THREE.Mesh(
    new THREE.TubeGeometry(filigreeCurve, 18, 0.024, 8, false),
    m.bronze
  );

  scythe.add(shaft, collar, blade, filigree);
  rightArm.add(scythe);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm, weapon: scythe, cape });
}

/** LYRA — Tejedora Rúnica */
export function buildLyraRig(m: SharedMaterials): Rig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const makeWitchLeg = (x: number) => {
    const leg = makePivot(x, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.24, 8, 14), m.skinPale);
    thigh.position.y = -0.18;
    const garter = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.015, 8, 16), m.bronze);
    garter.rotation.x = Math.PI * 0.5;
    garter.position.y = -0.32;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 8, 14), m.leatherDark);
    boot.position.y = -0.56;
    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), m.leatherDark);
    heel.scale.set(0.84, 0.65, 1.5);
    heel.position.set(0, -0.78, 0.05);
    leg.add(thigh, garter, boot, heel);
    return leg;
  };
  const leftLeg = makeWitchLeg(-0.135);
  const rightLeg = makeWitchLeg(0.135);
  body.add(leftLeg, rightLeg);

  const corset = lathe(
    [
      [0.24, 0.76],
      [0.145, 0.98],
      [0.225, 1.2],
      [0.235, 1.32],
      [0.16, 1.38],
    ],
    m.obsidian,
    24
  );
  body.add(corset);

  const upperSkin = lathe(
    [
      [0.185, 1.3],
      [0.13, 1.46],
      [0.075, 1.57],
    ],
    m.skinPale,
    18
  );
  body.add(upperSkin);

  const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 10, 22), m.bronze);
  waistBelt.rotation.x = Math.PI * 0.5;
  waistBelt.position.y = 0.96;
  const collarChoker = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 18), m.bronze);
  collarChoker.rotation.x = Math.PI * 0.5;
  collarChoker.position.y = 1.5;
  body.add(waistBelt, collarChoker);

  const cape = makePivot(0, 1.44, -0.09);
  const cloakBack = makeDrapedSheet(0.5, 0.82, 1.36, 0.11, 0.032, false, m.jadeCloth);
  cloakBack.position.set(0, 0, -0.02);
  cape.add(cloakBack);
  body.add(cape);

  const hipBelt = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 8, 22), m.bronze);
  hipBelt.rotation.x = Math.PI * 0.5 + 0.12;
  hipBelt.position.y = 0.82;
  body.add(hipBelt);

  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 16), m.skinPale);
  face.scale.set(0.92, 1.05, 0.96);
  head.add(face);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.184, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.64),
    m.silverHair
  );
  hairCap.position.set(0, 0.02, -0.02);
  head.add(hairCap);

  // Cabello plateado separado por detrás de la capa para evitar clipping / z-fighting al moverse
  const hairVeil = makeDrapedSheet(0.4, 0.46, 0.42, 0.08, 0.022, false, m.silverHair);
  hairVeil.position.set(0, 0.06, -0.175);
  hairVeil.rotation.x = 0.22;
  head.add(hairVeil);

  for (const side of [-1, 1]) {
    const bang = makeDrapedSheet(0.08, 0.05, 0.36, 0.02, 0.008, true, m.silverHair);
    bang.position.set(side * 0.145, 0.05, 0.07);
    bang.rotation.y = side * 0.55;
    head.add(bang);
  }

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), m.jadeGlow);
  eyeL.position.set(-0.058, 0.01, 0.154);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.058;
  head.add(eyeL, eyeR);

  const hat = new THREE.Group();
  hat.position.set(0, 0.13, -0.02);
  hat.rotation.set(-0.08, 0, -0.14);
  const brim = lathe(
    [
      [0.16, 0.04],
      [0.36, 0.01],
      [0.54, -0.04],
    ],
    m.obsidian,
    26
  );
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 10, 22), m.bronze);
  band.rotation.x = Math.PI * 0.5;
  band.position.y = 0.06;
  const hatCrown = lathe(
    [
      [0.185, 0.04],
      [0.15, 0.22],
      [0.09, 0.42],
      [0.015, 0.58],
    ],
    m.obsidian,
    20
  );
  hatCrown.rotation.z = -0.18;
  hatCrown.position.x = 0.04;
  hat.add(brim, band, hatCrown);
  head.add(hat);

  body.add(head);

  const makeWitchArm = (x: number) => {
    const arm = makePivot(x, 1.34, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.18, 8, 12), m.skinPale);
    upper.position.y = -0.14;
    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.26, 8, 12), m.leatherDark);
    glove.position.y = -0.4;
    arm.add(upper, glove);
    return arm;
  };
  const leftArm = makeWitchArm(-0.29);
  const rightArm = makeWitchArm(0.29);
  body.add(leftArm, rightArm);

  const staff = new THREE.Group();
  staff.position.set(0, -0.5, 0.14);
  staff.rotation.x = Math.PI * 0.22;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 1.95, 12), m.bronze);
  rod.position.y = 0.44;
  staff.add(rod);

  const spinner = new THREE.Group();
  spinner.position.y = 1.48;
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 10, 22), m.bronze);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 10, 20), m.goldGlow);
  r2.rotation.y = Math.PI * 0.5;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 14), m.jadeGlow);
  spinner.add(r1, r2, orb);
  staff.add(spinner);

  rightArm.add(staff);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm, cape, spinner });
}

/** KAEL — Alquimista Carmesí */
export function buildKaelRig(m: SharedMaterials): Rig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const leftLeg = makePivot(-0.16, 0.74, 0);
  const lLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.48, 6, 12), m.leatherDark);
  lLeg.position.y = -0.36;
  leftLeg.add(lLeg);
  const rightLeg = makePivot(0.16, 0.74, 0);
  rightLeg.add(lLeg.clone());
  body.add(leftLeg, rightLeg);

  const coat = lathe(
    [
      [0.4, 0.45],
      [0.24, 0.86],
      [0.29, 1.24],
      [0.24, 1.44],
      [0.18, 1.56],
    ],
    m.burgundy,
    22
  );
  body.add(coat);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 8, 20), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.y = 0.88;
  body.add(belt);
  for (const x of [-0.2, 0, 0.2]) {
    const vial = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.09, 6, 10), m.crimsonGlow);
    vial.position.set(x, 0.84, 0.25 - Math.abs(x) * 0.2);
    body.add(vial);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 14), m.crimsonCloth);
  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0.14),
    new THREE.Vector3(0, -0.03, 0.35),
    new THREE.Vector3(0, -0.12, 0.46),
  ]);
  const beak = new THREE.Mesh(
    new THREE.TubeGeometry(beakCurve, 10, 0.056, 10, false),
    m.steelBright
  );
  const goggleL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), m.obsidian);
  goggleL.position.set(-0.08, 0.04, 0.16);
  const goggleR = goggleL.clone();
  goggleR.position.x = 0.08;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.035, 22), m.leatherDark);
  brim.position.y = 0.14;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.24, 18), m.burgundy);
  crown.position.y = 0.27;
  head.add(mask, beak, goggleL, goggleR, brim, crown);
  body.add(head);

  const leftArm = makePivot(-0.36, 1.34, 0);
  const lA = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.42, 6, 12), m.burgundy);
  lA.position.y = -0.28;
  const handFlask = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.1, 8, 10), m.crimsonGlow);
  handFlask.position.set(0, -0.52, 0.16);
  leftArm.add(lA, handFlask);
  body.add(leftArm);

  const rightArm = makePivot(0.36, 1.34, 0);
  rightArm.add(lA.clone());
  const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.5, 8), m.goldGlow);
  dagger.rotation.x = Math.PI * 0.5;
  dagger.position.set(0, -0.52, 0.24);
  rightArm.add(dagger);
  body.add(rightArm);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm });
}
