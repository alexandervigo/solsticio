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
    leg.add(thigh, cuisseTrim);

    const shin = makePivot(0, -0.43, 0);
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
    shin.add(poleyn, greave, sabaton);
    leg.add(shin);
    return { leg, shin };
  };
  const { leg: leftLeg, shin: leftShin } = makeKnightLeg(-0.145);
  const { leg: rightLeg, shin: rightShin } = makeKnightLeg(0.145);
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
  torso.add(cuirass);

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
  torso.add(chestTrim, chestPlate);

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
  torso.add(gorget);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 10, 22), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.scale.set(1.08, 0.84, 1);
  belt.position.y = 0.04;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), m.bronze);
  buckle.scale.set(1.15, 0.95, 0.4);
  buckle.position.set(0, 0.04, 0.175);
  torso.add(belt, buckle);

  for (const side of [-1, 1]) {
    const tasset = makeDrapedSheet(0.2, 0.26, 0.42, 0.075, 0.008, true, m.steelDark);
    tasset.position.set(side * 0.18, 0.03, 0.04);
    tasset.rotation.y = side * 0.92;
    torso.add(tasset);
  }
  const frontTabard = makeDrapedSheet(0.22, 0.26, 0.58, 0.04, 0.016, true, m.obsidian);
  frontTabard.position.set(0, 0.02, 0.14);
  torso.add(frontTabard);

  const head = makePivot(0, 0.86, 0.02);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.14, 12), m.obsidian);
  neck.position.y = -0.11;
  head.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), m.steelDark);
  cranium.scale.set(0.88, 1.12, 1.08);
  head.add(cranium);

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
  head.add(visorCone);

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
  head.add(crest);

  const slitH = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.04), m.obsidian);
  slitH.position.set(0, 0.01, 0.165);
  const slitV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.04), m.obsidian);
  slitV.position.set(0, -0.06, 0.165);
  head.add(slitH, slitV);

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
  const capeMesh = makeDrapedSheet(0.58, 1.32, 1.48, 0.2, 0.055, false, m.ochreCloth);
  capeMesh.position.set(0, 0, -0.02);
  cape.add(capeMesh);
  torso.add(cape);

  const makeKnightArm = (side: -1 | 1) => {
    const arm = makePivot(side * 0.31, 0.56, 0);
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
    arm.add(pauldron, pauldronRim);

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
    arm.add(upper, bicepLame);

    const forearm = makePivot(0, -0.32, 0);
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
    forearm.add(couter, vambrace, cuff, hand, knuckles);
    arm.add(forearm);
    return { arm, forearm };
  };
  const { arm: leftArm, forearm: leftForearm } = makeKnightArm(-1);
  const { arm: rightArm, forearm: rightForearm } = makeKnightArm(1);
  torso.add(leftArm, rightArm);

  // GUADAÑA montada directo en torso en orden YXZ (Roll X acuesta la hoja, Yaw Y barre horizontal)
  const weaponPivot = makePivot(-0.04, 0.18, 0.32);
  weaponPivot.rotation.order = 'YXZ';
  const scythe = new THREE.Group();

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

  scythe.add(shaft, pommel, gripA, gripB, collar, blade, filigree);
  weaponPivot.add(scythe);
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
      cape,
      halo,
      slashTrail,
    },
    owned
  );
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
    leg.add(thigh, garter);

    const shin = makePivot(0, -0.4, 0);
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
    shin.add(bootTop, boot, foot);
    leg.add(shin);
    return { leg, shin };
  };
  const { leg: leftLeg, shin: leftShin } = makeWitchLeg(-0.125);
  const { leg: rightLeg, shin: rightShin } = makeWitchLeg(0.125);
  body.add(leftLeg, rightLeg);

  const torso = makePivot(0, 0.86, 0);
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
  torso.add(corset);

  const upperSkin = lathe(
    [
      [0.175, 0.46],
      [0.115, 0.62],
      [0.068, 0.72],
    ],
    m.skinPale,
    18
  );
  torso.add(upperSkin);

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
  torso.add(shoulderMantle, brooch);

  const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 10, 22), m.bronze);
  waistBelt.rotation.x = Math.PI * 0.5;
  waistBelt.position.y = 0.15;
  const hipBelt = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.018, 8, 22), m.bronze);
  hipBelt.rotation.x = Math.PI * 0.5 + 0.14;
  hipBelt.position.y = 0.01;
  torso.add(waistBelt, hipBelt);

  const cape = makePivot(0, 0.6, -0.09);
  const cloakBack = makeDrapedSheet(0.54, 0.94, 1.42, 0.16, 0.035, false, m.jadeCloth);
  cloakBack.position.set(0, 0, -0.02);
  cape.add(cloakBack);
  torso.add(cape);

  const head = makePivot(0, 0.82, 0.01);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 16), m.skinPale);
  face.scale.set(0.9, 1.06, 0.94);
  head.add(face);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    m.silverHair
  );
  hairCap.position.set(0, 0.03, -0.035);
  hairCap.rotation.x = -0.34;
  head.add(hairCap);

  const hair = makePivot(0, 0.04, -0.155);
  const hairVeil = makeDrapedSheet(0.38, 0.48, 0.52, 0.1, 0.025, false, m.silverHair);
  hairVeil.position.set(0, 0, -0.025);
  hair.add(hairVeil);
  head.add(hair);

  for (const side of [-1, 1]) {
    const bang = makeDrapedSheet(0.085, 0.05, 0.36, 0.025, 0.012, true, m.silverHair);
    bang.position.set(side * 0.13, 0.04, 0.06);
    bang.rotation.y = side * 0.52;
    head.add(bang);
  }

  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), m.obsidian);
    socket.scale.set(1.25, 0.72, 0.6);
    socket.position.set(side * 0.052, 0.005, 0.136);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), m.jadeGlow);
    iris.position.set(side * 0.052, 0.005, 0.146);
    head.add(socket, iris);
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

  let halo: THREE.Object3D | undefined;
  if (ornament === 'astral_crescent') {
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 8, 20, Math.PI * 1.25), m.jadeGlow);
    crescent.position.set(0, 0.15, 0.18);
    crescent.rotation.z = -Math.PI * 0.15;
    hat.add(crescent);
  } else if (ornament === 'blood_ring') {
    halo = new THREE.Group();
    halo.position.set(0, 0.7, -0.22);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 10, 28), m.jadeGlow);
    halo.add(ring);
    torso.add(halo);
  }
  head.add(hat);
  torso.add(head);

  const makeWitchArm = (x: number) => {
    const arm = makePivot(x, 0.52, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.2, 8, 12), m.skinPale);
    upper.position.y = -0.13;
    arm.add(upper);

    const forearm = makePivot(0, -0.27, 0);
    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.26, 8, 12), m.leatherDark);
    glove.position.y = -0.14;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), m.leatherDark);
    hand.scale.set(0.9, 1.15, 0.8);
    hand.position.y = -0.29;
    forearm.add(glove, hand);
    arm.add(forearm);
    return { arm, forearm };
  };
  const { arm: leftArm, forearm: leftForearm } = makeWitchArm(-0.26);
  const { arm: rightArm, forearm: rightForearm } = makeWitchArm(0.26);
  torso.add(leftArm, rightArm);

  const weaponPivot = makePivot(0, -0.28, 0.03);
  const staff = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 1.76, 12), m.bronze);
  rod.position.y = -0.08;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 8), m.bronze);
  finial.position.y = 1.12;
  staff.add(rod, finial);

  const spinner = new THREE.Group();
  spinner.position.y = 0.85;
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 10, 24), m.bronze);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.015, 10, 20), m.goldGlow);
  r2.rotation.y = Math.PI * 0.5;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 14), m.jadeGlow);
  spinner.add(r1, r2, orb);
  staff.add(spinner);

  weaponPivot.add(staff);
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
      cape,
      hair,
      spinner,
      halo,
      castPulse,
    },
    owned
  );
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
    const thigh = lathe(
      [
        [0.072, -0.4],
        [0.088, -0.2],
        [0.096, 0.0],
      ],
      m.leatherDark,
      14
    );
    leg.add(thigh);

    const shin = makePivot(0, -0.4, 0);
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
    shin.add(calf, boot);
    leg.add(shin);
    return { leg, shin };
  };
  const { leg: leftLeg, shin: leftShin } = makeHunterLeg(-0.14);
  const { leg: rightLeg, shin: rightShin } = makeHunterLeg(0.14);
  body.add(leftLeg, rightLeg);

  const torso = makePivot(0, 0.86, 0);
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
  torso.add(coat);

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
  torso.add(hunterMantle);

  const cape = makePivot(0, 0.54, -0.14);
  const coatTail = makeDrapedSheet(0.46, 0.92, 1.24, 0.18, 0.048, false, m.burgundy);
  coatTail.position.set(0, 0, -0.03);
  cape.add(coatTail);
  torso.add(cape);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.03, 8, 22), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.scale.set(1.06, 0.86, 1);
  belt.position.y = 0.08;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), m.bronze);
  buckle.position.set(0, 0.08, 0.19);
  torso.add(belt, buckle);

  for (const x of [-0.18, 0.0, 0.18]) {
    const vial = new THREE.Group();
    const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.075, 6, 10), m.crimsonGlow);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.035, 8), m.bronze);
    cap.position.y = 0.065;
    vial.add(bulb, cap);
    vial.position.set(x, 0.03, 0.21 - Math.abs(x) * 0.2);
    vial.rotation.z = -x * 0.7;
    torso.add(vial);
  }

  if (ornament === 'plague_censer') {
    const censer = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), m.bronze);
    censer.position.set(-0.24, -0.02, 0.08);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), m.crimsonGlow);
    core.position.set(-0.24, -0.02, 0.08);
    torso.add(censer, core);
  }

  const head = makePivot(0, 0.84, 0.01);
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
    head.add(rim, lens);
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
  head.add(hood, maskInner, beak, brim, crown, hatBand);
  torso.add(head);

  const makeHunterArm = (x: number) => {
    const arm = makePivot(x, 0.54, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.21, 6, 12), m.burgundy);
    upper.position.y = -0.14;
    arm.add(upper);

    const forearm = makePivot(0, -0.29, 0);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.08, 12), m.leatherDark);
    cuff.position.y = -0.04;
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.22, 6, 12), m.leatherDark);
    lower.position.y = -0.16;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.08, 0.075), m.obsidian);
    hand.position.set(0, -0.28, 0.01);
    forearm.add(cuff, lower, hand);
    arm.add(forearm);
    return { arm, forearm };
  };
  const { arm: leftArm, forearm: leftForearm } = makeHunterArm(-0.31);
  const { arm: rightArm, forearm: rightForearm } = makeHunterArm(0.31);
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
      offhandPivot,
      cape,
      thrownBottle,
      thrownSplash,
    },
    owned
  );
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
