import * as THREE from 'three';
import type { BossAnimKind } from '../core/entities';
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
  isBoss?: boolean;
  bossAnimKind?: BossAnimKind;
  bossAnimProgress?: number;
  dt?: number;
  showWeaponVfx?: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function resetJoint(obj?: THREE.Object3D): void {
  if (!obj) return;
  obj.rotation.set(0, 0, 0);
}

// Scratch prealocados para IK analítica de 2 huesos (CERO GC por frame)
const _ikDown = new THREE.Vector3(0, -1, 0);
const _ikDiff = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikBend = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikUpperDir = new THREE.Vector3();
const _ikForeDir = new THREE.Vector3();
const _ikInvUpper = new THREE.Quaternion();
const _ikGripA = new THREE.Vector3();
const _ikGripB = new THREE.Vector3();
const _ikPoleL = new THREE.Vector3();
const _ikPoleR = new THREE.Vector3();

function solveArmIK(
  arm: THREE.Object3D | undefined,
  forearm: THREE.Object3D | undefined,
  target: THREE.Vector3,
  poleDir: THREE.Vector3,
  L1 = 0.32,
  L2 = 0.31
): void {
  if (!arm || !forearm) return;
  _ikDiff.subVectors(target, arm.position);
  let dist = _ikDiff.length();
  const maxReach = L1 + L2 - 0.006;
  const minReach = Math.abs(L1 - L2) + 0.04;
  if (dist < 1e-4) {
    _ikDir.set(0, -1, 0);
    dist = minReach;
  } else {
    _ikDir.copy(_ikDiff).multiplyScalar(1 / dist);
    if (dist > maxReach) dist = maxReach;
    else if (dist < minReach) dist = minReach;
  }

  const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const dot = poleDir.dot(_ikDir);
  _ikBend.copy(poleDir).addScaledVector(_ikDir, -dot);
  if (_ikBend.lengthSq() < 1e-5) {
    _ikBend.set(0, 0, -1);
  } else {
    _ikBend.normalize();
  }

  _ikElbow
    .copy(arm.position)
    .addScaledVector(_ikDir, L1 * cosA)
    .addScaledVector(_ikBend, L1 * sinA);

  _ikUpperDir.subVectors(_ikElbow, arm.position).normalize();
  arm.quaternion.setFromUnitVectors(_ikDown, _ikUpperDir);

  _ikForeDir.subVectors(target, _ikElbow).normalize();
  _ikInvUpper.copy(arm.quaternion).invert();
  _ikForeDir.applyQuaternion(_ikInvUpper).normalize();
  forearm.quaternion.setFromUnitVectors(_ikDown, _ikForeDir);
}

function lockVaelenHandsToScythe(rig: Rig3D, gripAX: number, gripBX: number | null): void {
  if (!rig.weaponPivot) return;
  rig.weaponPivot.updateMatrix();
  _ikGripA.set(gripAX, 0, 0).applyMatrix4(rig.weaponPivot.matrix);
  _ikPoleL.set(-0.72, -0.15, -0.68).normalize();
  solveArmIK(rig.leftArm, rig.leftForearm, _ikGripA, _ikPoleL, 0.32, 0.31);

  if (gripBX !== null) {
    _ikGripB.set(gripBX, 0, 0).applyMatrix4(rig.weaponPivot.matrix);
    _ikPoleR.set(0.72, -0.15, -0.68).normalize();
    solveArmIK(rig.rightArm, rig.rightForearm, _ikGripB, _ikPoleR, 0.32, 0.31);
  }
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
    isBoss,
    bossAnimKind = 'none',
    bossAnimProgress = 0,
    dt = 0.016,
    showWeaponVfx = false,
  } = opts;

  for (let i = 0; i < rig.meshes.length; i++) {
    const targetMat = hitFlash ? flashMat : rig.origMaterials[i];
    if (rig.meshes[i].material !== targetMat) {
      rig.meshes[i].material = targetMat;
    }
  }

  // Delegación automática si el héroe usa un .glb externo con AnimationMixer
  if (rig.mixer) {
    const actions = rig.externalActions;
    if (actions) {
      const desired =
        dodgeProgress > 0 && actions.roll
          ? actions.roll
          : (attackProgress > 0 || spinProgress > 0 || ultProgress > 0) && actions.attack
            ? actions.attack
            : isMoving && actions.run
              ? actions.run
              : actions.idle;
      if (desired && !desired.isRunning()) {
        Object.values(actions).forEach((a) => {
          if (a && a !== desired && a.isRunning()) a.fadeOut(0.1);
        });
        desired.reset().fadeIn(0.08).play();
      }
    }
    rig.mixer.update(dt);
    return;
  }

  const comY = rig.rollPivot ? -rig.body.position.y : 0;
  if (rig.rollPivot) {
    rig.rollPivot.position.set(0, comY > 0.1 ? comY : 0.92, 0);
    rig.rollPivot.rotation.set(0, 0, 0);
    rig.rollPivot.scale.set(1, 1, 1);
  } else {
    rig.body.position.set(0, 0, 0);
    rig.body.rotation.set(0, 0, 0);
    rig.body.scale.set(1, 1, 1);
  }
  resetJoint(rig.torso);
  resetJoint(rig.head);
  resetJoint(rig.leftLeg);
  resetJoint(rig.rightLeg);
  resetJoint(rig.leftShin);
  resetJoint(rig.rightShin);
  resetJoint(rig.leftArm);
  resetJoint(rig.rightArm);
  resetJoint(rig.leftForearm);
  resetJoint(rig.rightForearm);
  resetJoint(rig.weaponPivot);
  resetJoint(rig.offhandPivot);
  resetJoint(rig.cape);
  resetJoint(rig.hair);
  if (rig.offhandPivot) rig.offhandPivot.visible = true;
  if (rig.slashTrail) rig.slashTrail.visible = false;
  if (rig.thrownBottle) rig.thrownBottle.visible = false;
  if (rig.thrownSplash) rig.thrownSplash.visible = false;
  if (rig.castPulse) rig.castPulse.visible = false;

  const motionRoot = rig.rollPivot ?? rig.body;
  const baseY = rig.rollPivot ? rig.rollPivot.position.y : 0;

  // Ocultar la hoz normal de Vaelen mientras la Hoz Milagrosa Dorada toma protagonismo
  if (rig.weaponPivot && characterId === 'vaelen') {
    rig.weaponPivot.visible = !(ultProgress > 0 && ultProgress < 0.9);
  }

  // ==========================================================================
  // 0. POSE CINEMATOGRÁFICA DE ULTIMATE (Perihelio: carga + detonación + aterrizaje suave)
  // ==========================================================================
  const ultPoseEnd = characterId === 'vaelen' ? 0.98 : characterId === 'lyra' ? 0.58 : 0.54;
  if (ultProgress > 0 && ultProgress < ultPoseEnd && characterId) {
    if (characterId === 'lyra') {
      const chargePhase = Math.min(1, ultProgress / 0.42);
      const smoothCharge = Math.sin(chargePhase * Math.PI * 0.5);
      const descend = ultProgress > 0.47 ? Math.min(1, (ultProgress - 0.47) / 0.11) : 0;
      const hold = 1 - descend * descend;
      motionRoot.position.y = baseY + (0.72 * smoothCharge + Math.sin(time * 7) * 0.05) * hold;
      motionRoot.rotation.x = -0.14 * smoothCharge * hold;
      motionRoot.rotation.y = (ultProgress > 0.42 ? 0.35 : 0) * hold;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.68 * smoothCharge * hold;
        rig.leftArm.rotation.z = -1.12 * smoothCharge * hold;
      }
      if (rig.rightArm) {
        // Brazo derecho hacia afuera y adelante sosteniendo el báculo sin cruzar el torso
        rig.rightArm.rotation.x = -0.92 * smoothCharge * hold;
        rig.rightArm.rotation.z = 0.56 * smoothCharge * hold;
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = -0.32 * smoothCharge * hold;
      }
      if (rig.weaponPivot) {
        // Compensar la rotación del brazo para que el báculo apunte verticalmente hacia el cielo, limpio y sin atravesar el cuerpo
        rig.weaponPivot.rotation.x = 0.78 * smoothCharge * hold;
        rig.weaponPivot.rotation.z = -0.62 * smoothCharge * hold;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.22 * smoothCharge * hold;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.18 * smoothCharge * hold;
      if (rig.cape) rig.cape.rotation.x = (0.85 * smoothCharge + Math.sin(time * 10) * 0.12) * hold;
      if (rig.hair && rig.cape) rig.hair.rotation.x = rig.cape.rotation.x + 0.16;
    } else if (characterId === 'kael') {
      const chargePhase = Math.min(1, ultProgress / 0.36);
      const rise = ultProgress > 0.42 ? Math.min(1, (ultProgress - 0.42) / 0.12) : 0;
      const slam = Math.pow(chargePhase, 1.3) * (1 - rise * rise);
      motionRoot.position.y = baseY - 0.22 * slam;
      motionRoot.rotation.x = 0.44 * slam;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -1.15 * slam;
        rig.leftArm.rotation.z = -0.25 * slam;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.15 * slam;
        rig.rightArm.rotation.z = 0.25 * slam;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.45 * slam;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.45 * slam;
      if (rig.cape) rig.cape.rotation.x = 1.05 * slam;
    } else {
      // Vaelen — Coreografía de 5 pasos: ascensión -> hoz milagrosa arriba -> mano al cielo -> lluvia de guadañas -> aterrizaje sutil
      const riseT = Math.min(1, ultProgress / 0.24);
      const smoothRise = riseT * riseT * (3 - 2 * riseT);
      const skyHandT = Math.max(0, Math.min(1, (ultProgress - 0.24) / 0.14));
      const smoothSkyHand = skyHandT * skyHandT * (3 - 2 * skyHandT);
      const settleT = ultProgress > 0.78 ? Math.min(1, (ultProgress - 0.78) / 0.2) : 0;
      const smoothSettle = settleT * settleT * (3 - 2 * settleT);
      const activeWeight = 1 - smoothSettle;

      motionRoot.position.y = baseY + (1.58 * smoothRise + Math.sin(time * 5.2) * 0.055) * activeWeight;
      motionRoot.rotation.x = (-0.14 * smoothRise + 0.06 * smoothSkyHand) * activeWeight;
      motionRoot.rotation.y = Math.sin(ultProgress * Math.PI * 1.4) * 0.18 * activeWeight;
      motionRoot.rotation.z = 0;

      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.24 * smoothRise * activeWeight;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.16 * smoothRise * activeWeight;

      const rightLower = Math.max(0, Math.min(1, (ultProgress - 0.36) / 0.16));
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -2.85 * smoothRise * (1 - rightLower * 0.65) * activeWeight;
        rig.rightArm.rotation.z = (0.18 + rightLower * 0.42) * smoothRise * activeWeight;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = (-0.55 * smoothRise - 2.35 * smoothSkyHand) * activeWeight;
        rig.leftArm.rotation.z = (-0.45 * smoothRise + 0.22 * smoothSkyHand) * activeWeight;
      }
      if (rig.cape) {
        rig.cape.rotation.x = 0.14 + (0.76 * smoothRise + Math.sin(time * 8.5) * 0.1) * activeWeight;
      }
    }
    if (rig.spinner) rig.spinner.rotation.y = time * 14;
    if (rig.halo) rig.halo.rotation.z = time * 3.5;
    return;
  }

  // ==========================================================================
  // 1. ESQUIVE / ROLL BIOMECÁNICO ALREDEDOR DEL CENTRO DE MASA
  // ==========================================================================
  if (dodgeProgress > 0 && characterId) {
    const t = clamp01(1 - dodgeProgress);

    if (characterId === 'vaelen') {
      let rollX = 0;
      let tuck = 0;
      let dropY = 0;
      if (t < 0.16) {
        const p = easeOutCubic(t / 0.16);
        tuck = p * 0.75;
        dropY = -0.24 * p;
        rollX = 0.25 * p;
      } else if (t < 0.78) {
        const p = (t - 0.16) / 0.62;
        const spin = easeInOutCubic(p);
        rollX = 0.25 + spin * (Math.PI * 2 - 0.25);
        tuck = 0.75 + Math.sin(p * Math.PI) * 0.25;
        dropY = -0.26 + Math.sin(p * Math.PI) * 0.18;
      } else {
        const p = easeOutCubic((t - 0.78) / 0.22);
        rollX = Math.PI * 2;
        tuck = 0.75 * (1 - p);
        dropY = -0.22 * (1 - p);
      }

      motionRoot.position.y = baseY + dropY;
      motionRoot.rotation.x = rollX;
      motionRoot.rotation.z = 0.26 * tuck;
      if (rig.torso) {
        rig.torso.rotation.x = 0.52 * tuck;
        rig.torso.rotation.y = 0.32 * tuck;
      }
      if (rig.head) rig.head.rotation.x = 0.42 * tuck;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -1.18 * tuck;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.92 * tuck;
      if (rig.leftShin) rig.leftShin.rotation.x = 1.65 * tuck;
      if (rig.rightShin) rig.rightShin.rotation.x = 1.48 * tuck;
      if (rig.weaponPivot) {
        rig.weaponPivot.position.set(lerp(-0.04, -0.34, tuck), lerp(0.18, 0.14, tuck), lerp(0.32, 0.18, tuck));
        rig.weaponPivot.rotation.set(lerp(0.06, 0.25, tuck), lerp(0.06, -1.25, tuck), lerp(0.32, 0.2, tuck));
        lockVaelenHandsToScythe(rig, -0.22, 0.24);
      }
      if (rig.cape) rig.cape.rotation.x = 1.35 * Math.sin(t * Math.PI);
    } else if (characterId === 'lyra') {
      const arc = Math.sin(t * Math.PI);
      const spin = easeInOutCubic(t);
      motionRoot.position.y = baseY + 0.12 + 0.26 * arc;
      motionRoot.rotation.y = spin * Math.PI * 2;
      motionRoot.rotation.x = 0.42 * arc;
      motionRoot.rotation.z = -0.18 * arc;
      if (rig.torso) rig.torso.rotation.x = 0.14 * arc;
      if (rig.head) rig.head.rotation.x = -0.22 * arc;
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.55 * arc;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.25 * arc;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.65 * arc;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.38 * arc;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.25 * arc;
        rig.leftArm.rotation.z = -0.78 * arc;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.45 * arc;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.35 * arc;
        rig.rightArm.rotation.z = 0.68 * arc;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.55 * arc;
      if (rig.weaponPivot) rig.weaponPivot.rotation.x = 0.95 * arc;
      if (rig.cape) rig.cape.rotation.x = 1.35 * arc;
      if (rig.hair) rig.hair.rotation.x = 0.92 * arc;
    } else {
      const peak = Math.sin(t * Math.PI);
      const twist = easeInOutCubic(t);
      motionRoot.position.y = baseY - 0.32 * peak;
      motionRoot.rotation.x = 0.58 * peak;
      motionRoot.rotation.z = -0.34 * peak;
      motionRoot.rotation.y = -0.65 * peak + Math.sin(twist * Math.PI * 2) * 0.25;
      if (rig.torso) {
        rig.torso.rotation.x = 0.42 * peak;
        rig.torso.rotation.y = 0.55 * peak;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.55 * peak;
        rig.head.rotation.y = -0.3 * peak;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = -1.1 * peak;
      if (rig.leftShin) rig.leftShin.rotation.x = 1.35 * peak;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.95 * peak;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.55 * peak;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.85 * peak;
        rig.leftArm.rotation.z = -0.35 * peak;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.95 * peak;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.95 * peak;
        rig.rightArm.rotation.z = 0.48 * peak;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.35 * peak;
      if (rig.weaponPivot) rig.weaponPivot.rotation.x = 0.55 * peak;
      if (rig.cape) rig.cape.rotation.x = 1.55 * peak;
    }

    if (rig.hair && rig.cape) {
    // Evitar clipping: el cabello cae siempre por fuera de la capa
    rig.hair.rotation.x = Math.max(rig.hair.rotation.x, rig.cape.rotation.x + 0.16);
  }
  if (rig.spinner) {
      rig.spinner.rotation.y = time * 13;
      rig.spinner.rotation.x = Math.sin(time * 9) * 0.5;
    }
    if (rig.halo) rig.halo.rotation.z = time * 3.0;
    return;
  }

  // ==========================================================================
  // 2. IDLE REALISTA Y LOCOMOCIÓN DIFERENCIADA POR HÉROE
  // ==========================================================================
  if (characterId === 'vaelen') {
    if (isMoving) {
      const s = Math.sin(walkPhase);
      const c = Math.cos(walkPhase);
      const bounce = Math.abs(s);
      motionRoot.position.y = baseY - 0.05 + bounce * 0.085;
      motionRoot.position.x = -s * 0.04;
      motionRoot.rotation.z = -s * 0.045;
      if (rig.torso) {
        rig.torso.rotation.x = 0.28 + bounce * 0.04;
        rig.torso.rotation.y = -0.14 - s * 0.18;
        rig.torso.rotation.z = s * 0.04;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.24;
        rig.head.rotation.y = 0.14 + s * 0.12;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = s * 0.8 - 0.12;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -s * 0.8 - 0.12;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.14 + Math.max(0, -c) * 1.04;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.14 + Math.max(0, c) * 1.04;

      if (rig.weaponPivot) {
        rig.weaponPivot.position.set(-0.44, 0.1 + bounce * 0.03, 0.04 + s * 0.06);
        rig.weaponPivot.rotation.set(0.18, -1.48 + s * 0.06, 0.22);
        lockVaelenHandsToScythe(rig, 0.06, null);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = s * 0.68 - 0.16;
        rig.rightArm.rotation.z = 0.18;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.78 - Math.max(0, s) * 0.28;
      if (rig.cape) {
        rig.cape.rotation.x = 0.58 + bounce * 0.24;
        rig.cape.rotation.z = s * 0.1;
      }
    } else {
      const b1 = Math.sin(time * 1.9);
      const b2 = Math.sin(time * 1.9 - 0.55);
      motionRoot.position.y = baseY - 0.04 + b1 * 0.018;
      motionRoot.rotation.y = -0.06;

      if (rig.torso) {
        rig.torso.rotation.x = 0.07 + b1 * 0.022;
        rig.torso.rotation.y = -0.06 + b1 * 0.015;
        rig.torso.rotation.z = -0.02;
      }
      if (rig.head) {
        rig.head.rotation.y = 0.12 + Math.sin(time * 0.85) * 0.05;
        rig.head.rotation.x = -0.04 - b1 * 0.015;
      }
      if (rig.leftLeg) {
        rig.leftLeg.rotation.x = -0.14;
        rig.leftLeg.rotation.z = -0.11;
      }
      if (rig.leftShin) rig.leftShin.rotation.x = 0.18;
      if (rig.rightLeg) {
        rig.rightLeg.rotation.x = 0.14;
        rig.rightLeg.rotation.z = 0.11;
      }
      if (rig.rightShin) rig.rightShin.rotation.x = 0.14;

      if (rig.weaponPivot) {
        rig.weaponPivot.position.set(-0.04, 0.17 + b2 * 0.016, 0.32);
        rig.weaponPivot.rotation.set(0.06, 0.06, 0.32 + b2 * 0.018);
        lockVaelenHandsToScythe(rig, -0.22, 0.24);
      }
      if (rig.cape) {
        rig.cape.rotation.x = 0.18 + Math.sin(time * 1.7) * 0.05;
        rig.cape.rotation.z = Math.sin(time * 1.1) * 0.03;
      }
    }
  } else if (characterId === 'lyra') {
    if (isMoving) {
      const g = Math.sin(walkPhase * 0.72);
      const sw = Math.cos(walkPhase * 0.72);
      motionRoot.position.y = baseY + 0.16 + g * 0.065;
      motionRoot.position.x = sw * 0.035;
      motionRoot.rotation.x = 0.2;
      motionRoot.rotation.z = -sw * 0.05;
      if (rig.torso) {
        rig.torso.rotation.x = 0.06;
        rig.torso.rotation.y = 0.12 + sw * 0.1;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.22;
        rig.head.rotation.y = -0.1 - sw * 0.06;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.24 + g * 0.22;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.36 - g * 0.22;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.3 + Math.max(0, -g) * 0.25;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.36 + Math.max(0, g) * 0.25;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.32 + g * 0.14;
        rig.leftArm.rotation.z = -0.38;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.45;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.24 - g * 0.1;
        rig.rightArm.rotation.z = 0.4;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.58;
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = 0.68;
        rig.weaponPivot.rotation.z = -0.64;
      }
      if (rig.cape) {
        rig.cape.rotation.x = 0.62 + g * 0.12;
        rig.cape.rotation.z = -sw * 0.08;
      }
      if (rig.hair) rig.hair.rotation.x = 0.42 + g * 0.1;
    } else {
      const hv = Math.sin(time * 2.1);
      const sw = Math.sin(time * 1.15);
      motionRoot.position.y = baseY + 0.08 + hv * 0.042;
      motionRoot.rotation.y = 0.16;
      if (rig.torso) {
        rig.torso.rotation.z = sw * 0.04;
        rig.torso.rotation.y = -0.08;
      }
      if (rig.head) {
        rig.head.rotation.y = -0.08 + Math.sin(time * 0.9) * 0.06;
        rig.head.rotation.z = -sw * 0.035;
      }
      if (rig.leftLeg) {
        rig.leftLeg.rotation.x = -0.14;
        rig.leftLeg.rotation.z = -0.06;
      }
      if (rig.leftShin) rig.leftShin.rotation.x = 0.18;
      if (rig.rightLeg) {
        rig.rightLeg.rotation.x = 0.08;
        rig.rightLeg.rotation.z = 0.05;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = 0.06;
        rig.leftArm.rotation.z = -0.22 - hv * 0.03;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.36;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -0.16 + hv * 0.03;
        rig.rightArm.rotation.z = 0.46;
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = -0.92;
        rig.rightForearm.rotation.z = -0.08;
      }
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = 1.04 + hv * 0.025;
        rig.weaponPivot.rotation.z = -0.74;
      }
      if (rig.cape) rig.cape.rotation.x = 0.2 + Math.sin(time * 2.0) * 0.06;
      if (rig.hair) rig.hair.rotation.x = 0.14 + Math.sin(time * 2.3 + 0.5) * 0.05;
    }
  } else if (characterId === 'kael') {
    if (isMoving) {
      const s = Math.sin(walkPhase * 1.12);
      const c = Math.cos(walkPhase * 1.12);
      const bounce = Math.abs(s);
      motionRoot.position.y = baseY - 0.1 + bounce * 0.085;
      motionRoot.position.x = -s * 0.045;
      motionRoot.rotation.z = -s * 0.05;
      if (rig.torso) {
        rig.torso.rotation.x = 0.34 + bounce * 0.05;
        rig.torso.rotation.y = -s * 0.24;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.3;
        rig.head.rotation.y = s * 0.16;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = s * 0.88 - 0.14;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -s * 0.88 - 0.14;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.22 + Math.max(0, -c) * 1.1;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.22 + Math.max(0, c) * 1.1;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.58 - s * 0.38;
        rig.leftArm.rotation.z = -0.18;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -1.05;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.55 + s * 0.32;
        rig.rightArm.rotation.z = 0.24;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.45;
      if (rig.weaponPivot) rig.weaponPivot.rotation.x = 0.35;
      if (rig.cape) {
        rig.cape.rotation.x = 0.68 + bounce * 0.26;
        rig.cape.rotation.z = -s * 0.12;
      }
    } else {
      const p = Math.sin(time * 2.5);
      const p2 = Math.sin(time * 2.5 - 0.7);
      motionRoot.position.y = baseY - 0.07 + p * 0.016;
      motionRoot.rotation.y = 0.24;
      if (rig.torso) {
        rig.torso.rotation.x = 0.14 + p * 0.025;
        rig.torso.rotation.y = 0.16;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.1;
        rig.head.rotation.y = -0.34 + Math.sin(time * 1.4) * 0.09;
      }
      if (rig.leftLeg) {
        rig.leftLeg.rotation.x = -0.24;
        rig.leftLeg.rotation.z = -0.07;
      }
      if (rig.leftShin) rig.leftShin.rotation.x = 0.32;
      if (rig.rightLeg) {
        rig.rightLeg.rotation.x = 0.18;
        rig.rightLeg.rotation.z = 0.07;
      }
      if (rig.rightShin) rig.rightShin.rotation.x = 0.18;

      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.58 + p * 0.035;
        rig.leftArm.rotation.z = -0.22;
      }
      if (rig.leftForearm) {
        rig.leftForearm.rotation.x = -1.22 + p2 * 0.04;
        rig.leftForearm.rotation.z = 0.18;
      }
      if (rig.offhandPivot) {
        rig.offhandPivot.rotation.x = 1.65 + Math.sin(time * 1.8) * 0.08;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.16 - p * 0.025;
        rig.rightArm.rotation.z = 0.2;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.45;
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = 0.28;
        rig.weaponPivot.rotation.z = -0.15;
      }
      if (rig.cape) rig.cape.rotation.x = 0.22 + Math.sin(time * 2.1) * 0.05;
    }
  } else if (isBoss) {
    // Arconte del Solsticio — Animaciones 100% coherentes con la intro y cada patrón de ataque
    const stride = isMoving ? Math.sin(walkPhase * 0.52) : 0;
    const cosStride = isMoving ? Math.cos(walkPhase * 0.52) : 0;
    const heave = Math.sin(time * 2.2);
    const bp = clamp01(bossAnimProgress);

    if (bossAnimKind === 'intro_throne_rise') {
      // Acto 1: Levantamiento biomecánico articulado en 4 fases (Sentado -> Inclinación y empuje -> Impulso -> Erguido)
      // Fase A (0.00..0.36): Sentado en el trono, muslos horizontales, antebrazos apoyados
      // Fase B (0.36..0.56): Inclina el torso hacia adelante, apoya la mano izquierda en el apoyabrazos y retrae pie de impulso
      // Fase C (0.56..0.84): Despega caderas del asiento, extiende rodillas progresivamente con peso monumental
      // Fase D (0.84..1.00): Se yergue por completo, acomoda hombros y asienta el paso al frente del trono
      const leanT = easeInOutCubic((bp - 0.36) / 0.2);
      const liftT = easeInOutCubic((bp - 0.56) / 0.28);
      const settleT = easeOutCubic((bp - 0.84) / 0.16);
      const sit = 1 - liftT;

      // Inclinación biomecánica del torso hacia adelante al empujar para levantarse, luego se endereza
      const forwardPitch = leanT * (1 - settleT) * 0.34;

      // Calibración exacta contra el asiento (y_seat = 1.56, z_front = -3.98):
      // Caderas apoyadas ENCIMA del asiento y rodillas/pantorrillas 100% por delante (CERO clipping)
      motionRoot.position.y = baseY + lerp(-0.16, 0.1, liftT) + heave * 0.02;
      motionRoot.position.z = lerp(-0.08, 0.44, liftT) + settleT * 0.08;
      motionRoot.rotation.x = forwardPitch * 0.35;

      if (rig.torso) {
        rig.torso.rotation.x = lerp(-0.07, 0.03, liftT) + forwardPitch * 0.78 + heave * 0.018;
        rig.torso.rotation.y = Math.sin(leanT * Math.PI) * 0.08 * (1 - settleT);
      }
      if (rig.head) {
        // La mirada se mantiene clavada en el intruso mientras el torso se inclina
        rig.head.rotation.x = lerp(0.14, 0.02, liftT) - forwardPitch * 0.65;
      }

      // Piernas articuladas: sentadas a ~78°, pierna derecha retrocede un poco en Fase B para hacer palanca
      const rightFootPlant = leanT * (1 - settleT) * 0.26;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -1.34 * sit + settleT * 0.04;
      if (rig.leftShin) rig.leftShin.rotation.x = 1.42 * sit;
      if (rig.rightLeg) rig.rightLeg.rotation.x = (-1.34 + rightFootPlant) * sit - settleT * 0.06;
      if (rig.rightShin) rig.rightShin.rotation.x = (1.42 + rightFootPlant * 0.5) * sit;

      // Brazo izquierdo: apoyado sobre el apoyabrazos izquierdo, empuja hacia abajo en Fase B/C y cae natural en Fase D
      if (rig.leftArm) {
        rig.leftArm.rotation.x = lerp(-0.62, -0.14, liftT) + leanT * (1 - liftT) * 0.22;
        rig.leftArm.rotation.z = lerp(-0.48, -0.22, liftT);
      }
      if (rig.leftForearm) {
        rig.leftForearm.rotation.x = lerp(-0.82, -0.22, liftT) + leanT * (1 - liftT) * 0.35;
      }

      // Brazo derecho: apoya el asta del hacha verticalmente junto al apoyabrazos derecho (siempre afuera del cuerpo)
      if (rig.rightArm) {
        rig.rightArm.rotation.x = lerp(-0.48, -0.12, liftT) + leanT * (1 - liftT) * 0.14;
        rig.rightArm.rotation.z = lerp(0.46, 0.32, liftT);
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = lerp(-0.66, -0.18, liftT);
      }
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.set(lerp(0.62, 0.25, liftT), 0.12, lerp(-0.26, -0.24, liftT));
      }
      if (rig.cape) {
        rig.cape.rotation.x = lerp(0.06, 0.24, liftT) + forwardPitch * 0.25 + heave * 0.025;
      }
    } else if (bossAnimKind === 'intro_shoulder_gaze') {
      // Acto 2: Erguido delante del trono mirando al héroe (mantiene z = +0.52 para no volver atrás hacia el asiento)
      const reach = easeInOutCubic(bp);
      motionRoot.position.y = baseY + 0.1 + heave * 0.025;
      motionRoot.position.z = 0.52;
      if (rig.torso) {
        rig.torso.rotation.x = 0.04 + heave * 0.02;
        rig.torso.rotation.y = -0.08 * reach;
      }
      if (rig.head) {
        rig.head.rotation.x = 0.08;
        rig.head.rotation.y = 0.06 * reach;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.14;
        rig.leftArm.rotation.z = -0.22;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.2;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = lerp(-0.12, 0.36, reach);
        rig.rightArm.rotation.z = lerp(0.32, 0.38, reach);
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = lerp(-0.18, -0.08, reach);
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.set(lerp(0.25, 1.35, reach), 0.14, lerp(-0.24, -0.34, reach));
      }
      if (rig.cape) rig.cape.rotation.x = 0.24 + heave * 0.04;
    } else if (bossAnimKind === 'intro_walk_drag') {
      // Acto 3: Paso lento y pesado arrastrando la hoja del hacha por la piedra (fuera del cuerpo, +X/-Z)
      const slowStep = Math.sin(bp * Math.PI * 10);
      const slowCos = Math.cos(bp * Math.PI * 10);
      const dragWeight = easeOutCubic(Math.min(1, bp * 3.0));
      const stepDown = 1 - easeOutCubic(Math.min(1, bp * 4.0));
      motionRoot.position.y = baseY + 0.1 * stepDown + Math.abs(slowStep) * 0.06;
      motionRoot.position.z = 0.52 * stepDown;
      motionRoot.rotation.x = 0.1;
      if (rig.torso) {
        rig.torso.rotation.x = 0.08 + heave * 0.02;
        rig.torso.rotation.y = -0.16 * dragWeight + slowStep * 0.08;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.04;
        rig.head.rotation.y = 0.1 * dragWeight;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = slowStep * 0.36;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -slowStep * 0.36;
      if (rig.leftShin) rig.leftShin.rotation.x = Math.max(0, -slowCos) * 0.42;
      if (rig.rightShin) rig.rightShin.rotation.x = Math.max(0, slowCos) * 0.42;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.18 - slowStep * 0.16;
        rig.leftArm.rotation.z = -0.24;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.26;
      // Brazo derecho abierto hacia afuera (+Z = 0.46) y hacha en diagonal afuera-abajo exponiendo la cara solar a la cámara y raspando el piso
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.28 + slowStep * 0.05;
        rig.rightArm.rotation.z = 0.46;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.14;
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.set(-0.42, 0.32, -2.02);
      }
      if (rig.cape) rig.cape.rotation.x = 0.36 + Math.abs(slowStep) * 0.1;
    } else if (bossAnimKind === 'intro_axe_empower') {
      // Acto 4: Alza el hacha hacia afuera y arriba en postura imperial (0 clipping con el torso) + estallido de poder
      const hoist = easeInOutCubic(Math.min(1, bp / 0.42));
      const surge = bp > 0.4 ? Math.sin(Math.min(1, (bp - 0.4) / 0.38) * Math.PI) : 0;
      motionRoot.position.y = baseY + 0.08 * surge + heave * 0.025;
      motionRoot.rotation.x = lerp(0.1, -0.06, hoist) - 0.07 * surge;
      if (rig.torso) {
        rig.torso.rotation.x = lerp(0.08, -0.08, hoist) - 0.1 * surge;
        rig.torso.rotation.y = lerp(-0.16, 0.18, hoist);
      }
      if (rig.head) rig.head.rotation.x = -0.1 * surge;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.16 * hoist;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.16 * hoist;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = lerp(-0.2, -0.78, hoist) - 0.3 * surge;
        rig.leftArm.rotation.z = lerp(-0.24, -0.52, hoist) - 0.18 * surge;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = lerp(-0.26, -0.46, hoist);
      // Brazo derecho se abre hacia afuera (+Z = 0.62) y arriba (-X = -1.18) con el hacha inclinada afuera (-Z = -0.44)
      if (rig.rightArm) {
        rig.rightArm.rotation.x = lerp(0.28, -1.18, hoist) - 0.36 * surge;
        rig.rightArm.rotation.z = lerp(0.46, 0.62, hoist) + 0.18 * surge;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = lerp(-0.14, -0.32, hoist);
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.set(
          lerp(-0.42, 0.42, hoist) - 0.18 * surge,
          lerp(0.32, 0.18, hoist),
          lerp(-2.02, -0.46, hoist)
        );
      }
      if (rig.cape) rig.cape.rotation.x = 0.35 + 0.62 * surge;
    } else if (bossAnimKind === 'spiral_cast') {
      // Corona del Solsticio: giro solar lanzando ráfagas de orbes con ambos brazos abiertos
      const spin = easeInOutCubic(bp);
      const lift = Math.sin(bp * Math.PI);
      motionRoot.position.y = baseY + 0.12 + lift * 0.22;
      motionRoot.rotation.y = spin * Math.PI * 2;
      motionRoot.rotation.x = -0.08 * lift;
      if (rig.torso) {
        rig.torso.rotation.x = -0.14 * lift;
        rig.torso.rotation.y = 0.25 * lift;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -1.35 * lift - 0.35;
        rig.leftArm.rotation.z = -1.05 * lift - 0.2;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.35;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -0.95 * lift - 0.35;
        rig.rightArm.rotation.z = 1.05 * lift + 0.25;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.45;
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(1.25, 0.3, -0.4);
      if (rig.cape) rig.cape.rotation.x = 0.72 + lift * 0.45;
      if (rig.halo) rig.halo.rotation.z = time * 6.5;
    } else if (bossAnimKind === 'axe_slam') {
      // Juicio del Solsticio: levanta el Hacha colosal sobre la cabeza y la estampa contra el suelo
      let rArmX = -0.42;
      let torsoX = 0.08;
      let weapX = 0.72;
      let yOff = 0;
      if (bp < 0.36) {
        const p = easeOutCubic(bp / 0.36);
        rArmX = lerp(-0.42, -2.75, p);
        torsoX = lerp(0.08, -0.28, p);
        weapX = lerp(0.72, 0.25, p);
        yOff = 0.18 * p;
      } else if (bp < 0.68) {
        const p = easeInOutCubic((bp - 0.36) / 0.32);
        rArmX = lerp(-2.75, -0.12, p);
        torsoX = lerp(-0.28, 0.46, p);
        weapX = lerp(0.25, 1.55, p);
        yOff = lerp(0.18, -0.12, p);
      } else {
        const p = easeOutCubic((bp - 0.68) / 0.32);
        rArmX = lerp(-0.12, -0.42, p);
        torsoX = lerp(0.46, 0.08, p);
        weapX = lerp(1.55, 0.72, p);
        yOff = lerp(-0.12, 0, p);
      }
      motionRoot.position.y = baseY + yOff;
      if (rig.torso) {
        rig.torso.rotation.x = torsoX;
        rig.torso.rotation.y = -0.18 * Math.sin(bp * Math.PI);
      }
      if (rig.head) rig.head.rotation.x = -torsoX * 0.5;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.28;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.26;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = rArmX;
        rig.rightArm.rotation.z = 0.22;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.32;
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(weapX, 0.05, -0.12);
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.85 * Math.sin(bp * Math.PI) - 0.25;
        rig.leftArm.rotation.z = -0.45;
      }
      if (rig.cape) rig.cape.rotation.x = 0.4 + Math.sin(bp * Math.PI) * 0.65;
    } else if (bossAnimKind === 'dash_charge') {
      // Embestida del Eclipse (Carga): postura baja amenazante, cuernos al frente, hacha hacia atrás
      const p = easeOutCubic(bp);
      motionRoot.position.y = baseY - 0.18 * p;
      motionRoot.rotation.x = 0.32 * p;
      if (rig.torso) {
        rig.torso.rotation.x = 0.26 * p;
        rig.torso.rotation.y = -0.42 * p;
      }
      if (rig.head) rig.head.rotation.x = -0.35 * p;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.58 * p;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.72 * p;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.52 * p;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.72 * p;
        rig.rightArm.rotation.z = 0.65 * p;
      }
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(1.25 * p, -0.35 * p, -0.25);
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.85 * p;
        rig.leftArm.rotation.z = -0.25;
      }
      if (rig.cape) rig.cape.rotation.x = 0.95 * p;
    } else if (bossAnimKind === 'dash_run') {
      // Embestida del Eclipse (Carrera): carga imparable inclinado hacia adelante con el Hacha arrastrando
      const rush = Math.sin(time * 22);
      motionRoot.position.y = baseY - 0.1 + Math.abs(rush) * 0.06;
      motionRoot.rotation.x = 0.44;
      if (rig.torso) {
        rig.torso.rotation.x = 0.22;
        rig.torso.rotation.y = -0.32;
      }
      if (rig.head) rig.head.rotation.x = -0.45;
      if (rig.leftLeg) rig.leftLeg.rotation.x = rush * 0.72;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -rush * 0.72;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.85;
        rig.rightArm.rotation.z = 0.75;
      }
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(1.38, -0.25, -0.35);
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.95;
        rig.leftArm.rotation.z = -0.35;
      }
      if (rig.cape) rig.cape.rotation.x = 1.32;
    } else if (bossAnimKind === 'dash_cleave') {
      // Embestida del Eclipse (Tajo final 360°): remate explosivo girando el Hacha horizontalmente
      const spin = easeOutCubic(bp);
      motionRoot.position.y = baseY - 0.06 * (1 - spin);
      motionRoot.rotation.y = spin * Math.PI * 2;
      if (rig.torso) {
        rig.torso.rotation.x = 0.22 * (1 - spin * 0.5);
        rig.torso.rotation.y = 0.45;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.35;
        rig.rightArm.rotation.z = 1.15;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.22;
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(1.48, 0.35, -0.15);
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.45;
        rig.leftArm.rotation.z = -0.85;
      }
      if (rig.cape) rig.cape.rotation.x = 1.15 * (1 - spin * 0.4);
    } else if (bossAnimKind === 'solar_cross') {
      // Cruz del Solsticio: levita con los brazos abiertos en cruz y el Hacha erguida hacia el cielo
      const arc = Math.sin(bp * Math.PI);
      motionRoot.position.y = baseY + 0.62 * arc;
      motionRoot.rotation.x = -0.16 * arc;
      if (rig.torso) {
        rig.torso.rotation.x = -0.18 * arc;
      }
      if (rig.head) rig.head.rotation.x = -0.22 * arc;
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.24 * arc;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.16 * arc;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -2.35 * arc - 0.25;
        rig.rightArm.rotation.z = 0.85 * arc + 0.25;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.25;
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(0.15, 0, -0.18);
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -1.55 * arc - 0.25;
        rig.leftArm.rotation.z = -1.15 * arc - 0.25;
      }
      if (rig.cape) rig.cape.rotation.x = 0.35 + 0.85 * arc;
      if (rig.halo) rig.halo.rotation.z = time * 8.0;
    } else {
      // Marcha pesada de coloso del Solsticio
      motionRoot.position.y = baseY + Math.abs(stride) * 0.075 + heave * 0.025;
      motionRoot.rotation.x = 0.06;
      motionRoot.rotation.z = -stride * 0.04;
      if (rig.torso) {
        rig.torso.rotation.x = 0.08 + heave * 0.03;
        rig.torso.rotation.y = -0.14 + stride * 0.14;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.06 - heave * 0.02;
        rig.head.rotation.y = 0.14 - stride * 0.1;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = stride * 0.44;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -stride * 0.44;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.12 + Math.max(0, -cosStride) * 0.52;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.12 + Math.max(0, cosStride) * 0.52;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -0.42 + stride * 0.18 + heave * 0.06;
        rig.rightArm.rotation.z = 0.34;
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = -0.64;
      }
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.set(0.72, 0.12, -0.26);
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.48 - stride * 0.16;
        rig.leftArm.rotation.z = -0.32;
      }
      if (rig.leftForearm) {
        rig.leftForearm.rotation.x = -0.78 + heave * 0.08;
      }
      if (rig.cape) {
        rig.cape.rotation.x = 0.24 + Math.abs(stride) * 0.18 + Math.sin(time * 2.6) * 0.06;
      }
    }
  } else {
    if (isFloating) {
      motionRoot.position.y = baseY + 0.24 + Math.sin(time * 4.5 + walkPhase) * 0.14;
      motionRoot.rotation.x = 0.1;
    } else if (isMoving) {
      const stride = Math.sin(walkPhase);
      motionRoot.position.y = baseY + Math.abs(stride) * 0.11;
      motionRoot.rotation.x = 0.08;
      if (rig.leftLeg) rig.leftLeg.rotation.x = stride * 0.68;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -stride * 0.68;
      if (rig.leftArm) rig.leftArm.rotation.x = -stride * 0.45;
      if (rig.rightArm) rig.rightArm.rotation.x = stride * 0.35;
      if (rig.cape) rig.cape.rotation.x = 0.26 + Math.abs(stride) * 0.2;
    } else {
      motionRoot.position.y = baseY + Math.sin(time * 2.5) * 0.025;
      if (rig.cape) rig.cape.rotation.x = 0.1 + Math.sin(time * 2.1) * 0.04;
    }
    if (rig.weaponPivot && rig.torso) {
      rig.weaponPivot.position.set(-0.42, 0.14, 0.1);
      rig.weaponPivot.rotation.set(0.12, -1.35, 0.24);
      lockVaelenHandsToScythe(rig, 0.05, null);
    }
  }

  // ==========================================================================
  // 3. TORBELLINO 360° Y ATAQUES REALISTAS CON ARMA EN MANO
  // ==========================================================================
  if (spinProgress > 0) {
    const t = clamp01(1 - spinProgress);
    const spinEase = easeInOutCubic(t);
    motionRoot.position.y = baseY - 0.08;
    motionRoot.rotation.y = spinEase * Math.PI * 2;
    if (rig.torso) {
      rig.torso.rotation.x = 0.22;
      rig.torso.rotation.y = 0.25;
    }
    if (characterId === 'vaelen' && rig.weaponPivot) {
      rig.weaponPivot.position.set(-0.18, 0.22, 0.36);
      rig.weaponPivot.rotation.set(-1.45, 0.35, 0.0);
      lockVaelenHandsToScythe(rig, -0.2, 0.28);
    } else {
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.25;
        rig.rightArm.rotation.z = 0.95;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.22;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.4;
        rig.leftArm.rotation.z = -0.78;
      }
    }
    if (rig.cape) rig.cape.rotation.x = 0.92;
  } else if (attackProgress > 0) {
    const t = clamp01(1 - attackProgress);

    if (characterId === 'vaelen') {
      let torsoY = -0.06;
      let torsoX = 0.07;
      let wx = -0.04;
      let wy = 0.17;
      let wz = 0.32;
      let rx = 0.06;
      let ry = 0.06;
      let rz = 0.32;
      let lunge = 0;

      if (t < 0.3) {
        const p = easeOutCubic(t / 0.3);
        torsoY = lerp(-0.06, -0.98, p);
        torsoX = lerp(0.07, -0.04, p);
        wx = lerp(-0.04, -0.2, p);
        wy = lerp(0.17, 0.25, p);
        wz = lerp(0.32, 0.2, p);
        rx = lerp(0.06, -1.45, p);
        ry = lerp(0.06, -0.95, p);
        rz = lerp(0.32, 0.04, p);
        lunge = -0.06 * p;
      } else if (t < 0.62) {
        const p = easeInOutCubic((t - 0.3) / 0.32);
        const whip = easeInOutCubic(clamp01((p - 0.08) / 0.92));
        torsoY = lerp(-0.98, 1.08, p);
        torsoX = lerp(-0.04, 0.25, p);
        wx = lerp(-0.2, 0.14, p);
        wy = lerp(0.25, 0.22, p);
        wz = 0.24 + Math.sin(p * Math.PI) * 0.16;
        rx = -1.48;
        ry = lerp(-0.95, 1.22, whip);
        rz = lerp(0.04, -0.1, p);
        lunge = 0.11 * Math.sin(p * Math.PI);
      } else {
        const p = easeOutCubic((t - 0.62) / 0.38);
        torsoY = lerp(1.08, -0.06, p);
        torsoX = lerp(0.25, 0.07, p);
        wx = lerp(0.14, -0.04, p);
        wy = lerp(0.22, 0.17, p);
        wz = lerp(0.24, 0.32, p);
        rx = lerp(-1.48, 0.06, p);
        ry = lerp(1.22, 0.06, p);
        rz = lerp(-0.1, 0.32, p);
        lunge = 0.03 * (1 - p);
      }

      motionRoot.position.y = baseY - 0.07 - Math.max(0, lunge) * 0.55;
      motionRoot.position.z = lunge;
      motionRoot.rotation.y = -0.06;
      if (rig.torso) {
        rig.torso.rotation.y = torsoY;
        rig.torso.rotation.x = torsoX;
      }
      if (rig.head) {
        rig.head.rotation.y = -torsoY * 0.72;
        rig.head.rotation.x = -torsoX * 0.45;
      }
      if (rig.leftLeg) {
        rig.leftLeg.rotation.x = -0.34 - lunge * 1.8;
        rig.leftLeg.rotation.z = -0.1;
      }
      if (rig.leftShin) rig.leftShin.rotation.x = 0.38 + Math.max(0, lunge) * 1.5;
      if (rig.rightLeg) {
        rig.rightLeg.rotation.x = 0.32;
        rig.rightLeg.rotation.z = 0.1;
      }
      if (rig.weaponPivot) {
        rig.weaponPivot.position.set(wx, wy, wz);
        rig.weaponPivot.rotation.set(rx, ry, rz);
        lockVaelenHandsToScythe(rig, -0.21, 0.22);
      }
      if (rig.cape) {
        rig.cape.rotation.x = 0.34 + Math.sin(t * Math.PI) * 0.62;
        rig.cape.rotation.z = -torsoY * 0.26;
      }

      if (showWeaponVfx && rig.slashTrail && t >= 0.32 && t <= 0.72) {
        const sp = (t - 0.32) / 0.4;
        rig.slashTrail.visible = true;
        rig.slashTrail.rotation.z = lerp(-1.1, 1.35, easeOutCubic(sp));
        const sc = 0.86 + 0.3 * Math.sin(sp * Math.PI);
        rig.slashTrail.scale.set(sc, sc, 1);
        (rig.slashTrail.material as THREE.MeshBasicMaterial).opacity = Math.sin(sp * Math.PI) * 0.75;
      }
    } else if (characterId === 'lyra') {
      let lift = 0;
      let torsoY = -0.08;
      let torsoX = 0;
      let rArmX = -0.16;
      let rArmZ = 0.34;
      let rForeX = -0.95;
      let lArmX = 0.06;
      let lArmZ = -0.22;
      let weapX = 1.02;

      if (t < 0.28) {
        const p = easeOutCubic(t / 0.28);
        lift = 0.14 * p;
        torsoY = lerp(-0.08, -0.58, p);
        torsoX = lerp(0, -0.14, p);
        rArmX = lerp(-0.16, -0.82, p);
        rArmZ = lerp(0.34, 0.78, p);
        rForeX = lerp(-0.95, -1.18, p);
        lArmX = lerp(0.06, -0.95, p);
        lArmZ = lerp(-0.22, 0.32, p);
        weapX = lerp(1.02, 0.58, p);
      } else if (t < 0.58) {
        const p = easeInOutCubic((t - 0.28) / 0.3);
        lift = 0.14 + 0.06 * Math.sin(p * Math.PI);
        torsoY = lerp(-0.58, 0.48, p);
        torsoX = lerp(-0.14, 0.24, p);
        rArmX = lerp(-0.82, -1.62, p);
        rArmZ = lerp(0.78, 0.08, p);
        rForeX = lerp(-1.18, -0.18, p);
        lArmX = lerp(-0.95, -0.3, p);
        lArmZ = lerp(0.32, -0.95, p);
        weapX = lerp(0.58, 1.65, p);
      } else {
        const p = easeOutCubic((t - 0.58) / 0.42);
        lift = 0.14 * (1 - p);
        torsoY = lerp(0.48, -0.08, p);
        torsoX = lerp(0.24, 0, p);
        rArmX = lerp(-1.62, -0.16, p);
        rArmZ = lerp(0.08, 0.34, p);
        rForeX = lerp(-0.18, -0.95, p);
        lArmX = lerp(-0.3, 0.06, p);
        lArmZ = lerp(-0.95, -0.22, p);
        weapX = lerp(1.65, 1.02, p);
      }

      motionRoot.position.y = baseY + 0.08 + lift;
      if (rig.torso) {
        rig.torso.rotation.y = torsoY;
        rig.torso.rotation.x = torsoX;
      }
      if (rig.head) rig.head.rotation.y = -torsoY * 0.65;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = rArmX;
        rig.rightArm.rotation.z = rArmZ;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = rForeX;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = lArmX;
        rig.leftArm.rotation.z = lArmZ;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.35;
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = weapX;
        rig.weaponPivot.rotation.z = -0.15;
      }
      if (rig.cape) rig.cape.rotation.x = 0.26 + Math.sin(t * Math.PI) * 0.55;
      if (rig.hair) rig.hair.rotation.x = 0.18 + Math.sin(t * Math.PI) * 0.42;

      if (showWeaponVfx && rig.castPulse && t >= 0.42 && t <= 0.82) {
        const cp = (t - 0.42) / 0.4;
        rig.castPulse.visible = true;
        rig.castPulse.position.set(0.18, 1.32, 0.95 + cp * 0.85);
        const sc = 0.65 + cp * 1.9;
        rig.castPulse.scale.set(sc, sc, 1);
        (rig.castPulse.material as THREE.MeshBasicMaterial).opacity = (1 - cp) * 0.85;
      }
    } else if (characterId === 'kael') {
      let torsoY = 0.16;
      let torsoX = 0.14;
      let lArmX = -0.58;
      let lArmZ = -0.22;
      let lForeX = -1.22;
      let rArmX = 0.16;
      let rArmZ = 0.2;
      let rForeX = -0.45;
      let stepZ = 0;

      if (t < 0.28) {
        const p = easeOutCubic(t / 0.28);
        torsoY = lerp(0.16, 0.92, p);
        torsoX = lerp(0.14, -0.06, p);
        lArmX = lerp(-0.58, -2.65, p);
        lArmZ = lerp(-0.22, -0.42, p);
        lForeX = lerp(-1.22, -1.05, p);
        rArmX = lerp(0.16, -0.82, p);
        rArmZ = lerp(0.2, 0.32, p);
        rForeX = lerp(-0.45, -0.45, p);
        stepZ = -0.04 * p;
      } else if (t < 0.54) {
        const p = easeInOutCubic((t - 0.28) / 0.26);
        torsoY = lerp(0.92, -0.78, p);
        torsoX = lerp(-0.06, 0.34, p);
        lArmX = lerp(-2.65, -0.42, p);
        lArmZ = lerp(-0.42, 0.12, p);
        lForeX = lerp(-1.05, -0.1, p);
        rArmX = lerp(-0.82, 0.52, p);
        rArmZ = lerp(0.32, 0.42, p);
        rForeX = lerp(-0.45, -0.62, p);
        stepZ = 0.1 * Math.sin(p * Math.PI);
      } else if (t < 0.78) {
        const p = easeInOutCubic((t - 0.54) / 0.24);
        torsoY = lerp(-0.78, 0.08, p);
        torsoX = lerp(0.34, 0.22, p);
        lArmX = lerp(-0.42, -0.15, p);
        lArmZ = lerp(0.12, 0.34, p);
        lForeX = lerp(-0.1, -0.92, p);
        rArmX = lerp(0.52, 0.24, p);
        rArmZ = lerp(0.42, 0.24, p);
        rForeX = lerp(-0.62, -0.5, p);
      } else {
        const p = easeOutCubic((t - 0.78) / 0.22);
        torsoY = lerp(0.08, 0.16, p);
        torsoX = lerp(0.22, 0.14, p);
        lArmX = lerp(-0.15, -0.58, p);
        lArmZ = lerp(0.34, -0.22, p);
        lForeX = lerp(-0.92, -1.22, p);
        rArmX = lerp(0.24, 0.16, p);
        rArmZ = lerp(0.24, 0.2, p);
        rForeX = lerp(-0.5, -0.45, p);
      }

      if (rig.offhandPivot) {
        rig.offhandPivot.visible = t < 0.4 || t >= 0.76;
        rig.offhandPivot.rotation.x = 1.45;
      }

      motionRoot.position.y = baseY - 0.09 - Math.max(0, stepZ) * 0.45;
      motionRoot.position.z = stepZ;
      motionRoot.rotation.y = 0.18;
      if (rig.torso) {
        rig.torso.rotation.y = torsoY;
        rig.torso.rotation.x = torsoX;
      }
      if (rig.head) rig.head.rotation.y = -torsoY * 0.65 - 0.18;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.32 - stepZ * 1.6;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.4 + Math.max(0, stepZ) * 1.4;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.28;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = lArmX;
        rig.leftArm.rotation.z = lArmZ;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = lForeX;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = rArmX;
        rig.rightArm.rotation.z = rArmZ;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = rForeX;
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = 0.28;
        rig.weaponPivot.rotation.z = -0.15;
      }
      if (rig.cape) rig.cape.rotation.x = 0.35 + Math.sin(t * Math.PI) * 0.65;

      if (showWeaponVfx && rig.thrownBottle && t >= 0.4 && t <= 0.88) {
        const bp = (t - 0.4) / 0.48;
        rig.thrownBottle.visible = true;
        const bx = -0.26 + bp * 0.32;
        const by = 1.45 + Math.sin(bp * Math.PI) * 0.55 - bp * bp * 1.25;
        const bz = 0.35 + bp * 1.75;
        rig.thrownBottle.position.set(bx, Math.max(0.12, by), bz);
        rig.thrownBottle.rotation.set(bp * Math.PI * 4.5, bp * 2.2, bp * 3.1);
      }
      if (showWeaponVfx && rig.thrownSplash && t >= 0.84) {
        const sp = clamp01((t - 0.84) / 0.16);
        rig.thrownSplash.visible = true;
        rig.thrownSplash.position.set(0.06, 0.12, 2.05);
        const sc = 0.6 + sp * 2.1;
        rig.thrownSplash.scale.set(sc, sc, 1);
        (rig.thrownSplash.material as THREE.MeshBasicMaterial).opacity = (1 - sp) * 0.9;
      }
    } else {
      const ease = easeOutCubic(t);
      motionRoot.rotation.y = -0.75 + ease * 1.65;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.25 * Math.sin(t * Math.PI);
        rig.rightArm.rotation.z = 0.35 + Math.sin(t * Math.PI) * 0.85;
      }
    }
  }

  if (rig.hair && rig.cape) {
    // Evitar clipping: el cabello cae siempre por fuera de la capa
    rig.hair.rotation.x = Math.max(rig.hair.rotation.x, rig.cape.rotation.x + 0.16);
  }
  if (rig.spinner) {
    const speedBoost = attackProgress > 0 ? 8.5 : 2.8;
    rig.spinner.rotation.y = time * speedBoost;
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
