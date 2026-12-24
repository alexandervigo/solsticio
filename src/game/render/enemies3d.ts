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
    // Arconte del Solsticio — Soberano del Último Eclipse (modelo 3D 100% dedicado)
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const torso = makePivot(0, 1.05, 0);
    body.add(torso);

    // Túnica acorazada flotante y manto real carmesí-obsidiana
    const lowerVestment = lathe(
      [
        [0.62, 0.06],
        [0.44, 0.56],
        [0.34, 1.06],
        [0.28, 1.2],
      ],
      m.obsidian,
      14
    );
    lowerVestment.position.y = -0.98;
    torso.add(lowerVestment);

    const goldHem = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.032, 8, 22), m.bronze);
    goldHem.rotation.x = Math.PI * 0.5;
    goldHem.position.y = -0.86;
    torso.add(goldHem);

    // Coraza de obsidiana con núcleo solar ardiente en el pecho
    const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.86, 8), m.steelDark);
    cuirass.position.y = 0.36;
    torso.add(cuirass);

    const chestPlate = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), m.obsidian);
    chestPlate.scale.set(1.18, 1.25, 0.72);
    chestPlate.position.set(0, 0.42, 0.14);
    torso.add(chestPlate);

    const emberCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), m.goldGlow);
    emberCore.position.set(0, 0.42, 0.32);
    torso.add(emberCore);

    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 8, 18), m.bronze);
    coreRing.position.set(0, 0.42, 0.3);
    torso.add(coreRing);

    // Estola carmesí frontal + capa regia amplia
    const frontStole = makeDrapedSheet(0.24, 0.18, 1.12, 0.04, 0.015, true, m.crimsonCloth);
    frontStole.position.set(0, 0.18, 0.32);
    torso.add(frontStole);

    const cape = makePivot(0, 0.72, -0.22);
    const capeSheet = makeDrapedSheet(0.84, 1.24, 1.62, 0.24, 0.06, true, m.burgundy);
    cape.add(capeSheet);
    torso.add(cape);

    // Hombreras catedralicias con aletas góticas
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 6), m.steelDark);
      pauldron.position.set(side * 0.56, 0.72, 0);
      pauldron.rotation.z = -side * 0.92;
      torso.add(pauldron);

      const pauldronTrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 6, 14), m.bronze);
      pauldronTrim.position.set(side * 0.52, 0.66, 0.02);
      pauldronTrim.rotation.y = Math.PI * 0.5;
      torso.add(pauldronTrim);

      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.56, 5), m.bronze);
      spike.position.set(side * 0.68, 0.96, -0.04);
      spike.rotation.z = -side * 0.36;
      torso.add(spike);
    }

    // Yelmo-Corona del Eclipse con cuernos y visor ardiente
    const head = makePivot(0, 0.94, 0.04);
    const helm = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), m.steelDark);
    helm.scale.set(0.92, 1.18, 1.0);
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 18), m.bronze);
    crownBand.rotation.x = Math.PI * 0.5;
    crownBand.position.y = 0.12;
    const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.08), m.goldGlow);
    visorSlit.position.set(0, 0.02, 0.21);
    head.add(helm, crownBand, visorSlit);

    for (const side of [-1, 1]) {
      const hornMain = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.62, 6), m.obsidian);
      hornMain.position.set(side * 0.22, 0.34, -0.02);
      hornMain.rotation.z = -side * 0.42;
      hornMain.rotation.x = -0.18;
      const hornInner = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.42, 5), m.bronze);
      hornInner.position.set(side * 0.1, 0.34, 0.05);
      hornInner.rotation.z = -side * 0.16;
      head.add(hornMain, hornInner);
    }
    torso.add(head);

    // Gran Halo Astrolabio del Eclipse detrás de los hombros
    const halo = new THREE.Group();
    halo.position.set(0, 1.15, -0.34);
    const eclipseVoid = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), m.obsidian);
    const eclipseRim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.055, 10, 32), m.goldGlow);
    const eclipseOuter = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.028, 8, 36), m.bronze);
    halo.add(eclipseVoid, eclipseRim, eclipseOuter);
    for (let s = 0; s < 8; s++) {
      const a = (Math.PI * 2 * s) / 8;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.32, 4), m.goldGlow);
      ray.position.set(Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0);
      ray.rotation.z = a - Math.PI * 0.5;
      halo.add(ray);
    }
    torso.add(halo);

    // 6 Alas Seráficas de Obsidiana y Filo Dorado (3 por lado)
    const makeSeraphWing = (side: number) => {
      const wing = makePivot(side * 0.32, 0.68, -0.26);
      const specs = [
        { len: 1.48, y: 0.42, z: -0.06, rz: 1.02, rx: -0.14 },
        { len: 1.24, y: 0.06, z: -0.12, rz: 1.28, rx: -0.1 },
        { len: 0.96, y: -0.28, z: -0.16, rz: 1.54, rx: -0.06 },
      ];
      for (const sp of specs) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, sp.len, 5), m.obsidian);
        blade.scale.set(1.0, 1.0, 0.36);
        blade.position.set(side * (0.48 + sp.len * 0.32), sp.y, sp.z);
        blade.rotation.z = side * sp.rz;
        blade.rotation.x = sp.rx;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, sp.len * 0.52, 4), m.bronze);
        tip.position.set(side * (0.64 + sp.len * 0.44), sp.y + 0.05, sp.z + 0.02);
        tip.rotation.z = side * sp.rz;
        wing.add(blade, tip);
      }
      return wing;
    };
    const leftWing = makeSeraphWing(-1);
    const rightWing = makeSeraphWing(1);
    torso.add(leftWing, rightWing);

    // Brazo derecho + Espadón Monumental del Eclipse
    const rightArm = makePivot(0.56, 0.64, 0.04);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.56, 8), m.steelDark);
    rUpper.position.y = -0.28;
    const rightForearm = makePivot(0, -0.56, 0);
    const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.52, 8), m.steelDark);
    rFore.position.y = -0.24;
    const weaponPivot = makePivot(0, -0.48, 0.08);
    // Espadón del Eclipse
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.52, 8), m.obsidian);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 16, Math.PI), m.bronze);
    guard.position.set(0, 0.24, 0);
    guard.rotation.z = Math.PI;
    const swordBlade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.85, 0.045), m.steelBright);
    swordBlade.position.set(0, 1.18, 0);
    const swordEdge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.65, 0.058), m.goldGlow);
    swordEdge.position.set(0, 1.14, 0);
    const swordTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 4), m.steelBright);
    swordTip.position.set(0, 2.28, 0);
    swordTip.rotation.y = Math.PI * 0.25;
    weaponPivot.add(hilt, guard, swordBlade, swordEdge, swordTip);
    weaponPivot.rotation.x = 0.85;
    rightForearm.add(rFore, weaponPivot);
    rightArm.add(rUpper, rightForearm);
    torso.add(rightArm);

    // Brazo izquierdo + Orbe del Eclipse ardiente
    const leftArm = makePivot(-0.56, 0.64, 0.04);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.56, 8), m.steelDark);
    lUpper.position.y = -0.28;
    const leftForearm = makePivot(0, -0.56, 0);
    const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.52, 8), m.steelDark);
    lFore.position.y = -0.24;
    const cinderOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), m.crimsonGlow);
    cinderOrb.position.set(0, -0.56, 0.24);
    const cinderRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.022, 8, 18), m.goldGlow);
    cinderRing.position.set(0, -0.56, 0.24);
    cinderRing.rotation.x = Math.PI * 0.4;
    leftForearm.add(lFore, cinderOrb, cinderRing);
    leftArm.add(lUpper, leftForearm);
    torso.add(leftArm);

    root.scale.setScalar(2.35);

    return finalizeRig(root, body, {
      torso,
      head,
      leftArm,
      rightArm,
      leftForearm,
      rightForearm,
      weaponPivot,
      cape,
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
