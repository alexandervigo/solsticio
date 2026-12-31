import * as THREE from 'three';
import type { SkinDef } from '../../types';
import { finalizeRig, lathe, makeDrapedSheet, makePivot, type Rig3D, type SharedMaterials } from '../materials3d';
import { createVaelenBladeFireGeometry, createVaelenBladeFireMaterial } from '../vaelenVfx3d';
import { attachGlbWeapon, attachModularHeroGlb } from '../weaponGlb3d';
import { createHeroRoot } from './heroRigShared';

export function buildVaelenRig(
  m: SharedMaterials,
  owned: THREE.Material[] = [],
  ornament: SkinDef['ornament'] = 'none'
): Rig3D {
  const { root, rollPivot, body } = createHeroRoot(0.94);

  const makeKnightLeg = (x: number) => {
    const leg = makePivot(x, 0.88, 0);
    const legFallback = new THREE.Group();
    const thigh = lathe(
      [
        [0.088, -0.43],
        [0.105, -0.26],
        [0.112, -0.08],
        [0.095, 0.0],
      ],
      m.steelDark,
      16
    );
    const cuisseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.01, 6, 16), m.bronze);
    cuisseTrim.rotation.x = Math.PI * 0.5;
    cuisseTrim.position.y = -0.36;
    legFallback.add(thigh, cuisseTrim);
    leg.add(legFallback);

    const shin = makePivot(0, -0.43, 0);
    const shinFallback = new THREE.Group();
    const poleyn = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 1), m.steelBright);
    poleyn.scale.set(0.92, 1.12, 0.85);
    poleyn.position.set(0, 0.0, 0.065);
    const greave = lathe(
      [
        [0.058, -0.4],
        [0.078, -0.24],
        [0.094, -0.06],
        [0.084, 0.02],
      ],
      m.steelDark,
      16
    );
    const sabaton = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.24, 8), m.steelBright);
    sabaton.rotation.x = Math.PI * 0.5;
    sabaton.scale.set(1.0, 1.0, 0.65);
    sabaton.position.set(0, -0.41, 0.09);
    shinFallback.add(poleyn, greave, sabaton);
    shin.add(shinFallback);
    leg.add(shin);
    return { leg, shin, legFallback, shinFallback };
  };
  const { leg: leftLeg, shin: leftShin, legFallback: legLFallback, shinFallback: shinLFallback } = makeKnightLeg(-0.145);
  const { leg: rightLeg, shin: rightShin, legFallback: legRFallback, shinFallback: shinRFallback } = makeKnightLeg(0.145);
  body.add(leftLeg, rightLeg);

  const pelvis = lathe(
    [
      [0.2, 0.78],
      [0.19, 0.88],
      [0.165, 0.94],
    ],
    m.obsidian,
    18
  );
  body.add(pelvis);

  const torso = makePivot(0, 0.9, 0);
  const torsoFallback = new THREE.Group();
  torso.add(torsoFallback);
  body.add(torso);

  const cuirass = lathe(
    [
      [0.155, 0.0],
      [0.168, 0.14],
      [0.245, 0.36],
      [0.295, 0.54],
      [0.225, 0.66],
      [0.115, 0.72],
    ],
    m.steelDark,
    24
  );
  cuirass.scale.set(1.12, 1, 0.78);
  torsoFallback.add(cuirass);

  const chestPlateShape = new THREE.Shape();
  chestPlateShape.moveTo(0, -0.22);
  chestPlateShape.quadraticCurveTo(0.16, -0.06, 0.21, 0.18);
  chestPlateShape.lineTo(0.08, 0.22);
  chestPlateShape.lineTo(0, 0.12);
  chestPlateShape.lineTo(-0.08, 0.22);
  chestPlateShape.lineTo(-0.21, 0.18);
  chestPlateShape.quadraticCurveTo(-0.16, -0.06, 0, -0.22);
  const chestPlateGeo = new THREE.ExtrudeGeometry(chestPlateShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  chestPlateGeo.center();
  const chestPlate = new THREE.Mesh(chestPlateGeo, m.steelBright);
  chestPlate.scale.set(0.84, 0.88, 1);
  chestPlate.position.set(0, 0.38, 0.185);
  chestPlate.rotation.x = -0.14;
  const chestTrim = new THREE.Mesh(chestPlateGeo, m.bronze);
  chestTrim.scale.set(0.89, 0.92, 0.65);
  chestTrim.position.set(0, 0.38, 0.178);
  chestTrim.rotation.x = -0.14;
  torsoFallback.add(chestTrim, chestPlate);

  const gorget = lathe(
    [
      [0.175, 0.62],
      [0.195, 0.68],
      [0.145, 0.75],
    ],
    m.ochreCloth,
    20
  );
  gorget.scale.set(1.06, 1, 0.94);
  torsoFallback.add(gorget);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 10, 22), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.scale.set(1.08, 0.84, 1);
  belt.position.y = 0.04;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), m.bronze);
  buckle.scale.set(1.15, 0.95, 0.4);
  buckle.position.set(0, 0.04, 0.175);
  torsoFallback.add(belt, buckle);

  for (const side of [-1, 1]) {
    const tasset = makeDrapedSheet(0.2, 0.26, 0.42, 0.075, 0.008, true, m.steelDark);
    tasset.position.set(side * 0.18, 0.03, 0.04);
    tasset.rotation.y = side * 0.92;
    torsoFallback.add(tasset);
  }
  const frontTabard = makeDrapedSheet(0.22, 0.26, 0.58, 0.04, 0.016, true, m.obsidian);
  frontTabard.position.set(0, 0.02, 0.14);
  torsoFallback.add(frontTabard);

  const head = makePivot(0, 0.86, 0.02);
  const headFallback = new THREE.Group();
  head.add(headFallback);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.14, 12), m.obsidian);
  neck.position.y = -0.11;
  headFallback.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), m.steelDark);
  cranium.scale.set(0.88, 1.12, 1.08);
  headFallback.add(cranium);

  const visorCone = lathe(
    [
      [0.035, -0.19],
      [0.125, -0.09],
      [0.155, 0.02],
      [0.135, 0.09],
    ],
    m.steelDark,
    6
  );
  visorCone.position.set(0, 0.0, 0.045);
  visorCone.rotation.y = Math.PI / 6;
  headFallback.add(visorCone);

  const crestShape = new THREE.Shape();
  crestShape.moveTo(-0.18, -0.04);
  crestShape.quadraticCurveTo(-0.08, 0.24, 0.14, 0.18);
  crestShape.quadraticCurveTo(0.2, 0.08, 0.16, -0.15);
  crestShape.lineTo(0.11, -0.14);
  crestShape.quadraticCurveTo(0.12, 0.06, 0.06, 0.12);
  crestShape.quadraticCurveTo(-0.08, 0.14, -0.14, -0.04);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelSize: 0.005,
    bevelThickness: 0.005,
  });
  crestGeo.center();
  const crest = new THREE.Mesh(crestGeo, m.steelBright);
  crest.rotation.y = -Math.PI * 0.5;
  crest.position.set(0, 0.05, 0.02);
  headFallback.add(crest);

  const slitH = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.04), m.obsidian);
  slitH.position.set(0, 0.01, 0.165);
  const slitV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.04), m.obsidian);
  slitV.position.set(0, -0.06, 0.165);
  headFallback.add(slitH, slitV);

  let halo: THREE.Object3D | undefined;
  if (ornament === 'eclipse_halo') {
    halo = new THREE.Group();
    halo.position.set(0, 0.14, -0.2);
    const eclipseRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 10, 28), m.goldGlow);
    const innerArc = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 8, 22, Math.PI * 1.35), m.bronze);
    halo.add(eclipseRing, innerArc);
    head.add(halo);
  } else if (ornament === 'reliquary_crest') {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 8, 20), m.bronze);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.set(0, 0.1, 0.01);
    head.add(crown);
    for (const side of [-1, 1]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.15, 5), m.bronze);
      spike.position.set(side * 0.135, 0.18, 0.02);
      spike.rotation.z = -side * 0.24;
      head.add(spike);
    }
  }
  torso.add(head);

  const cape = makePivot(0, 0.64, -0.14);
  const capeFallback = new THREE.Group();
  const capeMesh = makeDrapedSheet(0.58, 1.32, 1.48, 0.2, 0.055, false, m.ochreCloth);
  capeMesh.position.set(0, 0, -0.02);
  capeFallback.add(capeMesh);
  cape.add(capeFallback);
  torso.add(cape);

  const makeKnightArm = (side: -1 | 1) => {
    const arm = makePivot(side * 0.31, 0.56, 0);
    const armFallback = new THREE.Group();
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      m.steelDark
    );
    pauldron.scale.set(1.08, 0.95, 1.15);
    pauldron.position.set(side * 0.02, 0.03, 0);
    pauldron.rotation.z = -side * 0.38;
    const pauldronRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 8, 20), m.bronze);
    pauldronRim.rotation.x = Math.PI * 0.5;
    pauldronRim.position.set(side * 0.02, -0.01, 0);
    pauldronRim.rotation.y = side * 0.38;
    armFallback.add(pauldron, pauldronRim);

    const upper = lathe(
      [
        [0.068, -0.32],
        [0.088, -0.18],
        [0.108, -0.04],
      ],
      m.steelDark,
      14
    );
    const bicepLame = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.016, 8, 16), m.steelBright);
    bicepLame.rotation.x = Math.PI * 0.5;
    bicepLame.position.y = -0.11;
    armFallback.add(upper, bicepLame);
    arm.add(armFallback);

    const forearm = makePivot(0, -0.32, 0);
    const forearmFallback = new THREE.Group();
    const couter = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 1), m.steelBright);
    couter.scale.set(0.9, 1.1, 1.0);
    const vambrace = lathe(
      [
        [0.052, -0.28],
        [0.068, -0.14],
        [0.074, 0.0],
      ],
      m.steelDark,
      14
    );
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 14), m.bronze);
    cuff.rotation.x = Math.PI * 0.5;
    cuff.position.y = -0.24;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.1, 0.095), m.obsidian);
    hand.position.set(0, -0.31, 0.015);
    const knuckles = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.03, 0.065), m.steelBright);
    knuckles.position.set(0, -0.31, 0.045);
    forearmFallback.add(couter, vambrace, cuff, hand, knuckles);
    forearm.add(forearmFallback);
    arm.add(forearm);
    return { arm, forearm, armFallback, forearmFallback };
  };
  const { arm: leftArm, forearm: leftForearm, armFallback: armLFallback, forearmFallback: forearmLFallback } = makeKnightArm(-1);
  const { arm: rightArm, forearm: rightForearm, armFallback: armRFallback, forearmFallback: forearmRFallback } = makeKnightArm(1);
  torso.add(leftArm, rightArm);

  // GUADAÑA montada directo en torso en orden YXZ (Roll X acuesta la hoja, Yaw Y barre horizontal)
  const weaponPivot = makePivot(-0.04, 0.18, 0.32);
  weaponPivot.rotation.order = 'YXZ';
  const scytheFallback = new THREE.Group();

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.66, 12), m.obsidian);
  shaft.rotation.z = Math.PI * 0.5;
  shaft.position.x = -0.02;
  const pommel = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.13, 8), m.bronze);
  pommel.rotation.z = -Math.PI * 0.5;
  pommel.position.x = 0.84;
  const gripA = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.22, 10), m.leatherDark);
  gripA.rotation.z = Math.PI * 0.5;
  gripA.position.x = -0.22;
  const gripB = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.22, 10), m.leatherDark);
  gripB.rotation.z = Math.PI * 0.5;
  gripB.position.x = 0.24;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.18, 12), m.bronze);
  collar.rotation.z = Math.PI * 0.5;
  collar.position.x = -0.8;

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.04, 0.05);
  bladeShape.bezierCurveTo(-0.24, -0.18, -0.18, -0.58, 0.34, -0.78);
  bladeShape.bezierCurveTo(0.04, -0.52, -0.02, -0.24, 0.06, -0.04);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.012);
  const blade = new THREE.Mesh(bladeGeo, ornament === 'eclipse_halo' ? m.goldGlow : m.steelBright);
  blade.position.set(-0.82, 0, 0);

  const filigreeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.8, 0.03, 0),
    new THREE.Vector3(-0.98, -0.2, 0),
    new THREE.Vector3(-0.88, -0.5, 0),
    new THREE.Vector3(-0.54, -0.72, 0),
  ]);
  const filigree = new THREE.Mesh(new THREE.TubeGeometry(filigreeCurve, 18, 0.016, 8, false), m.bronze);

  const bladeFireColor =
    ornament === 'eclipse_halo' ? 0xffc45c : ornament === 'reliquary_crest' ? 0xe05a52 : 0xf6b84c;
  const bladeFireMat = createVaelenBladeFireMaterial(bladeFireColor);
  owned.push(bladeFireMat);
  const bladeFireMesh = new THREE.Mesh(createVaelenBladeFireGeometry(), bladeFireMat);
  bladeFireMesh.renderOrder = 3;

  scytheFallback.add(shaft, pommel, gripA, gripB, collar, blade, filigree);
  weaponPivot.add(scytheFallback, bladeFireMesh);
  torso.add(weaponPivot);

  const slashMat = new THREE.MeshBasicMaterial({
    color: ornament === 'eclipse_halo' ? 0xffc45c : ornament === 'reliquary_crest' ? 0xe05a52 : 0xf0c878,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  owned.push(slashMat);
  const slashTrail = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.52, 28, 1, -Math.PI * 0.45, Math.PI * 0.95),
    slashMat
  );
  slashTrail.rotation.x = -Math.PI * 0.5;
  slashTrail.position.set(0, 1.12, 0.22);
  slashTrail.visible = false;
  root.add(slashTrail);

  const vaelenRig = finalizeRig(
    root,
    body,
    {
      rollPivot,
      torso,
      head,
      leftLeg,
      rightLeg,
      leftShin,
      rightShin,
      leftArm,
      rightArm,
      leftForearm,
      rightForearm,
      weaponPivot,
      cape,
      halo,
      slashTrail,
      bladeFireMat,
    },
    owned
  );
  attachGlbWeapon('/models/vaelen_crescent_scythe.glb', weaponPivot, scytheFallback, vaelenRig);
  attachModularHeroGlb(
    '/models/vaelen_hero.glb',
    {
      Vaelen_Torso: { pivot: torso, fallback: torsoFallback },
      Vaelen_Head: { pivot: head, fallback: headFallback },
      Vaelen_Cape: { pivot: cape, fallback: capeFallback },
      Vaelen_ArmL: { pivot: leftArm, fallback: armLFallback },
      Vaelen_ForearmL: { pivot: leftForearm, fallback: forearmLFallback },
      Vaelen_ArmR: { pivot: rightArm, fallback: armRFallback },
      Vaelen_ForearmR: { pivot: rightForearm, fallback: forearmRFallback },
      Vaelen_LegL: { pivot: leftLeg, fallback: legLFallback },
      Vaelen_ShinL: { pivot: leftShin, fallback: shinLFallback },
      Vaelen_LegR: { pivot: rightLeg, fallback: legRFallback },
      Vaelen_ShinR: { pivot: rightShin, fallback: shinRFallback },
    },
    vaelenRig
  );
  return vaelenRig;
}

