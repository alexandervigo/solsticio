import * as THREE from 'three';
import type { SkinDef } from '../../types';
import { finalizeRig, lathe, makeDrapedSheet, makePivot, type Rig3D, type SharedMaterials } from '../materials3d';
import { createHeroRoot } from './heroRigShared';

/** LYRA — Tejedora Rúnica */
export function buildLyraRig(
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
