import * as THREE from 'three';
import type { CharacterId, SkinDef } from '../types';
import {
  finalizeRig,
  lathe,
  makeDrapedSheet,
  makePivot,
  type Rig3D,
  type SharedMaterials,
} from './materials3d';
import {
  buildLoftedAnatomy,
  buildOrganicCapeAO,
  buildPleatedSkirt,
  buildTaperedHorn,
  buildTatteredRibbon,
  normalizePlanarUVs,
} from './sculptPrimitives3d';
import { createVaelenBladeFireGeometry, createVaelenBladeFireMaterial } from './vaelenVfx3d';
import { attachGlbWeapon, attachModularHeroGlb } from './weaponGlb3d';

function createSkinnedMaterials(
  base: SharedMaterials,
  id: CharacterId,
  skin?: SkinDef
): { mats: SharedMaterials; owned: THREE.Material[] } {
  if (!skin) return { mats: base, owned: [] };
  const owned: THREE.Material[] = [];
  const mats: SharedMaterials = { ...base };
  const s = skin.materials;

  const cloneStd = (src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
    const c = src.clone();
    owned.push(c);
    return c;
  };

  if (id === 'vaelen') {
    if (s.primaryColor !== undefined) {
      mats.steelDark = cloneStd(base.steelDark);
      mats.steelDark.color.setHex(s.primaryColor);
      if (s.roughnessShift) {
        mats.steelDark.roughness = THREE.MathUtils.clamp(
          mats.steelDark.roughness + s.roughnessShift,
          0.16,
          0.72
        );
      }
      if (s.metalnessShift) {
        mats.steelDark.metalness = THREE.MathUtils.clamp(
          mats.steelDark.metalness + s.metalnessShift,
          0.25,
          0.78
        );
      }
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
      if (s.glowEmissive !== undefined) {
        mats.steelBright.emissive.setHex(s.glowEmissive);
        mats.steelBright.emissiveIntensity = 0.22;
      }
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.clothColor !== undefined) {
      mats.ochreCloth = cloneStd(base.ochreCloth);
      mats.ochreCloth.color.setHex(s.clothColor);
    }
    if (s.glowColor !== undefined) {
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.glowColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.goldGlow.emissiveIntensity = 1.35;
    }
  } else if (id === 'lyra') {
    if (s.primaryColor !== undefined) {
      mats.obsidian = cloneStd(base.obsidian);
      mats.obsidian.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.jadeCloth = cloneStd(base.jadeCloth);
      mats.jadeCloth.color.setHex(s.clothColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.hairColor !== undefined) {
      mats.silverHair = cloneStd(base.silverHair);
      mats.silverHair.color.setHex(s.hairColor);
    }
    if (s.glowColor !== undefined) {
      mats.jadeGlow = cloneStd(base.jadeGlow);
      mats.jadeGlow.color.setHex(s.glowColor);
      mats.jadeGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.jadeGlow.emissiveIntensity = 1.45;
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.glowColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.goldGlow.emissiveIntensity = 1.15;
    }
  } else if (id === 'kael') {
    if (s.primaryColor !== undefined) {
      mats.burgundy = cloneStd(base.burgundy);
      mats.burgundy.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.crimsonCloth = cloneStd(base.crimsonCloth);
      mats.crimsonCloth.color.setHex(s.clothColor);
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.trimColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.trimColor);
      mats.goldGlow.emissiveIntensity = 0.85;
    }
    if (s.glowColor !== undefined) {
      mats.crimsonGlow = cloneStd(base.crimsonGlow);
      mats.crimsonGlow.color.setHex(s.glowColor);
      mats.crimsonGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.crimsonGlow.emissiveIntensity = 1.45;
    }
  } else if (id === 'tsuki') {
    if (s.primaryColor !== undefined) {
      mats.obsidian = cloneStd(base.obsidian);
      mats.obsidian.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.crimsonCloth = cloneStd(base.crimsonCloth);
      mats.crimsonCloth.color.setHex(s.clothColor);
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.glowColor !== undefined) {
      mats.goldGlow = cloneStd(base.goldGlow);
      mats.goldGlow.color.setHex(s.glowColor);
      mats.goldGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.goldGlow.emissiveIntensity = 1.55;
    }
  } else if (id === 'jayce') {
    if (s.primaryColor !== undefined) {
      mats.steelDark = cloneStd(base.steelDark);
      mats.steelDark.color.setHex(s.primaryColor);
    }
    if (s.clothColor !== undefined) {
      mats.obsidian = cloneStd(base.obsidian);
      mats.obsidian.color.setHex(s.clothColor);
    }
    if (s.secondaryColor !== undefined) {
      mats.steelBright = cloneStd(base.steelBright);
      mats.steelBright.color.setHex(s.secondaryColor);
    }
    if (s.trimColor !== undefined) {
      mats.bronze = cloneStd(base.bronze);
      mats.bronze.color.setHex(s.trimColor);
    }
    if (s.hairColor !== undefined) {
      mats.silverHair = cloneStd(base.silverHair);
      mats.silverHair.color.setHex(s.hairColor);
    }
    if (s.glowColor !== undefined) {
      mats.jadeGlow = cloneStd(base.jadeGlow);
      mats.jadeGlow.color.setHex(s.glowColor);
      mats.jadeGlow.emissive.setHex(s.glowEmissive ?? s.glowColor);
      mats.jadeGlow.emissiveIntensity = 1.55;
    }
  }

  return { mats, owned };
}

function createHeroRoot(comY = 0.92): { root: THREE.Group; rollPivot: THREE.Group; body: THREE.Group } {
  const root = new THREE.Group();
  const rollPivot = makePivot(0, comY, 0);
  const body = makePivot(0, -comY, 0);
  rollPivot.add(body);
  root.add(rollPivot);
  return { root, rollPivot, body };
}

export function buildHeroRig(id: CharacterId, baseMaterials: SharedMaterials, skin?: SkinDef): Rig3D {
  const { mats, owned } = createSkinnedMaterials(baseMaterials, id, skin);
  const ornament = skin?.ornament ?? 'none';
  if (id === 'lyra') return buildLyraRig(mats, owned, ornament);
  if (id === 'kael') return buildKaelRig(mats, owned, ornament);
  if (id === 'tsuki') return buildTsukiRig(mats, owned, ornament);
  if (id === 'jayce') return buildJayceRig(mats, owned, ornament);
  return buildVaelenRig(mats, owned, ornament);
}

/** VAELEN — Inquisidor de Brasa (rig articulado con guadaña montada en torso para IK de 2 manos) */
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

/** LYRA — Tejedora Rúnica */
function buildLyraRig(
  m: SharedMaterials,
  owned: THREE.Material[],
  ornament: SkinDef['ornament']
): Rig3D {
  const { root, rollPivot, body } = createHeroRoot(0.92);

  const makeWitchLeg = (x: number) => {
    const leg = makePivot(x, 0.86, 0);
    const legFallback = new THREE.Group();
    const thigh = lathe(
      [
        [0.068, -0.4],
        [0.084, -0.2],
        [0.092, 0.0],
      ],
      m.skinPale,
      16
    );
    const garter = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.012, 8, 16), m.bronze);
    garter.rotation.x = Math.PI * 0.5;
    garter.position.y = -0.34;
    legFallback.add(thigh, garter);
    leg.add(legFallback);

    const shin = makePivot(0, -0.4, 0);
    const shinFallback = new THREE.Group();
    const bootTop = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.14, 12), m.bronze);
    bootTop.position.set(0, 0.03, 0.02);
    const boot = lathe(
      [
        [0.048, -0.42],
        [0.064, -0.22],
        [0.075, 0.02],
      ],
      m.leatherDark,
      16
    );
    const foot = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.19, 8), m.leatherDark);
    foot.rotation.x = Math.PI * 0.5;
    foot.scale.set(0.95, 1.0, 0.6);
    foot.position.set(0, -0.43, 0.07);
    shinFallback.add(bootTop, boot, foot);
    shin.add(shinFallback);
    leg.add(shin);
    return { leg, shin, legFallback, shinFallback };
  };
  const { leg: leftLeg, shin: leftShin, legFallback: legLFallback, shinFallback: shinLFallback } = makeWitchLeg(-0.125);
  const { leg: rightLeg, shin: rightShin, legFallback: legRFallback, shinFallback: shinRFallback } = makeWitchLeg(0.125);
  body.add(leftLeg, rightLeg);

  const torso = makePivot(0, 0.86, 0);
  const torsoFallback = new THREE.Group();
  torso.add(torsoFallback);
  body.add(torso);

  const corset = lathe(
    [
      [0.215, -0.06],
      [0.132, 0.16],
      [0.21, 0.38],
      [0.22, 0.48],
      [0.145, 0.54],
    ],
    m.obsidian,
    24
  );
  corset.scale.set(1.04, 1, 0.82);
  torsoFallback.add(corset);

  const upperSkin = lathe(
    [
      [0.175, 0.46],
      [0.115, 0.62],
      [0.068, 0.72],
    ],
    m.skinPale,
    18
  );
  torsoFallback.add(upperSkin);

  const shoulderMantle = lathe(
    [
      [0.31, 0.46],
      [0.27, 0.58],
      [0.12, 0.68],
    ],
    m.jadeCloth,
    22
  );
  shoulderMantle.scale.set(1.12, 1, 0.78);
  const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), m.bronze);
  brooch.scale.set(0.9, 1.3, 0.45);
  brooch.position.set(0, 0.6, 0.14);
  torsoFallback.add(shoulderMantle, brooch);

  const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 10, 22), m.bronze);
  waistBelt.rotation.x = Math.PI * 0.5;
  waistBelt.position.y = 0.15;
  const hipBelt = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.018, 8, 22), m.bronze);
  hipBelt.rotation.x = Math.PI * 0.5 + 0.14;
  hipBelt.position.y = 0.01;
  torsoFallback.add(waistBelt, hipBelt);

  const cape = makePivot(0, 0.6, -0.09);
  const capeFallback = new THREE.Group();
  const cloakBack = makeDrapedSheet(0.54, 0.94, 1.42, 0.16, 0.035, false, m.jadeCloth);
  cloakBack.position.set(0, 0, -0.02);
  capeFallback.add(cloakBack);
  cape.add(capeFallback);
  torso.add(cape);

  const head = makePivot(0, 0.82, 0.01);
  const headFallback = new THREE.Group();
  head.add(headFallback);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 16), m.skinPale);
  face.scale.set(0.9, 1.06, 0.94);
  headFallback.add(face);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    m.silverHair
  );
  hairCap.position.set(0, 0.03, -0.035);
  hairCap.rotation.x = -0.34;
  headFallback.add(hairCap);

  const hair = makePivot(0, 0.04, -0.155);
  const hairFallback = new THREE.Group();
  const hairVeil = makeDrapedSheet(0.38, 0.48, 0.52, 0.1, 0.025, false, m.silverHair);
  hairVeil.position.set(0, 0, -0.025);
  hairFallback.add(hairVeil);
  hair.add(hairFallback);
  head.add(hair);

  for (const side of [-1, 1]) {
    const bang = makeDrapedSheet(0.085, 0.05, 0.36, 0.025, 0.012, true, m.silverHair);
    bang.position.set(side * 0.13, 0.04, 0.06);
    bang.rotation.y = side * 0.52;
    headFallback.add(bang);
  }

  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), m.obsidian);
    socket.scale.set(1.25, 0.72, 0.6);
    socket.position.set(side * 0.052, 0.005, 0.136);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), m.jadeGlow);
    iris.position.set(side * 0.052, 0.005, 0.146);
    headFallback.add(socket, iris);
  }

  const hat = new THREE.Group();
  hat.position.set(0, 0.12, -0.02);
  hat.rotation.set(-0.08, 0, -0.12);
  const brim = lathe(
    [
      [0.15, 0.04],
      [0.36, 0.015],
      [0.56, -0.05],
    ],
    m.obsidian,
    28
  );
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.024, 10, 22), m.bronze);
  band.rotation.x = Math.PI * 0.5;
  band.position.y = 0.055;
  const hatGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), m.bronze);
  hatGem.scale.set(1.0, 1.2, 0.45);
  hatGem.position.set(0, 0.07, 0.185);
  const hatCrown = lathe(
    [
      [0.172, 0.04],
      [0.135, 0.24],
      [0.075, 0.44],
      [0.012, 0.62],
    ],
    m.obsidian,
    20
  );
  hatCrown.rotation.z = -0.18;
  hatCrown.position.x = 0.04;
  hat.add(brim, band, hatGem, hatCrown);
  headFallback.add(hat);

  let halo: THREE.Object3D | undefined;
  if (ornament === 'astral_crescent') {
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 8, 20, Math.PI * 1.25), m.jadeGlow);
    crescent.position.set(0, 0.27, 0.16);
    crescent.rotation.z = -Math.PI * 0.15;
    head.add(crescent);
  } else if (ornament === 'blood_ring') {
    halo = new THREE.Group();
    halo.position.set(0, 0.7, -0.22);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 10, 28), m.jadeGlow);
    halo.add(ring);
    torso.add(halo);
  }
  torso.add(head);

  const makeWitchArm = (x: number) => {
    const arm = makePivot(x, 0.52, 0);
    const armFallback = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.2, 8, 12), m.skinPale);
    upper.position.y = -0.13;
    armFallback.add(upper);
    arm.add(armFallback);

    const forearm = makePivot(0, -0.27, 0);
    const forearmFallback = new THREE.Group();
    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.26, 8, 12), m.leatherDark);
    glove.position.y = -0.14;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), m.leatherDark);
    hand.scale.set(0.9, 1.15, 0.8);
    hand.position.y = -0.29;
    forearmFallback.add(glove, hand);
    forearm.add(forearmFallback);
    arm.add(forearm);
    return { arm, forearm, armFallback, forearmFallback };
  };
  const { arm: leftArm, forearm: leftForearm, armFallback: armLFallback, forearmFallback: forearmLFallback } = makeWitchArm(-0.26);
  const { arm: rightArm, forearm: rightForearm, armFallback: armRFallback, forearmFallback: forearmRFallback } = makeWitchArm(0.26);
  torso.add(leftArm, rightArm);

  const weaponPivot = makePivot(0, -0.28, 0.03);
  const staffFallback = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 1.76, 12), m.bronze);
  rod.position.y = -0.08;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 8), m.bronze);
  finial.position.y = 1.12;
  staffFallback.add(rod, finial);

  const spinner = new THREE.Group();
  spinner.position.y = 0.85;
  const spinnerFallback = new THREE.Group();
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 10, 24), m.bronze);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.015, 10, 20), m.goldGlow);
  r2.rotation.y = Math.PI * 0.5;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 14), m.jadeGlow);
  spinnerFallback.add(r1, r2, orb);
  spinner.add(spinnerFallback);

  weaponPivot.add(staffFallback, spinner);
  rightForearm.add(weaponPivot);

  const pulseMat = new THREE.MeshBasicMaterial({
    color: m.jadeGlow.color.getHex(),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  owned.push(pulseMat);
  const castPulse = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.32, 24), pulseMat);
  castPulse.position.set(0.2, 1.25, 0.8);
  castPulse.visible = false;
  root.add(castPulse);

  const lyraRig = finalizeRig(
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
      hair,
      spinner,
      halo,
      castPulse,
    },
    owned
  );
  attachModularHeroGlb(
    '/models/lyra_hero.glb',
    {
      Lyra_Torso: { pivot: torso, fallback: torsoFallback },
      Lyra_Head: { pivot: head, fallback: headFallback },
      Lyra_Hair: { pivot: hair, fallback: hairFallback },
      Lyra_Cape: { pivot: cape, fallback: capeFallback },
      Lyra_ArmL: { pivot: leftArm, fallback: armLFallback },
      Lyra_ForearmL: { pivot: leftForearm, fallback: forearmLFallback },
      Lyra_ArmR: { pivot: rightArm, fallback: armRFallback },
      Lyra_ForearmR: { pivot: rightForearm, fallback: forearmRFallback },
      Lyra_LegL: { pivot: leftLeg, fallback: legLFallback },
      Lyra_ShinL: { pivot: leftShin, fallback: shinLFallback },
      Lyra_LegR: { pivot: rightLeg, fallback: legRFallback },
      Lyra_ShinR: { pivot: rightShin, fallback: shinRFallback },
    },
    lyraRig
  );
  attachModularHeroGlb(
    '/models/lyra_astrolabe_staff.glb',
    {
      Staff_Body: { pivot: weaponPivot, fallback: staffFallback },
      Staff_Spinner: { pivot: spinner, fallback: spinnerFallback },
    },
    lyraRig
  );
  return lyraRig;
}

/** KAEL — Alquimista Carmesí / Médico de la Peste */
function buildKaelRig(
  m: SharedMaterials,
  owned: THREE.Material[],
  ornament: SkinDef['ornament']
): Rig3D {
  const { root, rollPivot, body } = createHeroRoot(0.9);

  const makeHunterLeg = (x: number) => {
    const leg = makePivot(x, 0.84, 0);
    const legFallback = new THREE.Group();
    const thigh = lathe(
      [
        [0.072, -0.4],
        [0.088, -0.2],
        [0.096, 0.0],
      ],
      m.leatherDark,
      14
    );
    legFallback.add(thigh);
    leg.add(legFallback);

    const shin = makePivot(0, -0.4, 0);
    const shinFallback = new THREE.Group();
    const calf = lathe(
      [
        [0.056, -0.4],
        [0.072, -0.2],
        [0.078, 0.0],
      ],
      m.leatherDark,
      14
    );
    const boot = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.21, 8), m.obsidian);
    boot.rotation.x = Math.PI * 0.5;
    boot.scale.set(1.0, 1.0, 0.65);
    boot.position.set(0, -0.41, 0.08);
    shinFallback.add(calf, boot);
    shin.add(shinFallback);
    leg.add(shin);
    return { leg, shin, legFallback, shinFallback };
  };
  const { leg: leftLeg, shin: leftShin, legFallback: legLFallback, shinFallback: shinLFallback } = makeHunterLeg(-0.14);
  const { leg: rightLeg, shin: rightShin, legFallback: legRFallback, shinFallback: shinRFallback } = makeHunterLeg(0.14);
  body.add(leftLeg, rightLeg);

  const torso = makePivot(0, 0.86, 0);
  const torsoFallback = new THREE.Group();
  torso.add(torsoFallback);
  body.add(torso);

  const coat = lathe(
    [
      [0.34, -0.34],
      [0.195, 0.06],
      [0.255, 0.42],
      [0.225, 0.6],
      [0.155, 0.72],
    ],
    m.burgundy,
    22
  );
  coat.scale.set(1.06, 1, 0.82);
  torsoFallback.add(coat);

  const hunterMantle = lathe(
    [
      [0.37, 0.42],
      [0.31, 0.58],
      [0.16, 0.7],
    ],
    m.burgundy,
    22
  );
  hunterMantle.scale.set(1.12, 1, 0.84);
  torsoFallback.add(hunterMantle);

  const cape = makePivot(0, 0.54, -0.14);
  const capeFallback = new THREE.Group();
  const coatTail = makeDrapedSheet(0.46, 0.92, 1.24, 0.18, 0.048, false, m.burgundy);
  coatTail.position.set(0, 0, -0.03);
  capeFallback.add(coatTail);
  cape.add(capeFallback);
  torso.add(cape);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.03, 8, 22), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.scale.set(1.06, 0.86, 1);
  belt.position.y = 0.08;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), m.bronze);
  buckle.position.set(0, 0.08, 0.19);
  torsoFallback.add(belt, buckle);

  for (const x of [-0.18, 0.0, 0.18]) {
    const vial = new THREE.Group();
    const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.075, 6, 10), m.crimsonGlow);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.035, 8), m.bronze);
    cap.position.y = 0.065;
    vial.add(bulb, cap);
    vial.position.set(x, 0.03, 0.21 - Math.abs(x) * 0.2);
    vial.rotation.z = -x * 0.7;
    torsoFallback.add(vial);
  }

  if (ornament === 'plague_censer') {
    const censer = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), m.bronze);
    censer.position.set(-0.24, -0.02, 0.08);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), m.crimsonGlow);
    core.position.set(-0.24, -0.02, 0.08);
    torso.add(censer, core);
  }

  const head = makePivot(0, 0.84, 0.01);
  const headFallback = new THREE.Group();
  head.add(headFallback);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.182, 18, 16), m.crimsonCloth);
  hood.scale.set(0.95, 1.05, 1.05);
  const maskInner = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), m.obsidian);
  maskInner.position.set(0, -0.01, 0.05);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.36, 10), m.steelBright);
  beak.rotation.x = Math.PI * 0.5 + 0.26;
  beak.position.set(0, -0.04, 0.27);

  const goggleRingMat = m.bronze;
  const goggleGlassMat = ornament === 'plague_censer' || ornament === 'gilded_band' ? m.crimsonGlow : m.obsidian;
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 8, 16), goggleRingMat);
    rim.position.set(side * 0.068, 0.035, 0.165);
    rim.rotation.y = side * 0.28;
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), goggleGlassMat);
    lens.position.set(side * 0.068, 0.035, 0.158);
    headFallback.add(rim, lens);
  }

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.47, 0.028, 24), m.leatherDark);
  brim.position.y = 0.145;
  brim.rotation.x = 0.06;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.215, 0.21, 18), m.burgundy);
  crown.position.y = 0.255;
  crown.rotation.x = 0.06;
  const hatBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.018, 8, 22),
    ornament === 'gilded_band' ? m.goldGlow : m.bronze
  );
  hatBand.rotation.x = Math.PI * 0.5 + 0.06;
  hatBand.position.y = 0.175;
  headFallback.add(hood, maskInner, beak, brim, crown, hatBand);
  torso.add(head);

  const makeHunterArm = (x: number) => {
    const arm = makePivot(x, 0.54, 0);
    const armFallback = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.21, 6, 12), m.burgundy);
    upper.position.y = -0.14;
    armFallback.add(upper);
    arm.add(armFallback);

    const forearm = makePivot(0, -0.29, 0);
    const forearmFallback = new THREE.Group();
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.08, 12), m.leatherDark);
    cuff.position.y = -0.04;
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.22, 6, 12), m.leatherDark);
    lower.position.y = -0.16;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.08, 0.075), m.obsidian);
    hand.position.set(0, -0.28, 0.01);
    forearmFallback.add(cuff, lower, hand);
    forearm.add(forearmFallback);
    arm.add(forearm);
    return { arm, forearm, armFallback, forearmFallback };
  };
  const { arm: leftArm, forearm: leftForearm, armFallback: armLFallback, forearmFallback: forearmLFallback } = makeHunterArm(-0.31);
  const { arm: rightArm, forearm: rightForearm, armFallback: armRFallback, forearmFallback: forearmRFallback } = makeHunterArm(0.31);
  torso.add(leftArm, rightArm);

  const offhandPivot = makePivot(0, -0.28, 0.05);
  const flaskBulb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), m.crimsonGlow);
  flaskBulb.scale.set(0.95, 1.15, 0.95);
  const flaskNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.08, 8), m.bronze);
  flaskNeck.position.y = 0.085;
  const flaskCork = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.03, 8), m.bone);
  flaskCork.position.y = 0.135;
  offhandPivot.add(flaskBulb, flaskNeck, flaskCork);
  leftForearm.add(offhandPivot);

  const weaponPivot = makePivot(0, -0.28, 0.04);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.14, 8), m.leatherDark);
  hilt.rotation.x = Math.PI * 0.5;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.035), m.bronze);
  guard.position.z = 0.07;
  const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.56, 6), m.goldGlow);
  dagger.rotation.x = Math.PI * 0.5;
  dagger.scale.set(0.65, 1.0, 1.1);
  dagger.position.set(0, 0, 0.35);
  weaponPivot.add(hilt, guard, dagger);
  rightForearm.add(weaponPivot);

  const thrownBottle = new THREE.Group();
  const tbBulb = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), m.crimsonGlow);
  tbBulb.scale.set(0.95, 1.18, 0.95);
  const tbNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, 0.09, 8), m.bronze);
  tbNeck.position.y = 0.095;
  const tbCork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.035, 8), m.bone);
  tbCork.position.y = 0.15;
  thrownBottle.add(tbBulb, tbNeck, tbCork);
  thrownBottle.visible = false;
  root.add(thrownBottle);

  const splashMat = new THREE.MeshBasicMaterial({
    color: m.crimsonGlow.color.getHex(),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  owned.push(splashMat);
  const thrownSplash = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.42, 20), splashMat);
  thrownSplash.rotation.x = -Math.PI * 0.5;
  thrownSplash.visible = false;
  root.add(thrownSplash);

  const kaelRig = finalizeRig(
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
      offhandPivot,
      cape,
      thrownBottle,
      thrownSplash,
    },
    owned
  );
  attachModularHeroGlb(
    '/models/kael_hero.glb',
    {
      Kael_Torso: { pivot: torso, fallback: torsoFallback },
      Kael_Head: { pivot: head, fallback: headFallback },
      Kael_Cape: { pivot: cape, fallback: capeFallback },
      Kael_ArmL: { pivot: leftArm, fallback: armLFallback },
      Kael_ForearmL: { pivot: leftForearm, fallback: forearmLFallback },
      Kael_ArmR: { pivot: rightArm, fallback: armRFallback },
      Kael_ForearmR: { pivot: rightForearm, fallback: forearmRFallback },
      Kael_LegL: { pivot: leftLeg, fallback: legLFallback },
      Kael_ShinL: { pivot: leftShin, fallback: shinLFallback },
      Kael_LegR: { pivot: rightLeg, fallback: legRFallback },
      Kael_ShinR: { pivot: rightShin, fallback: shinRFallback },
    },
    kaelRig
  );
  return kaelRig;
}

/** TSUKI — Ronin de Ceniza (kasa de bambú con máscara oni, manto de plumas de cuervo, farol ámbar y katana curva) */
function buildTsukiRig(
  m: SharedMaterials,
  owned: THREE.Material[],
  ornament: SkinDef['ornament']
): Rig3D {
  const { root, rollPivot, body } = createHeroRoot(0.9);

  // Materiales propios PBR calibrados para leerse con nitidez sobre el suelo oscuro de la catedral
  const kimonoMat = new THREE.MeshStandardMaterial({
    color: m.obsidian.color.clone().lerp(new THREE.Color(0x303342), 0.42),
    normalMap: m.crimsonCloth.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.72,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const featherMat = new THREE.MeshStandardMaterial({
    color: m.obsidian.color.clone().lerp(new THREE.Color(0x282d3d), 0.38),
    roughness: 0.38,
    metalness: 0.36,
    emissive: 0x0c0f18,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const kasaMat = new THREE.MeshStandardMaterial({
    color: m.obsidian.color.clone().lerp(new THREE.Color(0x3b3532), 0.52),
    normalMap: m.crimsonCloth.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.58,
    metalness: 0.24,
    side: THREE.DoubleSide,
  });
  const hairDarkMat = new THREE.MeshStandardMaterial({
    color: 0x161720,
    roughness: 0.4,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: ornament === 'frost_bell' ? 0x9ed8ff : 0xffb84d,
    emissive: ornament === 'frost_bell' ? 0x4ca6e8 : 0xff8018,
    emissiveIntensity: 1.65,
    roughness: 0.18,
    metalness: 0.1,
  });
  const oniMaskMat = new THREE.MeshStandardMaterial({
    color: 0x261d22,
    roughness: 0.34,
    metalness: 0.35,
    emissive: 0x3b0c12,
    emissiveIntensity: 0.35,
  });
  const inkWispMat = new THREE.MeshBasicMaterial({
    color: 0x1a1e2e,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Material dinámico para los ojos bajo el kasa y la máscara oni (brillan rojo carmesí al cargar 100% Perihelio o Filo del Vacío)
  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xdce4f2,
    emissive: 0x6b7c9e,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.2,
  });
  // Copia propia del acero de la katana para el resplandor índigo de "Filo del Vacío" sin afectar otros héroes
  const bladeAuraMat = m.steelBright.clone();
  owned.push(kimonoMat, featherMat, kasaMat, hairDarkMat, lanternGlowMat, oniMaskMat, inkWispMat, eyeGlowMat, bladeAuraMat);

  // Piernas ágiles de shinobi-ronin (muslo descubierto asimétrico + vendas negras + tabi)
  const makeRoninLeg = (x: number, bareThigh: boolean) => {
    const leg = makePivot(x, 0.86, 0);
    const thigh = lathe(
      [
        [0.064, -0.4],
        [0.082, -0.2],
        [0.09, 0.0],
      ],
      bareThigh ? m.skinPale : kimonoMat,
      16
    );
    leg.add(thigh);

    if (bareThigh) {
      // Venda cruzada en el muslo (fiel al retrato)
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.011, 6, 14), m.leatherDark);
      strap.rotation.x = Math.PI * 0.5 + 0.22;
      strap.position.y = -0.26;
      leg.add(strap);
    }

    const shin = makePivot(0, -0.4, 0);
    const wrapShin = lathe(
      [
        [0.048, -0.41],
        [0.064, -0.22],
        [0.072, 0.02],
      ],
      m.leatherDark,
      16
    );
    // Anillos de vendaje shinobi en la espinilla
    for (const wy of [-0.08, -0.18, -0.28]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.066 + wy * 0.04, 0.009, 6, 14), kimonoMat);
      band.rotation.x = Math.PI * 0.5 + 0.14;
      band.position.y = wy;
      shin.add(band);
    }
    const tabiFoot = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.2, 8), m.obsidian);
    tabiFoot.rotation.x = Math.PI * 0.5;
    tabiFoot.scale.set(0.95, 1.0, 0.58);
    tabiFoot.position.set(0, -0.42, 0.075);
    shin.add(wrapShin, tabiFoot);
    leg.add(shin);
    return { leg, shin };
  };
  const { leg: leftLeg, shin: leftShin } = makeRoninLeg(-0.125, true);
  const { leg: rightLeg, shin: rightShin } = makeRoninLeg(0.125, false);
  body.add(leftLeg, rightLeg);

  // Torso grácil envuelto en kimono cruzado asimétrico
  const torso = makePivot(0, 0.86, 0);
  body.add(torso);

  const kimonoCore = lathe(
    [
      [0.205, -0.05],
      [0.138, 0.16],
      [0.195, 0.38],
      [0.205, 0.48],
      [0.125, 0.57],
    ],
    kimonoMat,
    22
  );
  kimonoCore.scale.set(1.02, 1, 0.8);
  torso.add(kimonoCore);

  // Hombro derecho y clavícula pálidos expuestos (rasgo clave del retrato)
  const upperSkin = lathe(
    [
      [0.168, 0.47],
      [0.118, 0.62],
      [0.064, 0.72],
    ],
    m.skinPale,
    18
  );
  torso.add(upperSkin);

  // Solapa diagonal del kimono cruzando el pecho + ribete carmesí interior
  const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.19), kimonoMat);
  lapel.position.set(-0.02, 0.48, 0.04);
  lapel.rotation.z = 0.52;
  const crimsonCollar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 8, 16), m.crimsonCloth);
  crimsonCollar.rotation.x = Math.PI * 0.5 + 0.12;
  crimsonCollar.position.set(0, 0.61, 0.015);
  torso.add(lapel, crimsonCollar);

  // Hombro izquierdo cubierto por caída rasgada de haori con forro carmesí
  const leftHaoriDrop = makeDrapedSheet(0.24, 0.34, 0.44, 0.09, 0.022, true, kimonoMat);
  leftHaoriDrop.position.set(-0.22, 0.52, -0.02);
  leftHaoriDrop.rotation.y = -1.15;
  leftHaoriDrop.rotation.z = 0.18;
  const leftHaoriLining = makeDrapedSheet(0.2, 0.3, 0.4, 0.07, 0.018, true, m.crimsonCloth);
  leftHaoriLining.position.set(-0.2, 0.51, -0.01);
  leftHaoriLining.rotation.y = -1.15;
  leftHaoriLining.rotation.z = 0.18;
  torso.add(leftHaoriDrop, leftHaoriLining);

  // Obi trenzado carmesí en la cintura + nudo central + borlas colgantes
  for (const [ry, tilt] of [
    [0.16, 0.06],
    [0.11, -0.08],
    [0.06, 0.05],
  ] as Array<[number, number]>) {
    const obiRope = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.02, 8, 22), m.crimsonCloth);
    obiRope.rotation.x = Math.PI * 0.5 + tilt;
    obiRope.scale.set(1.06, 0.84, 1);
    obiRope.position.y = ry;
    torso.add(obiRope);
  }
  const obiKnot = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), m.crimsonCloth);
  obiKnot.scale.set(1.35, 0.85, 0.8);
  obiKnot.position.set(-0.04, 0.12, 0.145);
  torso.add(obiKnot);

  for (const tx of [-0.075, -0.015]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.32, 6), m.crimsonCloth);
    cord.position.set(tx, -0.04, 0.155);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.085, 8), m.crimsonCloth);
    tassel.position.set(tx, -0.22, 0.155);
    torso.add(cord, tassel);
  }

  // FAROL DE ÁNIMAS (colgante ámbar brillante en la cadera derecha — punto focal cálido del retrato)
  const lanternPivot = makePivot(0.145, 0.05, 0.155);
  const lanternChain = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), m.bronze);
  lanternChain.position.y = -0.05;
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.04, 6), m.bronze);
  lanternCap.position.y = -0.115;
  const lanternCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 1), lanternGlowMat);
  lanternCore.scale.set(0.88, 1.32, 0.88);
  lanternCore.position.y = -0.175;
  // 4 barritas de jaula de bronce alrededor del núcleo brillante
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 4), m.bronze);
    bar.position.set(Math.cos(a) * 0.045, -0.175, Math.sin(a) * 0.045);
    lanternPivot.add(bar);
  }
  const lanternBase = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.035, 6), m.bronze);
  lanternBase.rotation.x = Math.PI;
  lanternBase.position.y = -0.24;
  lanternPivot.add(lanternChain, lanternCap, lanternCore, lanternBase);
  torso.add(lanternPivot);

  // Falda de kimono rasgada articulada (izquierda y derecha reaccionan dinámicamente a cada paso)
  const skirtLeft = makePivot(-0.145, 0.04, 0.02);
  const skirtLeftMesh = makeDrapedSheet(0.24, 0.42, 0.88, 0.1, 0.032, true, kimonoMat);
  skirtLeftMesh.rotation.y = -0.65;
  const liningLeft = makeDrapedSheet(0.18, 0.34, 0.82, 0.08, 0.024, true, m.crimsonCloth);
  liningLeft.position.set(0.01, -0.01, -0.01);
  liningLeft.rotation.y = -0.65;
  skirtLeft.add(skirtLeftMesh, liningLeft);

  const skirtRight = makePivot(0.145, 0.04, 0.02);
  const skirtRightMesh = makeDrapedSheet(0.24, 0.42, 0.88, 0.1, 0.032, true, kimonoMat);
  skirtRightMesh.rotation.y = 0.65;
  const liningRight = makeDrapedSheet(0.18, 0.34, 0.82, 0.08, 0.024, true, m.crimsonCloth);
  liningRight.position.set(-0.01, -0.01, -0.01);
  liningRight.rotation.y = 0.65;
  skirtRight.add(skirtRightMesh, liningRight);
  torso.add(skirtLeft, skirtRight);

  // Vaina (Saya) articulada en la cadera izquierda (oscila al correr y se alinea al envainar!)
  const sayaPivot = makePivot(-0.22, 0.02, -0.04);
  sayaPivot.rotation.set(-0.56, 0.14, -0.24);
  const sayaBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 1.08, 8), m.obsidian);
  sayaBody.scale.set(0.75, 1.0, 1.25);
  sayaBody.position.y = -0.26;
  const sayaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.09, 8), m.bronze);
  sayaCap.position.y = 0.25;
  const sayaTip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.08, 8), m.bronze);
  sayaTip.position.y = -0.8;
  const sageo = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 12), m.crimsonCloth);
  sageo.rotation.x = Math.PI * 0.5;
  sageo.position.y = 0.08;
  sayaPivot.add(sayaBody, sayaCap, sayaTip, sageo);
  torso.add(sayaPivot);

  // MANTO DE PLUMAS DE CUERVO (capa central + 2 abanicos articulados de plumas que se abren al cortar y esquivar!)
  const cape = makePivot(0, 0.58, -0.12);
  const cloakCore = makeDrapedSheet(0.56, 1.18, 1.46, 0.18, 0.052, false, kimonoMat);
  cloakCore.position.set(0.04, 0, -0.02);
  const cloakInner = makeDrapedSheet(0.46, 0.96, 1.32, 0.15, 0.04, false, m.crimsonCloth);
  cloakInner.position.set(0.04, -0.02, 0.01);
  cape.add(cloakCore, cloakInner);

  // Abanico esculpido de plumas largas dividido en 2 alas articuladas (izquierda y derecha)
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, 0);
  featherShape.quadraticCurveTo(0.065, -0.22, 0.032, -0.62);
  featherShape.lineTo(0, -0.86);
  featherShape.lineTo(-0.036, -0.58);
  featherShape.quadraticCurveTo(-0.058, -0.2, 0, 0);
  const featherGeo = new THREE.ExtrudeGeometry(featherShape, {
    depth: 0.01,
    bevelEnabled: false,
  });

  const leftWing = makePivot(-0.1, 0.58, -0.14);
  const rightWing = makePivot(0.14, 0.58, -0.14);

  const rightFeatherSpecs: Array<[number, number, number, number, number, number]> = [
    [0.1, 0.04, -0.02, 0.22, -0.42, 1.2],
    [0.2, -0.02, -0.05, 0.34, -0.72, 1.36],
    [0.14, -0.14, -0.08, 0.26, -0.56, 1.44],
    [0.02, 0.02, -0.06, 0.18, -0.18, 1.24],
    [0.24, -0.22, -0.06, 0.38, -0.92, 1.16],
    [0.06, -0.26, -0.1, 0.28, -0.34, 1.35],
  ];
  for (const [fx, fy, fz, rx, rz, sc] of rightFeatherSpecs) {
    const f = new THREE.Mesh(featherGeo, featherMat);
    f.position.set(fx, fy, fz);
    f.rotation.set(rx, 0, rz);
    f.scale.set(sc * 0.9, sc, 1);
    rightWing.add(f);
  }

  const leftFeatherSpecs: Array<[number, number, number, number, number, number]> = [
    [-0.04, 0.0, -0.06, 0.16, 0.12, 1.26],
    [-0.14, 0.02, -0.05, 0.22, 0.38, 1.18],
    [-0.22, -0.06, -0.04, 0.28, 0.64, 1.12],
    [-0.16, -0.18, -0.08, 0.24, 0.48, 1.24],
  ];
  for (const [fx, fy, fz, rx, rz, sc] of leftFeatherSpecs) {
    const f = new THREE.Mesh(featherGeo, featherMat);
    f.position.set(fx, fy, fz);
    f.rotation.set(rx, 0, rz);
    f.scale.set(sc * 0.9, sc, 1);
    leftWing.add(f);
  }
  torso.add(cape, leftWing, rightWing);

  // CABEZA: rostro sombreado bajo el kasa + media melena negra despeinada + SOMBRERO KASA + MÁSCARA ONI
  const head = makePivot(0, 0.82, 0.01);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.146, 18, 16), m.skinPale);
  face.scale.set(0.88, 1.04, 0.92);
  head.add(face);

  // Ojos sombreados con destello reactivo (plata lunar -> rojo carmesí al 100% de Ultimate / Filo del Vacío)
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), m.obsidian);
    socket.scale.set(1.25, 0.62, 0.55);
    socket.position.set(side * 0.048, 0.008, 0.13);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeGlowMat);
    glint.position.set(side * 0.048, 0.008, 0.141);
    head.add(socket, glint);
  }

  // Cabello bob corto oscuro despeinado
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairDarkMat
  );
  hairCap.position.set(0, 0.02, -0.025);
  head.add(hairCap);

  const hair = makePivot(0, 0.04, -0.14);
  const bobBack = makeDrapedSheet(0.32, 0.38, 0.28, 0.08, 0.024, false, hairDarkMat);
  hair.add(bobBack);
  head.add(hair);

  for (const side of [-1, 1]) {
    const strand = makeDrapedSheet(0.085, 0.045, 0.28, 0.025, 0.016, true, hairDarkMat);
    strand.position.set(side * 0.125, 0.03, 0.055);
    strand.rotation.y = side * 0.55;
    head.add(strand);
  }

  // SOMBRERO KASA CÓNICO ANCHO (silueta inviolable de Ronin desde vista isométrica!)
  const kasa = new THREE.Group();
  kasa.position.set(0, 0.105, -0.01);
  kasa.rotation.set(0.08, 0, -0.04);

  const kasaCone = lathe(
    [
      [0.015, 0.34],
      [0.18, 0.24],
      [0.42, 0.12],
      [0.64, 0.0],
      [0.68, -0.035],
    ],
    kasaMat,
    28
  );
  const kasaRim = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.016, 8, 28), m.obsidian);
  kasaRim.rotation.x = Math.PI * 0.5;
  kasaRim.position.y = -0.022;
  const kasaCrownRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 6, 20), m.bronze);
  kasaCrownRing.rotation.x = Math.PI * 0.5;
  kasaCrownRing.position.y = 0.24;
  kasa.add(kasaCone, kasaRim, kasaCrownRing);

  // Nervaduras radiales de bambú oscuro sobre el kasa (para máxima lectura 3D)
  for (let r = 0; r < 12; r++) {
    const a = (r / 12) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.66), m.obsidian);
    rib.position.set(Math.sin(a) * 0.33, 0.155, Math.cos(a) * 0.33);
    rib.rotation.y = a;
    rib.rotation.x = 0.48;
    kasa.add(rib);
  }

  // MÁSCARA ONI / TENGU en el flanco superior del sombrero + borlas carmesí articuladas con péndulo físico!
  let kasaTassels: THREE.Object3D | undefined;
  if (ornament === 'frost_bell') {
    kasaTassels = makePivot(-0.24, 0.2, 0.22);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), m.steelBright);
    const bellCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.26, 6), m.steelBright);
    bellCord.position.set(-0.02, -0.15, 0.04);
    kasaTassels.add(bell, bellCord);
    kasa.add(kasaTassels);
  } else {
    const maskGroup = new THREE.Group();
    maskGroup.position.set(-0.18, 0.23, 0.2);
    maskGroup.rotation.set(-0.46, -0.58, 0.12);

    const maskFace = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), oniMaskMat);
    maskFace.scale.set(0.86, 1.15, 0.52);
    const maskBridge = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 6), m.crimsonCloth);
    maskBridge.rotation.x = Math.PI * 0.5;
    maskBridge.position.set(0, -0.005, 0.068);
    maskGroup.add(maskFace, maskBridge);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.095, 6), m.crimsonCloth);
      horn.position.set(side * 0.055, 0.115, 0.018);
      horn.rotation.z = -side * 0.34;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.02), eyeGlowMat);
      eye.position.set(side * 0.036, 0.024, 0.056);
      eye.rotation.z = -side * 0.22;
      maskGroup.add(horn, eye);
    }

    // Borlas carmesí articuladas colgando desde la máscara por el borde del kasa
    kasaTassels = makePivot(0, -0.08, 0.03);
    for (const [bx, len] of [
      [-0.035, 0.34],
      [0.035, 0.28],
    ] as Array<[number, number]>) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, len, 6), m.crimsonCloth);
      cord.position.set(bx, -len * 0.5, 0);
      cord.rotation.x = 0.42;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.065, 6), m.crimsonCloth);
      tip.position.set(bx, -len, len * 0.4);
      kasaTassels.add(cord, tip);
    }
    maskGroup.add(kasaTassels);
    kasa.add(maskGroup);
  }

  head.add(kasa);
  torso.add(head);

  // BRAZOS: derecho desnudo en hombro con antebrazo vendado (empuña katana); izquierdo con manga rasgada
  const makeRoninArm = (side: -1 | 1) => {
    const arm = makePivot(side * 0.255, 0.52, 0);
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.046, 0.2, 8, 12),
      side === 1 ? m.skinPale : kimonoMat
    );
    upper.position.y = -0.13;
    arm.add(upper);

    if (side === -1) {
      // Manga corta rasgada en el brazo izquierdo
      const sleeveFlare = lathe(
        [
          [0.085, -0.24],
          [0.072, -0.12],
          [0.058, 0.0],
        ],
        kimonoMat,
        12
      );
      arm.add(sleeveFlare);
    }

    const forearm = makePivot(0, -0.27, 0);
    const wrapFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.24, 8, 12), m.leatherDark);
    wrapFore.position.y = -0.14;
    for (const wy of [-0.06, -0.14, -0.22]) {
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.007, 6, 12), kimonoMat);
      b.rotation.x = Math.PI * 0.5 + 0.16;
      b.position.y = wy;
      forearm.add(b);
    }
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), m.skinPale);
    hand.scale.set(0.9, 1.1, 0.85);
    hand.position.y = -0.28;
    forearm.add(wrapFore, hand);
    arm.add(forearm);
    return { arm, forearm };
  };
  const { arm: leftArm, forearm: leftForearm } = makeRoninArm(-1);
  const { arm: rightArm, forearm: rightForearm } = makeRoninArm(1);
  torso.add(leftArm, rightArm);

  // KATANA CURVA DE ACERO FORJADO EN LA MANO DERECHA (con pivote YXZ limpio + humo de tinta)
  const weaponPivot = makePivot(0, -0.28, 0.03);
  weaponPivot.rotation.order = 'YXZ';
  const katana = new THREE.Group();

  // Tsuka (empuñadura vendada con rombos carmesí y kashira de bronce)
  const tsuka = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.34, 8), m.leatherDark);
  tsuka.rotation.x = Math.PI * 0.5;
  tsuka.position.z = -0.12;
  const kashira = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.035, 8), m.bronze);
  kashira.rotation.x = Math.PI * 0.5;
  kashira.position.z = -0.295;
  const tsukaWrap = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), m.crimsonCloth);
  tsukaWrap.position.z = -0.06;
  const tsukaWrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), m.crimsonCloth);
  tsukaWrap2.position.z = -0.18;

  // Tsuba (guarda circular de bronce) + Habaki
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.016, 16), m.bronze);
  tsuba.rotation.x = Math.PI * 0.5;
  tsuba.position.z = 0.05;
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.038, 0.05), m.bronze);
  habaki.position.z = 0.08;

  // Hoja curva (sori) esculpida en acero forjado brillante
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.06, -0.016);
  bladeShape.quadraticCurveTo(0.66, -0.006, 1.24, 0.095);
  bladeShape.lineTo(1.34, 0.132);
  bladeShape.quadraticCurveTo(0.68, 0.026, 0.06, 0.02);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.005);
  const katanaBlade = new THREE.Mesh(bladeGeo, bladeAuraMat);
  katanaBlade.rotation.y = -Math.PI * 0.5; // +X de la curva -> +Z (hacia adelante)

  // Sutil estela de tinta sumi-e adherida al filo de la katana
  const inkRibbon = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.14), inkWispMat);
  inkRibbon.rotation.y = Math.PI * 0.5;
  inkRibbon.position.set(0.012, 0.055, 0.72);

  katana.add(tsuka, kashira, tsukaWrap, tsukaWrap2, tsuba, habaki, katanaBlade, inkRibbon);
  weaponPivot.add(katana);
  rightForearm.add(weaponPivot);

  // Estela de corte prealocada para vista previa (0 GC)
  const slashMat = new THREE.MeshBasicMaterial({
    color: ornament === 'frost_bell' ? 0xb8e4ff : 0xe8f0ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  owned.push(slashMat);
  const slashTrail = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.38, 24, 1, -Math.PI * 0.45, Math.PI * 0.9),
    slashMat
  );
  slashTrail.rotation.x = -Math.PI * 0.5;
  slashTrail.position.set(0, 1.05, 0.25);
  slashTrail.visible = false;
  root.add(slashTrail);

  return finalizeRig(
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
      offhandPivot: lanternPivot,
      cape,
      hair,
      leftWing,
      rightWing,
      sayaPivot,
      kasaTassels,
      skirtLeft,
      skirtRight,
      slashTrail,
      eyeGlowMat,
      bladeAuraMat,
      animState: {
        moveBlend: 0,
        prevYaw: 0,
        turnVel: 0,
        prevVoidActive: false,
        sheatheTimer: 0,
        backBlend: 0,
        strafeBlend: 0,
        lanternSway: 0,
        tasselSway: 0,
      },
    },
    owned
  );
}

/**
 * JAYCE — Soberano del Relámpago (Rework AAA — Estándar Solsticio 3D Character Craft).
 * - Cero z-fighting en pecho (túnica interior + banda diagonal drapeada con holgura explícita + cuello).
 * - Cabeza esculpida con mandíbula, ceño, puente nasal, cuencas oscuras, ojos eléctricos y melena ceniza anti-bloom.
 * - Anatomía lofted en torso, bíceps, antebrazos, muslos y pantorrillas (cero cilindros rígidos ni botas caja).
 * - Tela con weave normalMap/roughnessMap + AO horneado + cintas rasgadas al viento.
 * - Arcos eléctricos prealocados envolviendo brazos, piernas, torso y lanza para Ascensión Voltaica / Dash / Excelsior.
 */
function buildJayceRig(
  m: SharedMaterials,
  owned: THREE.Material[],
  ornament: SkinDef['ornament']
): Rig3D {
  const { root, rollPivot, body } = createHeroRoot(0.96);

  // Helper para crear un micro-rayo quebrado e irregular (NO espirales!) entre dos puntos 3D
  const createJaggedArc = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    segs: number,
    jitter: number,
    tubeR: number,
    mat: THREE.Material,
    seed: number
  ): THREE.Mesh => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = THREE.MathUtils.lerp(p0.x, p1.x, t);
      const y = THREE.MathUtils.lerp(p0.y, p1.y, t);
      const z = THREE.MathUtils.lerp(p0.z, p1.z, t);
      const env = i === 0 || i === segs ? 0 : 1;
      const jx = Math.sin(i * 5.7 + seed * 3.1) * jitter * env;
      const jy = Math.cos(i * 4.3 + seed * 2.7) * jitter * 0.65 * env;
      const jz = Math.sin(i * 7.1 + seed * 5.3) * jitter * env;
      pts.push(new THREE.Vector3(x + jx, y + jy, z + jz));
    }
    return new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs * 2, tubeR, 4, false),
      mat
    );
  };

  // Materiales PBR nuevos exclusivos de Jayce (tela ateniense con greca de bronce + lino desgastado + acero cepillado)
  const chlamysMat = m.athenianCloth.clone();
  chlamysMat.color.setHex(0xe8ecf4); // Respeta el mapa PBR azul-obsidiana + meandro de bronce
  chlamysMat.roughness = 0.94;
  chlamysMat.metalness = 0.05;
  chlamysMat.side = THREE.DoubleSide;
  chlamysMat.vertexColors = true;

  const chlamysSolidMat = m.ashCloth.clone();
  chlamysSolidMat.color.setHex(0x1f2638);
  chlamysSolidMat.roughness = 0.92;
  chlamysSolidMat.metalness = 0.04;
  chlamysSolidMat.side = THREE.DoubleSide;

  const linenMat = m.weatheredLinen.clone();
  linenMat.color.setHex(0xe4ddd2); // Lino ceniza con trama PBR y anti-blowout
  linenMat.roughness = 0.95;
  linenMat.metalness = 0.02;
  linenMat.side = THREE.DoubleSide;
  linenMat.vertexColors = true;

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xb8937c,
    roughness: 0.72,
    metalness: 0.03,
    vertexColors: true,
  });

  const skinSmoothMat = new THREE.MeshStandardMaterial({
    color: 0xb8937c,
    roughness: 0.72,
    metalness: 0.03,
  });

  const hairMainMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3b2, // Plata ceniza con volumen (anti-bloom)
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const hairShadowMat = new THREE.MeshStandardMaterial({
    color: 0x697283,
    roughness: 0.76,
    metalness: 0.06,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const hairSolidMat = new THREE.MeshStandardMaterial({
    color: 0x7c8596,
    roughness: 0.68,
    metalness: 0.07,
  });

  const darkArmorMat = m.steelDark.clone();
  darkArmorMat.color.setHex(0x4b5163); // Acero pavonado legible en catedral oscura
  darkArmorMat.roughness = 0.34;
  darkArmorMat.metalness = 0.68;

  const bronzeMat = m.bronze.clone();
  bronzeMat.color.setHex(0xc4984e);
  bronzeMat.roughness = 0.32;
  bronzeMat.metalness = 0.7;

  const eyeSocketMat = new THREE.MeshStandardMaterial({
    color: 0x1a1922,
    roughness: 0.9,
    metalness: 0.02,
  });

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x8cd2ff,
    emissive: 0x3b95e8,
    emissiveIntensity: 1.35,
    roughness: 0.14,
    metalness: 0.1,
  });

  const voltCoreMat = new THREE.MeshStandardMaterial({
    color: 0xbfe8ff,
    emissive: 0x4ca4f0,
    emissiveIntensity: 1.35,
    roughness: 0.16,
    metalness: 0.12,
  });

  const bladeAuraMat = new THREE.MeshStandardMaterial({
    color: 0xa8e0ff,
    emissive: 0x4ea8ff,
    emissiveIntensity: 1.65,
    roughness: 0.1,
    metalness: 0.08,
    transparent: true,
    opacity: 0.85,
  });

  owned.push(
    chlamysMat,
    chlamysSolidMat,
    linenMat,
    skinMat,
    skinSmoothMat,
    hairMainMat,
    hairShadowMat,
    hairSolidMat,
    darkArmorMat,
    bronzeMat,
    eyeSocketMat,
    eyeGlowMat,
    voltCoreMat,
    bladeAuraMat
  );

  const voltAuraNodes: THREE.Object3D[] = [];

  // ==========================================================================
  // 1. TORSO ATLÉTICO SÓLIDO (HOMBRO A HOMBRO SIN HUECOS) + CLÁMIDE ESCULPIDA
  // ==========================================================================
  const torso = makePivot(0, 0.94, 0);
  body.add(torso);

  // Túnica interior de lino ceniza con volumen atlético ancho (conecta directo con los hombros en ±0.34)
  const tunicTorso = buildLoftedAnatomy(
    [
      { y: -0.02, rx: 0.23, rz: 0.16, ao: 0.65 },
      { y: 0.12, rx: 0.235, rz: 0.165, ao: 0.8 },
      { y: 0.28, rx: 0.3, rz: 0.195, chestPinch: 0.08, ao: 0.96 },
      { y: 0.44, rx: 0.35, rz: 0.21, chestPinch: 0.09, ao: 1.04 },
      { y: 0.54, rx: 0.24, rz: 0.16, ao: 0.88 },
    ],
    24,
    linenMat
  );
  torso.add(tunicTorso);

  // Hombros/deltoides esculpidos que cierran por completo la unión torso-brazo (0 huecos)
  const rightDeltoid = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skinSmoothMat);
  rightDeltoid.scale.set(1.05, 0.92, 0.95);
  rightDeltoid.position.set(0.32, 0.44, 0.0);
  torso.add(rightDeltoid);

  // Clámide ateniense sobre el hombro izquierdo y espalda (sin intersecar la túnica frontal -> 0 z-fighting)
  const chlamysHalf = buildPleatedSkirt({
    rTop: 0.255,
    rBot: 0.275,
    length: 0.5,
    radialSegs: 20,
    heightSegs: 8,
    pleats: 6,
    pleatDepth: 0.014,
    thetaStart: Math.PI * 0.68,
    thetaLength: Math.PI * 1.18,
    tatterAmp: 0.0,
    mat: chlamysMat,
  });
  chlamysHalf.scale.set(1.36, 1.0, 0.88);
  chlamysHalf.position.set(0, 0.51, 0);
  torso.add(chlamysHalf);

  // Pliegue diagonal esculpido en relieve cruzando desde el broche solar hasta la cintura derecha
  const diagonalFold = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, 0.48, 0.205),
        new THREE.Vector3(-0.04, 0.34, 0.235),
        new THREE.Vector3(0.14, 0.18, 0.215),
        new THREE.Vector3(0.24, 0.05, 0.14),
      ]),
      14,
      0.048,
      10,
      false
    ),
    chlamysSolidMat
  );
  torso.add(diagonalFold);

  // Broche solar ateniense de bronce sobre el hombro izquierdo
  const broochGroup = new THREE.Group();
  broochGroup.position.set(-0.22, 0.47, 0.215);
  broochGroup.rotation.set(Math.PI * 0.42, 0.22, -0.18);
  torso.add(broochGroup);
  const broochRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 8, 16), bronzeMat);
  const broochDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.016, 12), darkArmorMat);
  broochDisc.rotation.x = Math.PI * 0.5;
  const broochGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), voltCoreMat);
  broochGem.position.z = 0.014;
  broochGroup.add(broochRing, broochDisc, broochGem);

  // Cinturón ateniense multicapa con hebilla solar octogonal y cadena lateral
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.11, 22), m.leatherDark);
  belt.scale.set(1.06, 1, 0.78);
  belt.position.y = 0.02;
  torso.add(belt);
  for (const by of [-0.035, 0.075]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.248, 0.011, 8, 24), bronzeMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.scale.set(1.06, 0.78, 1);
    rim.position.y = by;
    torso.add(rim);
  }
  const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.028, 8), bronzeMat);
  buckle.rotation.x = Math.PI * 0.5;
  buckle.position.set(0, 0.02, 0.2);
  torso.add(buckle);
  const buckleStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), bronzeMat);
  buckleStar.scale.set(1.2, 1.2, 0.4);
  buckleStar.position.set(0, 0.02, 0.215);
  torso.add(buckleStar);

  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.01, 0.2),
    new THREE.Vector3(-0.15, -0.095, 0.195),
    new THREE.Vector3(-0.24, -0.01, 0.13),
  ]);
  torso.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 12, 0.01, 6, false), bronzeMat));
  const beltRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 12), bronzeMat);
  beltRing.position.set(-0.16, -0.11, 0.195);
  torso.add(beltRing);

  // ==========================================================================
  // 2. HOMBRERA ATENIENSE ESCALONADA ASIMÉTRICA (Hombro Izquierdo)
  // ==========================================================================
  const pauldronGroup = new THREE.Group();
  pauldronGroup.position.set(-0.33, 0.46, 0.0);
  pauldronGroup.rotation.z = 0.28;
  torso.add(pauldronGroup);

  for (let tier = 0; tier < 3; tier++) {
    const r = 0.155 - tier * 0.012;
    const plate = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      darkArmorMat
    );
    plate.position.set(-tier * 0.02, -tier * 0.052, 0);
    plate.scale.set(1.14, 0.72, 1.06);
    pauldronGroup.add(plate);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.011, 8, 22), bronzeMat);
    trim.rotation.x = Math.PI * 0.5;
    trim.position.set(-tier * 0.02, -tier * 0.052 - 0.008, 0);
    trim.scale.set(1.14, 1.06, 1);
    pauldronGroup.add(trim);
  }

  // ==========================================================================
  // 3. QUITÓN PLISADO + CINTAS RASGADAS + CLÁMIDE TRASERA
  // ==========================================================================
  const chitonOuter = buildPleatedSkirt({
    rTop: 0.225,
    rBot: 0.48,
    length: 0.68,
    radialSegs: 32,
    heightSegs: 14,
    pleats: 12,
    pleatDepth: 0.044,
    thetaStart: 0.28,
    thetaLength: Math.PI * 2 - 0.56,
    tatterAmp: 0.068,
    mat: chlamysMat,
  });
  chitonOuter.position.y = -0.02;
  torso.add(chitonOuter);

  const chitonInner = buildPleatedSkirt({
    rTop: 0.2,
    rBot: 0.36,
    length: 0.54,
    radialSegs: 22,
    heightSegs: 10,
    pleats: 8,
    pleatDepth: 0.028,
    tatterAmp: 0.04,
    mat: linenMat,
  });
  chitonInner.position.y = -0.03;
  chitonInner.rotation.y = 0.18;
  torso.add(chitonInner);

  // 2 cintas rasgadas cayendo desde el cinturón para romper la silueta frontal/lateral
  const hipRibbonL = buildTatteredRibbon(
    [
      new THREE.Vector3(-0.18, -0.02, 0.16),
      new THREE.Vector3(-0.24, -0.26, 0.2),
      new THREE.Vector3(-0.3, -0.56, 0.16),
    ],
    0.1,
    0.045,
    chlamysMat,
    12
  );
  const hipRibbonR = buildTatteredRibbon(
    [
      new THREE.Vector3(0.17, -0.02, 0.15),
      new THREE.Vector3(0.24, -0.28, 0.18),
      new THREE.Vector3(0.32, -0.62, 0.12),
    ],
    0.09,
    0.035,
    linenMat,
    12
  );
  torso.add(hipRibbonL, hipRibbonR);

  // Capa / Clámide larga rasgada con ondulación dinámica de tela por vértice (0 GC)
  const cape = makePivot(0, 0.51, -0.15);
  torso.add(cape);
  const capeMesh = buildOrganicCapeAO({
    widthTop: 0.44,
    widthBot: 0.96,
    length: 1.32,
    segX: 16,
    segY: 16,
    mat: chlamysMat,
  });
  cape.add(capeMesh);
  const capeGeo = capeMesh.geometry;
  const capeBasePos = new Float32Array((capeGeo.getAttribute('position') as THREE.BufferAttribute).array);

  // Micro-rayos irregulares saltando por hombros/pecho (NO espirales)
  const torsoArc1 = createJaggedArc(
    new THREE.Vector3(-0.34, 0.46, 0.08),
    new THREE.Vector3(0.06, 0.24, 0.24),
    6,
    0.055,
    0.011,
    bladeAuraMat,
    0.7
  );
  const torsoArc2 = createJaggedArc(
    new THREE.Vector3(0.32, 0.42, 0.05),
    new THREE.Vector3(-0.12, 0.12, -0.22),
    6,
    0.055,
    0.01,
    bladeAuraMat,
    2.4
  );
  torsoArc1.visible = false;
  torsoArc2.visible = false;
  torso.add(torsoArc1, torsoArc2);
  voltAuraNodes.push(torsoArc1, torsoArc2);

  // ==========================================================================
  // 4. CABEZA ESCULPIDA Y PEINADO COMPLETO DE ALTA CALIDAD (CERO CALVA CIRCULAR)
  // ==========================================================================
  const head = makePivot(0, 0.58, 0.01);
  torso.add(head);

  const neck = buildLoftedAnatomy(
    [
      { y: -0.02, rx: 0.084, rz: 0.086, ao: 0.72 },
      { y: 0.06, rx: 0.07, rz: 0.074, ao: 0.88 },
      { y: 0.12, rx: 0.076, rz: 0.078, ao: 0.8 },
    ],
    14,
    skinMat
  );
  head.add(neck);

  // Cabeza anatómica lofted con mandíbula definida
  const faceHead = buildLoftedAnatomy(
    [
      { y: 0.072, rx: 0.044, rz: 0.062, zOffset: 0.024, ao: 0.72 },
      { y: 0.112, rx: 0.088, rz: 0.104, zOffset: 0.018, ao: 0.88 },
      { y: 0.172, rx: 0.114, rz: 0.124, zOffset: 0.008, ao: 0.98 },
      { y: 0.224, rx: 0.12, rz: 0.13, zOffset: 0.002, ao: 1.0 },
      { y: 0.282, rx: 0.11, rz: 0.122, zOffset: -0.008, ao: 0.92 },
      { y: 0.315, rx: 0.05, rz: 0.06, zOffset: -0.012, ao: 0.85 },
    ],
    18,
    skinMat
  );
  head.add(faceHead);

  // Puente nasal esculpido, labios sutiles, cejas arqueadas con determinación y ojos azul zafiro
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.054, 5), skinSmoothMat);
  nose.scale.set(0.85, 1.0, 0.95);
  nose.rotation.x = 0.22;
  nose.position.set(0, 0.172, 0.128);
  head.add(nose);

  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x8f665a,
    roughness: 0.65,
    metalness: 0.02,
  });
  owned.push(lipMat);
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.024, 4, 8), lipMat);
  mouth.rotation.z = Math.PI * 0.5;
  mouth.scale.set(1, 1, 0.65);
  mouth.position.set(0, 0.126, 0.114);
  head.add(mouth);

  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.036, 4, 8), hairSolidMat);
    brow.rotation.z = Math.PI * 0.5 + sx * -0.16; // Ceño determinado y altivo
    brow.position.set(sx * 0.041, 0.214, 0.12);
    head.add(brow);

    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), eyeSocketMat);
    socket.scale.set(1.22, 0.54, 0.52);
    socket.position.set(sx * 0.041, 0.193, 0.115);
    head.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), eyeGlowMat);
    eye.scale.set(1.36, 0.44, 0.58);
    eye.position.set(sx * 0.041, 0.193, 0.124);
    head.add(eye);
  }

  // PEINADO VOLUMÉTRICO EN 3 CAPAS (26 mechones planos superpuestos cubriendo 100% coronilla, frente, sienes y nuca)
  const hair = makePivot(0, 0.225, -0.008);
  head.add(hair);

  // Volumen interior esculpido en plata ceniza uniforme (sin manchas oscuras sobresaliendo arriba)
  const hairVolume = buildLoftedAnatomy(
    [
      { y: -0.11, rx: 0.124, rz: 0.112, zOffset: -0.055, ao: 0.62 },
      { y: -0.03, rx: 0.146, rz: 0.138, zOffset: -0.022, ao: 0.82 },
      { y: 0.045, rx: 0.154, rz: 0.152, zOffset: -0.012, ao: 0.96 },
      { y: 0.105, rx: 0.132, rz: 0.136, zOffset: -0.006, ao: 1.02 },
      { y: 0.142, rx: 0.068, rz: 0.078, zOffset: -0.004, ao: 0.96 },
    ],
    20,
    hairMainMat
  );
  hair.add(hairVolume);

  // Helper de mechón plano esculpido con caída natural desde la raya/coronilla
  const addHairStrand = (
    pts: [number, number, number][],
    wStart: number,
    wEnd: number,
    light: boolean
  ) => {
    const strand = buildTatteredRibbon(
      pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      wStart,
      wEnd,
      light ? hairMainMat : hairShadowMat,
      8
    );
    hair.add(strand);
  };

  // CAPA 1 — Flequillo partido en cortina sobre la frente y pómulos (como en jayce.webp)
  addHairStrand([[-0.03, 0.135, 0.04], [-0.07, 0.09, 0.135], [-0.11, -0.01, 0.155]], 0.072, 0.012, true);
  addHairStrand([[-0.02, 0.14, 0.05], [-0.035, 0.095, 0.15], [-0.045, 0.005, 0.162]], 0.062, 0.01, true);
  addHairStrand([[0.015, 0.14, 0.05], [0.05, 0.095, 0.148], [0.075, -0.005, 0.158]], 0.068, 0.012, true);
  addHairStrand([[0.03, 0.132, 0.03], [0.1, 0.075, 0.132], [0.135, -0.035, 0.138]], 0.074, 0.012, true);
  addHairStrand([[-0.05, 0.125, 0.02], [-0.125, 0.055, 0.105], [-0.15, -0.065, 0.11]], 0.078, 0.014, false);
  addHairStrand([[0.05, 0.125, 0.02], [0.13, 0.055, 0.105], [0.152, -0.065, 0.105]], 0.078, 0.014, false);

  // CAPA 2 — Coronilla y parte superior (cohesiva en plata ceniza, sin picos oscuros)
  const crownAngles = [-2.6, -2.1, -1.55, -1.0, -0.45, 0.15, 0.75, 1.35, 1.95, 2.55];
  for (let i = 0; i < crownAngles.length; i++) {
    const a = crownAngles[i];
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lift = i % 2 === 0 ? 0.018 : 0.008;
    addHairStrand(
      [
        [-0.015 + sa * 0.015, 0.146 + lift, -0.01 + ca * 0.015],
        [sa * 0.128, 0.122 + lift, ca * 0.13],
        [sa * 0.175, 0.01 - (i % 3) * 0.022, ca * 0.175],
      ],
      0.09,
      0.018,
      true
    );
  }

  // CAPA 3 — Laterales y nuca escalonada en cascada hacia atrás
  const backAngles = [-2.85, -2.4, -1.9, -1.35, 1.35, 1.9, 2.4, 2.85, Math.PI];
  for (let i = 0; i < backAngles.length; i++) {
    const a = backAngles[i];
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    addHairStrand(
      [
        [sa * 0.09, 0.075, ca * 0.095],
        [sa * 0.152, -0.02, ca * 0.155],
        [sa * 0.178, -0.145 - (i % 2) * 0.025, ca * 0.182],
      ],
      0.082,
      0.018,
      i % 2 === 1
    );
  }

  // 4 mechones despeinados suaves (sin puntas negras)
  for (const [sx, sz, tx, ty, tz] of [
    [-0.05, 0.02, -0.15, 0.14, -0.08],
    [0.05, 0.01, 0.15, 0.135, -0.09],
    [0.0, -0.02, 0.02, 0.15, -0.16],
    [-0.02, 0.04, -0.08, 0.145, 0.1],
  ]) {
    const tuft = buildTaperedHorn(
      [
        new THREE.Vector3(sx, 0.125, sz),
        new THREE.Vector3((sx + tx) * 0.5, 0.15, (sz + tz) * 0.5),
        new THREE.Vector3(tx, ty, tz),
      ],
      0.032,
      hairSolidMat,
      8,
      6
    );
    hair.add(tuft);
  }

  // Ornamentos por skin
  if (ornament === 'laurel_crown') {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.013, 8, 24, Math.PI * 1.65), bronzeMat);
    crown.rotation.x = Math.PI * 0.48;
    crown.rotation.z = -Math.PI * 0.32;
    crown.position.set(0, 0.015, 0.01);
    hair.add(crown);
  } else if (ornament === 'storm_halo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.013, 8, 32), voltCoreMat);
    halo.position.set(0, 0.48, -0.22);
    torso.add(halo);
  }

  // ==========================================================================
  // 5. PIERNAS ESCULPIDAS, GREBAS ATENIENSES Y SABATONES CURVOS
  // ==========================================================================
  const buildLeg = (side: -1 | 1, seed: number) => {
    const leg = makePivot(side * 0.14, 0.9, 0);
    body.add(leg);

    const thigh = buildLoftedAnatomy(
      [
        { y: -0.44, rx: 0.082, rz: 0.088, ao: 0.78 },
        { y: -0.22, rx: 0.104, rz: 0.11, ao: 0.94 },
        { y: 0.0, rx: 0.112, rz: 0.114, ao: 0.7 },
      ],
      16,
      darkArmorMat
    );
    leg.add(thigh);

    const shin = makePivot(0, -0.44, 0);
    leg.add(shin);

    // Rodillera biselada en punta ateniense
    const kneeShape = new THREE.Shape();
    kneeShape.moveTo(0, 0.1);
    kneeShape.lineTo(0.068, 0.02);
    kneeShape.lineTo(0.045, -0.08);
    kneeShape.lineTo(0, -0.11);
    kneeShape.lineTo(-0.045, -0.08);
    kneeShape.lineTo(-0.068, 0.02);
    kneeShape.closePath();
    const kneeGeo = new THREE.ExtrudeGeometry(kneeShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    normalizePlanarUVs(kneeGeo);
    const kneeCop = new THREE.Mesh(kneeGeo, bronzeMat);
    kneeCop.position.set(0, 0.01, 0.072);
    shin.add(kneeCop);

    const greave = buildLoftedAnatomy(
      [
        { y: -0.42, rx: 0.064, rz: 0.072, ao: 0.8 },
        { y: -0.2, rx: 0.088, rz: 0.096, zOffset: -0.008, ao: 1.0 },
        { y: 0.0, rx: 0.084, rz: 0.088, ao: 0.9 },
      ],
      16,
      darkArmorMat
    );
    shin.add(greave);

    // Cresta frontal y ribete de bronce en la greba
    const shinRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.34, 6), bronzeMat);
    shinRidge.position.set(0, -0.21, 0.086);
    shin.add(shinRidge);

    // Sabatón / sandalia acorazada curva (reemplaza la caja plana)
    const footArch = buildLoftedAnatomy(
      [
        { y: -0.45, rx: 0.056, rz: 0.105, zOffset: 0.052, ao: 0.72 },
        { y: -0.41, rx: 0.062, rz: 0.115, zOffset: 0.045, ao: 0.92 },
        { y: -0.37, rx: 0.054, rz: 0.078, zOffset: 0.015, ao: 0.85 },
      ],
      14,
      darkArmorMat
    );
    shin.add(footArch);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), bronzeMat);
    toeCap.scale.set(1.05, 0.75, 1.35);
    toeCap.position.set(0, -0.445, 0.135);
    shin.add(toeCap);

    // Micro-rayos irregulares quebrados saltando en la greba (NO espirales)
    const shinArc = createJaggedArc(
      new THREE.Vector3(side * 0.09, -0.02, 0.07),
      new THREE.Vector3(-side * 0.08, -0.38, -0.06),
      5,
      0.045,
      0.0085,
      bladeAuraMat,
      seed
    );
    shinArc.visible = false;
    shin.add(shinArc);
    voltAuraNodes.push(shinArc);

    return { leg, shin };
  };

  const { leg: leftLeg, shin: leftShin } = buildLeg(-1, 1.2);
  const { leg: rightLeg, shin: rightShin } = buildLeg(1, 3.7);

  // ==========================================================================
  // 6. BRAZOS MUSCULOSOS LOFTED, BRAZALES CON FILIGRANA Y LANZA DEL RELÁMPAGO
  // ==========================================================================
  const buildArm = (side: -1 | 1, seed: number) => {
    const arm = makePivot(side * 0.325, 0.45, 0);
    torso.add(arm);

    const upperArm = buildLoftedAnatomy(
      [
        { y: -0.28, rx: 0.054, rz: 0.056, ao: 0.84 },
        { y: -0.14, rx: 0.072, rz: 0.076, ao: 1.0 },
        { y: 0.0, rx: 0.076, rz: 0.078, ao: 0.88 },
      ],
      14,
      skinMat
    );
    arm.add(upperArm);

    const armlet = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.011, 8, 16), bronzeMat);
    armlet.rotation.x = Math.PI * 0.5;
    armlet.position.y = -0.13;
    arm.add(armlet);

    const forearm = makePivot(0, -0.28, 0);
    arm.add(forearm);

    const bracer = buildLoftedAnatomy(
      [
        { y: -0.25, rx: 0.044, rz: 0.048, ao: 0.85 },
        { y: -0.12, rx: 0.062, rz: 0.066, ao: 1.0 },
        { y: 0.0, rx: 0.058, rz: 0.062, ao: 0.9 },
      ],
      14,
      darkArmorMat
    );
    forearm.add(bracer);

    const cuffTop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.01, 6, 16), bronzeMat);
    cuffTop.rotation.x = Math.PI * 0.5;
    cuffTop.position.y = -0.02;
    forearm.add(cuffTop);

    const cuffBot = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.009, 6, 16), bronzeMat);
    cuffBot.rotation.x = Math.PI * 0.5;
    cuffBot.position.y = -0.23;
    forearm.add(cuffBot);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), m.leatherDark);
    hand.scale.set(0.95, 1.15, 0.85);
    hand.position.y = -0.27;
    forearm.add(hand);

    // 2 micro-rayos irregulares crepitando en el antebrazo y hombro (NO espirales)
    const armArc1 = createJaggedArc(
      new THREE.Vector3(0.07, 0.0, 0.04),
      new THREE.Vector3(-0.07, -0.25, -0.05),
      5,
      0.042,
      0.0085,
      bladeAuraMat,
      seed
    );
    const armArc2 = createJaggedArc(
      new THREE.Vector3(-0.06, -0.04, 0.06),
      new THREE.Vector3(0.08, -0.24, 0.03),
      5,
      0.042,
      0.008,
      bladeAuraMat,
      seed + 3.1
    );
    armArc1.visible = false;
    armArc2.visible = false;
    forearm.add(armArc1, armArc2);
    voltAuraNodes.push(armArc1, armArc2);

    return { arm, forearm };
  };

  const { arm: leftArm, forearm: leftForearm } = buildArm(-1, 2.1);
  const { arm: rightArm, forearm: rightForearm } = buildArm(1, 4.9);

  // LANZA MONUMENTAL ATENIENSE DEL RELÁMPAGO (bloqueada al centro de la mano con eje deslizante `spearSlide`)
  const weaponPivot = makePivot(0, -0.27, 0.012);
  rightForearm.add(weaponPivot);

  const spearSlide = new THREE.Group();
  spearSlide.name = 'jayce_spear_slide';
  weaponPivot.add(spearSlide);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.018, 2.18, 12), darkArmorMat);
  shaft.position.y = 0.06;
  spearSlide.add(shaft);

  const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.027, 0.42, 12), m.leatherDark);
  gripWrap.position.y = 0.0;
  spearSlide.add(gripWrap);

  const buttCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.021, 0.12, 8), bronzeMat);
  buttCollar.position.y = -0.94;
  spearSlide.add(buttCollar);

  const buttSpike = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.26, 6), darkArmorMat);
  buttSpike.rotation.x = Math.PI;
  buttSpike.position.y = -1.1;
  spearSlide.add(buttSpike);

  for (const ry of [-0.88, -0.22, 0.22, 0.9, 1.0, 1.09]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 14), bronzeMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = ry;
    spearSlide.add(ring);
  }

  // Cuello ornamentado y doble guarda alada creciente de bronce (fiel a jayce.webp)
  const socketNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.022, 0.22, 8), bronzeMat);
  socketNeck.position.y = 1.06;
  spearSlide.add(socketNeck);

  for (const side of [-1, 1] as const) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.03, 1.18, 0),
      new THREE.Vector3(side * 0.108, 1.26, 0),
      new THREE.Vector3(side * 0.148, 1.16, 0),
      new THREE.Vector3(side * 0.118, 1.04, 0),
      new THREE.Vector3(side * 0.082, 0.99, 0),
    ]);
    spearSlide.add(new THREE.Mesh(new THREE.TubeGeometry(wingCurve, 16, 0.012, 7, false), bronzeMat));

    const innerProng = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.026, 1.22, 0),
      new THREE.Vector3(side * 0.072, 1.32, 0),
      new THREE.Vector3(side * 0.052, 1.4, 0),
    ]);
    spearSlide.add(new THREE.Mesh(new THREE.TubeGeometry(innerProng, 8, 0.0085, 6, false), bronzeMat));
  }

  // Punta de lanza gótica biselada con aletas laterales y cresta forjada
  const tipShape = new THREE.Shape();
  tipShape.moveTo(0, 0);
  tipShape.lineTo(0.072, 0.11);
  tipShape.lineTo(0.05, 0.19);
  tipShape.lineTo(0.085, 0.3);
  tipShape.lineTo(0.05, 0.48);
  tipShape.lineTo(0, 0.76);
  tipShape.lineTo(-0.05, 0.48);
  tipShape.lineTo(-0.085, 0.3);
  tipShape.lineTo(-0.05, 0.19);
  tipShape.lineTo(-0.072, 0.11);
  tipShape.closePath();

  const tipGeo = new THREE.ExtrudeGeometry(tipShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  tipGeo.translate(0, 0, -0.009);
  normalizePlanarUVs(tipGeo);
  const spearHead = new THREE.Mesh(tipGeo, m.steelBright);
  spearHead.position.y = 1.14;
  spearSlide.add(spearHead);

  // Doble núcleo cristalino zafiro eléctrico
  const spearCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), voltCoreMat);
  spearCrystal.scale.set(0.65, 1.85, 0.65);
  spearCrystal.position.y = 1.24;
  spearSlide.add(spearCrystal);

  const lowerCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), voltCoreMat);
  lowerCrystal.scale.set(0.6, 1.7, 0.6);
  lowerCrystal.position.y = 1.03;
  spearSlide.add(lowerCrystal);

  // Micro-rayos irregulares crepitando en la punta de la lanza
  const spearArc1 = createJaggedArc(
    new THREE.Vector3(-0.09, 1.12, 0.04),
    new THREE.Vector3(0.04, 1.84, -0.03),
    6,
    0.048,
    0.0095,
    bladeAuraMat,
    6.2
  );
  const spearArc2 = createJaggedArc(
    new THREE.Vector3(0.09, 1.14, -0.04),
    new THREE.Vector3(-0.05, 1.78, 0.05),
    6,
    0.048,
    0.009,
    bladeAuraMat,
    1.8
  );
  spearArc1.visible = false;
  spearArc2.visible = false;
  spearSlide.add(spearArc1, spearArc2);
  voltAuraNodes.push(spearArc1, spearArc2);

  return finalizeRig(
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
      spearSlide,
      cape,
      hair,
      eyeGlowMat,
      bladeAuraMat,
      voltAuraNodes,
      capeGeo,
      capeBasePos,
    },
    owned
  );
}
