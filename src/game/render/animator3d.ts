import type * as THREE from 'three';
import type { CharacterId } from '../types';
import type { Rig3D } from './materials3d';

export interface AnimateRigOptions {
  time: number;
  walkPhase: number;
  isMoving: boolean;
  attackProgress: number;
  spinProgress?: number;
  dodgeProgress?: number;
  ultProgress?: number;
  characterId?: CharacterId;
  hitFlash: boolean;
  flashMat: THREE.Material;
  isFloating?: boolean;
}

export function animateRig(rig: Rig3D, opts: AnimateRigOptions): void {
  const {
    time,
    walkPhase,
    isMoving,
    attackProgress,
    spinProgress = 0,
    dodgeProgress = 0,
    ultProgress = 0,
    characterId,
    hitFlash,
    flashMat,
    isFloating,
  } = opts;

  for (let i = 0; i < rig.meshes.length; i++) {
    const targetMat = hitFlash ? flashMat : rig.origMaterials[i];
    if (rig.meshes[i].material !== targetMat) {
      rig.meshes[i].material = targetMat;
    }
  }

  // Pose cinematográfica de Ultimate (Farmeo de Aura con gesto único)
  if (ultProgress > 0) {
    rig.body.scale.set(1, 1, 1);
    const chargePhase = Math.min(1, ultProgress / 0.48);
    const releasePhase = Math.max(0, (ultProgress - 0.48) / 0.52);
    if (characterId === 'lyra') {
      rig.body.position.y = 0.65 * Math.sin(chargePhase * Math.PI * 0.5) + Math.sin(time * 8) * 0.06;
      rig.body.rotation.x = -0.14 * chargePhase;
      rig.body.rotation.y = releasePhase * 0.4;
      rig.body.rotation.z = 0;
      if (rig.leftArm) { rig.leftArm.rotation.x = -0.55 * chargePhase; rig.leftArm.rotation.z = 1.25 * chargePhase; }
      if (rig.rightArm) { rig.rightArm.rotation.x = -0.55 * chargePhase; rig.rightArm.rotation.z = -1.25 * chargePhase; }
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.22 * chargePhase;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.18 * chargePhase;
      if (rig.cape) rig.cape.rotation.x = 0.85 * chargePhase + Math.sin(time * 12) * 0.14;
    } else if (characterId === 'kael') {
      const slam = releasePhase > 0 ? 1 : Math.pow(chargePhase, 1.4);
      rig.body.position.y = -0.22 * slam;
      rig.body.rotation.x = 0.44 * slam;
      rig.body.rotation.y = 0;
      rig.body.rotation.z = 0;
      if (rig.leftArm) { rig.leftArm.rotation.x = -1.15 * slam; rig.leftArm.rotation.z = 0.25 * slam; }
      if (rig.rightArm) { rig.rightArm.rotation.x = -1.15 * slam; rig.rightArm.rotation.z = -0.25 * slam; }
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.45 * slam;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.45 * slam;
      if (rig.cape) rig.cape.rotation.x = 1.05 * slam;
    } else {
      rig.body.position.y = 0.14 * chargePhase;
      rig.body.rotation.x = -0.12 * chargePhase + 0.18 * releasePhase;
      rig.body.rotation.y = releasePhase > 0 ? releasePhase * Math.PI * 2 : -0.35 * chargePhase;
      rig.body.rotation.z = 0;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = releasePhase > 0 ? -1.3 : -2.35 * chargePhase;
        rig.rightArm.rotation.z = releasePhase > 0 ? -1.25 : -0.25 * chargePhase;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.85 * chargePhase;
        rig.leftArm.rotation.z = 0.55 * chargePhase;
      }
      if (rig.cape) rig.cape.rotation.x = 0.92 * chargePhase + Math.sin(time * 14) * 0.1;
    }
    return;
  }

  if (dodgeProgress > 0) {
    const t = 1 - dodgeProgress;
    const snap = Math.sin(Math.min(1, t * 1.15) * Math.PI);
    rig.body.scale.set(0.92, 0.94, 1.18);
    if (characterId === 'lyra') {
      rig.body.position.y = 0.24 * snap;
      rig.body.rotation.x = 0.42 * snap;
      rig.body.rotation.y = 0.18 * snap;
      rig.body.rotation.z = 0;
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.65 * snap;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.35 * snap;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = 0.75 * snap;
        rig.leftArm.rotation.z = 0.48 * snap;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.55 * snap;
        rig.rightArm.rotation.z = -0.45 * snap;
      }
      if (rig.cape) rig.cape.rotation.x = 1.25 * snap;
    } else if (characterId === 'kael') {
      rig.body.position.y = -0.26 * snap;
      rig.body.rotation.x = 0.78 * snap;
      rig.body.rotation.z = -0.22 * snap;
      rig.body.rotation.y = -0.25 * snap;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.78 * snap;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.85 * snap;
      if (rig.leftArm) rig.leftArm.rotation.x = 0.95 * snap;
      if (rig.rightArm) rig.rightArm.rotation.x = 0.82 * snap;
      if (rig.cape) rig.cape.rotation.x = 1.3 * snap;
    } else {
      rig.body.position.y = -0.22 * snap;
      rig.body.rotation.x = 0.82 * snap;
      rig.body.rotation.y = 0.55 * snap;
      rig.body.rotation.z = 0.14 * snap;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.82 * snap;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.88 * snap;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.95 * snap;
        rig.leftArm.rotation.z = 0.25 * snap;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.78 * snap;
        rig.rightArm.rotation.z = -0.3 * snap;
      }
      if (rig.cape) rig.cape.rotation.x = 1.35 * snap;
    }
    return;
  }

  rig.body.scale.set(1, 1, 1);
  rig.body.rotation.z *= 0.75;

  if (isFloating) {
    rig.body.position.y = 0.24 + Math.sin(time * 4.5 + walkPhase) * 0.14;
    rig.body.rotation.x = 0.1;
  } else if (isMoving) {
    const stride = Math.sin(walkPhase);
    rig.body.position.y = Math.abs(stride) * 0.11;
    rig.body.rotation.x = 0.08;
    if (rig.leftLeg) rig.leftLeg.rotation.x = stride * 0.68;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -stride * 0.68;
    if (rig.leftArm) rig.leftArm.rotation.x = -stride * 0.45;
    if (rig.rightArm && attackProgress <= 0 && spinProgress <= 0) {
      rig.rightArm.rotation.x = stride * 0.35;
    }
    if (rig.cape) rig.cape.rotation.x = 0.26 + Math.abs(stride) * 0.2;
  } else {
    rig.body.position.y = Math.sin(time * 2.5) * 0.025;
    rig.body.rotation.x = 0;
    if (rig.leftLeg) rig.leftLeg.rotation.x *= 0.82;
    if (rig.rightLeg) rig.rightLeg.rotation.x *= 0.82;
    if (rig.leftArm) rig.leftArm.rotation.x *= 0.82;
    if (rig.rightArm && attackProgress <= 0 && spinProgress <= 0) {
      rig.rightArm.rotation.x *= 0.82;
    }
    if (rig.cape) rig.cape.rotation.x = 0.1 + Math.sin(time * 2.1) * 0.04;
  }

  if (spinProgress > 0) {
    const t = 1 - spinProgress;
    rig.body.rotation.y = t * Math.PI * 2;
    if (rig.rightArm) {
      rig.rightArm.rotation.x = -1.15;
      rig.rightArm.rotation.z = -1.25;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.z = 0.7;
    }
    if (rig.cape) {
      rig.cape.rotation.x = 0.58;
    }
  } else if (attackProgress > 0) {
    const t = 1 - attackProgress;
    const ease = 1 - Math.pow(1 - t, 3);
    rig.body.rotation.y = -0.75 + ease * 1.65;
    if (rig.rightArm) {
      rig.rightArm.rotation.x = -1.25 * Math.sin(t * Math.PI);
      rig.rightArm.rotation.z = -0.35 - Math.sin(t * Math.PI) * 0.85;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.x = -0.45 * Math.sin(t * Math.PI);
    }
  } else {
    rig.body.rotation.y *= 0.78;
    if (rig.rightArm) rig.rightArm.rotation.z *= 0.78;
    if (rig.leftArm) rig.leftArm.rotation.z *= 0.78;
  }

  if (rig.spinner) {
    rig.spinner.rotation.y = time * 2.6;
    rig.spinner.rotation.x = Math.sin(time * 1.8) * 0.35;
  }
  if (rig.leftWing && rig.rightWing) {
    const flap = Math.sin(time * 3.8) * 0.3;
    rig.leftWing.rotation.y = 0.22 + flap;
    rig.rightWing.rotation.y = -0.22 - flap;
  }
  if (rig.halo) {
    rig.halo.rotation.z = time * 0.85;
  }
}
