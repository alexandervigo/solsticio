import * as THREE from 'three';
import type { SkinDef } from '../../types';
import { finalizeRig, lathe, makeDrapedSheet, makePivot, type Rig3D, type SharedMaterials } from '../materials3d';
import { attachModularHeroGlb } from '../weaponGlb3d';
import { createHeroRoot } from './heroRigShared';

export function buildKaelRig(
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

