import * as THREE from 'three';
import type { EnemyKind } from '../core/entities';
import { buildVaelenRig } from './heroes3d';
import {
  finalizeRig,
  lathe,
  makeDrapedSheet,
  makePivot,
  type Rig3D,
  type SharedMaterials,
} from './materials3d';

export function buildEnemyRig(kind: EnemyKind, m: SharedMaterials): Rig3D {
  if (kind === 'miniboss') {
    const rig = buildVaelenRig(m);
    rig.root.scale.setScalar(1.55);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 10, 18), m.goldGlow);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.y = 0.18;
    (rig.head ?? rig.body).add(crown);
    return finalizeRig(rig.root, rig.body, {
      rollPivot: rig.rollPivot,
      torso: rig.torso,
      head: rig.head,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftShin: rig.leftShin,
      rightShin: rig.rightShin,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      leftForearm: rig.leftForearm,
      rightForearm: rig.rightForearm,
      weaponPivot: rig.weaponPivot,
      cape: rig.cape,
    });
  }

  if (kind === 'boss') {
    const base = buildVaelenRig(m);
    const halo = new THREE.Group();
    halo.position.set(0, 1.18, -0.2);
    const eclipseCore = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), m.obsidian);
    const eclipseRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 28), m.goldGlow);
    halo.add(eclipseCore, eclipseRing);
    (base.torso ?? base.body).add(halo);

    const makeWing = (side: number) => {
      const wing = makePivot(side * 0.24, 0.64, -0.22);
      for (let f = 0; f < 4; f++) {
        const feather = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.08, 0.95 - f * 0.14, 6, 10),
          m.obsidian
        );
        feather.position.set(side * (0.55 + f * 0.14), 0.24 - f * 0.18, -0.05);
        feather.rotation.z = side * (1.18 + f * 0.16);
        wing.add(feather);
      }
      return wing;
    };
    const leftWing = makeWing(-1);
    const rightWing = makeWing(1);
    (base.torso ?? base.body).add(leftWing, rightWing);
    base.root.scale.setScalar(2.15);

    return finalizeRig(base.root, base.body, {
      rollPivot: base.rollPivot,
      torso: base.torso,
      head: base.head,
      leftLeg: base.leftLeg,
      rightLeg: base.rightLeg,
      leftShin: base.leftShin,
      rightShin: base.rightShin,
      leftArm: base.leftArm,
      rightArm: base.rightArm,
      leftForearm: base.leftForearm,
      rightForearm: base.rightForearm,
      weaponPivot: base.weaponPivot,
      cape: base.cape,
      leftWing,
      rightWing,
      halo,
    });
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  if (kind === 'wisp' || kind === 'wraith') {
    const robeMat = kind === 'wraith' ? m.ashCloth : m.obsidian;
    const eyeMat = kind === 'wraith' ? m.jadeGlow : m.crimsonGlow;
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 6), robeMat);
    torso.position.y = 1.05;
    torso.rotation.x = Math.PI;
    const shroud = makeDrapedSheet(0.56, 0.34, 1.15, 0.16, 0.05, true, robeMat);
    shroud.position.set(0, 1.48, -0.08);
    const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 6), robeMat);
    cowl.position.set(0, 1.62, 0.04);
    cowl.rotation.x = 0.24;
    const voidFace = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), m.obsidian);
    voidFace.position.set(0, 1.46, 0.1);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    eyeL.position.set(-0.06, 1.47, 0.22);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    body.add(torso, shroud, cowl, voidFace, eyeL, eyeR);

    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), robeMat);
      sh.position.set(side * 0.34, 1.38, 0);
      sh.rotation.z = -side * 1.1;
      body.add(sh);
    }
    const leftArm = makePivot(-0.34, 1.24, 0.06);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.46, 5), m.bone);
    claw.rotation.x = Math.PI * 0.45;
    claw.position.set(0, -0.08, 0.22);
    leftArm.add(claw);
    const rightArm = makePivot(0.34, 1.24, 0.06);
    rightArm.add(claw.clone());
    body.add(leftArm, rightArm);

    return finalizeRig(root, body, { leftArm, rightArm });
  }

  if (kind === 'acolyte') {
    const leftLeg = makePivot(-0.14, 0.66, 0);
    const ll = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.64, 8), m.obsidian);
    ll.position.y = -0.32;
    leftLeg.add(ll);
    const rightLeg = makePivot(0.14, 0.66, 0);
    rightLeg.add(ll.clone());
    body.add(leftLeg, rightLeg);

    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.92, 8), m.obsidian);
    tunic.position.y = 0.94;
    const mantle = makeDrapedSheet(0.56, 0.62, 0.95, 0.16, 0.03, false, m.ashCloth);
    mantle.position.set(0, 1.42, -0.06);
    const stole = makeDrapedSheet(0.16, 0.14, 0.72, 0.02, 0.01, true, m.crimsonCloth);
    stole.position.set(0, 1.34, 0.24);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 7), m.ashCloth);
    hood.position.set(0, 1.64, 0.05);
    hood.rotation.x = 0.3;
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), m.bone);
    skull.position.set(0, 1.46, 0.14);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), m.crimsonGlow);
    eyeL.position.set(-0.045, 1.47, 0.25);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.045;
    body.add(tunic, mantle, stole, hood, skull, eyeL, eyeR);

    const rightArm = makePivot(0.32, 1.28, 0.04);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.44, 6), m.ashCloth);
    arm.position.y = -0.22;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.09), m.steelBright);
    blade.rotation.x = Math.PI * 0.42;
    blade.position.set(0, -0.44, 0.22);
    rightArm.add(arm, blade);
    body.add(rightArm);

    return finalizeRig(root, body, { leftLeg, rightLeg, rightArm });
  }

  if (kind === 'cultist') {
    const robe = lathe(
      [
        [0.44, 0.08],
        [0.28, 0.85],
        [0.32, 1.36],
        [0.18, 1.54],
      ],
      m.crimsonCloth,
      14
    );
    const cloak = makeDrapedSheet(0.58, 0.72, 1.15, 0.15, 0.03, false, m.burgundy);
    cloak.position.set(0, 1.44, -0.1);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), m.obsidian);
    head.position.y = 1.56;
    body.add(robe, cloak, head);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.44, 6), m.bronze);
      horn.position.set(side * 0.14, 1.84, 0);
      horn.rotation.z = -side * 0.26;
      body.add(horn);
    }

    const rightArm = makePivot(0.38, 1.3, 0);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), m.obsidian);
    staff.position.set(0, -0.05, 0.16);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), m.crimsonGlow);
    orb.position.set(0, 0.94, 0.16);
    rightArm.add(staff, orb);
    body.add(rightArm);

    return finalizeRig(root, body, { rightArm });
  }

  // golem
  root.scale.setScalar(1.38);
  const leftLeg = makePivot(-0.3, 0.82, 0);
  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.76, 0.3), m.slateStone);
  ll.position.y = -0.38;
  const lFoot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), m.obsidian);
  lFoot.position.set(0, -0.74, 0.06);
  leftLeg.add(ll, lFoot);
  const rightLeg = makePivot(0.3, 0.82, 0);
  rightLeg.add(ll.clone(), lFoot.clone());
  body.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), m.slateStone);
  torso.position.y = 1.32;
  torso.scale.set(1.22, 1.05, 0.82);
  const slabL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.44), m.slateStone);
  slabL.position.set(-0.52, 1.62, 0);
  slabL.rotation.z = 0.25;
  const slabR = slabL.clone();
  slabR.position.x = 0.52;
  slabR.rotation.z = -0.25;
  const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), m.goldGlow);
  runeCore.position.set(0, 1.32, 0.42);
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), m.obsidian);
  head.position.set(0, 1.86, 0.1);
  const eyeBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.08), m.goldGlow);
  eyeBar.position.set(0, 1.88, 0.28);
  body.add(torso, slabL, slabR, runeCore, head, eyeBar);

  const makeStoneArm = (x: number) => {
    const arm = makePivot(x, 1.54, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.24), m.slateStone);
    upper.position.y = -0.24;
    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), m.slateStone);
    fist.position.y = -0.64;
    arm.add(upper, fist);
    return arm;
  };
  const leftArm = makeStoneArm(-0.74);
  const rightArm = makeStoneArm(0.74);
  body.add(leftArm, rightArm);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm });
}
