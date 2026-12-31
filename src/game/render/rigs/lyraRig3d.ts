import * as THREE from 'three';
import type { SkinDef } from '../../types';
import { finalizeRig, lathe, makeDrapedSheet, makePivot, type Rig3D, type SharedMaterials } from '../materials3d';
import { attachModularHeroGlb } from '../weaponGlb3d';
import { createHeroRoot } from './heroRigShared';

export function buildLyraRig(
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

