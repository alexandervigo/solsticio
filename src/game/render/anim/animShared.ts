import * as THREE from 'three';
import type { BossAnimKind } from '../../core/entities';
import type { CharacterId } from '../../types';
import type { ExternalSkinnedBone, Rig3D } from '../materials3d';

export interface AnimateRigOptions {
  time: number;
  walkPhase: number;
  isMoving: boolean;
  attackProgress: number;
  attackAnimKind?: 'normal' | 'down' | 'up' | 'dash_horizontal';
  attackComboStep?: number;
  spinProgress?: number;
  dodgeProgress?: number;
  ultProgress?: number;
  ultReady?: boolean;
  voidBladeActive?: boolean;
  voltBodyActive?: boolean;
  moveForwardDot?: number;
  moveRightDot?: number;
  speedRatio?: number;
  targetDist?: number;
  hitDirLocalX?: number;
  hitDirLocalZ?: number;
  rootYaw?: number;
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

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

export function resetJoint(obj?: THREE.Object3D): void {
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
const _extEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _extQDelta = new THREE.Quaternion();

/** Aplica una rotación delta en espacio del personaje (+X pitch, +Y yaw, +Z roll) sobre un hueso skinned (0 GC) */
export function applySkinnedDelta(
  slot: ExternalSkinnedBone | undefined,
  rx: number,
  ry: number,
  rz: number
): void {
  if (!slot) return;
  if (rx === 0 && ry === 0 && rz === 0) {
    slot.bone.quaternion.copy(slot.restLocalQuat);
    return;
  }
  _extEuler.set(rx, ry, rz, 'YXZ');
  _extQDelta.setFromEuler(_extEuler);
  slot.bone.quaternion
    .copy(slot.parentRestWorldQuatInv)
    .multiply(_extQDelta)
    .multiply(slot.parentRestWorldQuat)
    .multiply(slot.restLocalQuat);
}

export function resetSkinnedPose(rig: Rig3D): void {
  const sp = rig.skinnedPose;
  if (!sp) return;
  sp.hips?.bone.quaternion.copy(sp.hips.restLocalQuat);
  sp.spine?.bone.quaternion.copy(sp.spine.restLocalQuat);
  sp.chest?.bone.quaternion.copy(sp.chest.restLocalQuat);
  sp.upperChest?.bone.quaternion.copy(sp.upperChest.restLocalQuat);
  sp.head?.bone.quaternion.copy(sp.head.restLocalQuat);
  sp.leftShoulder?.bone.quaternion.copy(sp.leftShoulder.restLocalQuat);
  sp.leftArm?.bone.quaternion.copy(sp.leftArm.restLocalQuat);
  sp.leftForearm?.bone.quaternion.copy(sp.leftForearm.restLocalQuat);
  sp.leftHand?.bone.quaternion.copy(sp.leftHand.restLocalQuat);
  sp.rightShoulder?.bone.quaternion.copy(sp.rightShoulder.restLocalQuat);
  sp.rightArm?.bone.quaternion.copy(sp.rightArm.restLocalQuat);
  sp.rightForearm?.bone.quaternion.copy(sp.rightForearm.restLocalQuat);
  sp.rightHand?.bone.quaternion.copy(sp.rightHand.restLocalQuat);
  sp.leftThigh?.bone.quaternion.copy(sp.leftThigh.restLocalQuat);
  sp.leftShin?.bone.quaternion.copy(sp.leftShin.restLocalQuat);
  sp.rightThigh?.bone.quaternion.copy(sp.rightThigh.restLocalQuat);
  sp.rightShin?.bone.quaternion.copy(sp.rightShin.restLocalQuat);
}

export function solveArmIK(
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

export function lockVaelenHandsToScythe(rig: Rig3D, gripAX: number, gripBX: number | null): void {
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
