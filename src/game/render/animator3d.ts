import * as THREE from 'three';
import type { BossAnimKind } from '../core/entities';
import type { CharacterId } from '../types';
import type { ExternalSkinnedBone, Rig3D } from './materials3d';
import {
  applyHangTimeCurve,
  applyMotionCraftPostPass,
  computeGait,
  computeMotionWarpFactor,
  GAIT_SCRATCH,
  kineticLag,
} from './motionCraft3d';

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
const _tsukiMatA = new THREE.Matrix4();
const _tsukiMatB = new THREE.Matrix4();
const _tsukiPommel = new THREE.Vector3();
const _tsukiPoleL = new THREE.Vector3();
const _qOrigArm = new THREE.Quaternion();
const _qOrigFore = new THREE.Quaternion();
const _extEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _extQDelta = new THREE.Quaternion();

/** Aplica una rotación delta en espacio del personaje (+X pitch, +Y yaw, +Z roll) sobre un hueso skinned (0 GC) */
function applySkinnedDelta(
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

function resetSkinnedPose(rig: Rig3D): void {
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

/**
 * Animador esquelético procedural 0 GC para el modelo AAA `.glb` de Jayce (UniRig 56 huesos).
 * Maneja postura heroica ateniense, carrera biomecánica, vuelo relámpago en dash,
 * combo acrobático de lanza en 3 fases y ultimate EXCELSIOR.
 */
function animateExternalSkinnedJayce(
  rig: Rig3D,
  motionRoot: THREE.Object3D,
  baseY: number,
  opts: AnimateRigOptions
): void {
  const sp = rig.skinnedPose;
  if (!sp) return;
  resetSkinnedPose(rig);
  if (rig.weaponPivot) {
    rig.weaponPivot.position.set(0, 0, 0);
    rig.weaponPivot.rotation.set(0, 0, 0);
  }

  const {
    time,
    walkPhase,
    isMoving,
    attackProgress,
    attackAnimKind = 'normal',
    attackComboStep = 0,
    dodgeProgress = 0,
    ultProgress = 0,
    voltBodyActive = false,
  } = opts;

  const isEnergized = voltBodyActive || dodgeProgress > 0 || ultProgress > 0;

  // Anclar SIEMPRE `weaponPivot` en (0, 0, 0) dentro de `weaponMount` (centro exacto de la palma derecha)
  if (rig.weaponPivot) {
    rig.weaponPivot.position.set(0, 0, 0);
  }

  if (rig.bladeAuraMat) {
    rig.bladeAuraMat.emissive.setHex(0x4ca8ff);
    rig.bladeAuraMat.emissiveIntensity = isEnergized
      ? 2.7 + Math.sin(time * 36) * 0.55
      : 1.35 + Math.sin(time * 8) * 0.2;
    rig.bladeAuraMat.opacity = isEnergized ? 0.96 : 0.45;
  }
  if (rig.voltAuraNodes) {
    const snapTick = Math.floor(time * 20);
    for (let i = 0; i < rig.voltAuraNodes.length; i++) {
      const node = rig.voltAuraNodes[i];
      if (!isEnergized) {
        node.visible = false;
        continue;
      }
      const hash = Math.sin(snapTick * 12.9898 + i * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      node.visible = frac > 0.25;
      if (node.visible) {
        node.rotation.y = frac * 6.283 + i * 1.1;
        node.rotation.z = (frac - 0.5) * 0.5;
        const s = 0.88 + frac * 0.42;
        node.scale.set(s, 0.92 + frac * 0.22, s);
      }
    }
  }

  // 0. ULTIMATE — EXCELSIOR (ascensión eléctrica con lanza al cielo -> descarga fulminante)
  if (ultProgress > 0 && ultProgress < 0.64) {
    const charge = Math.min(1, ultProgress / 0.36);
    const slam = ultProgress > 0.36 ? Math.min(1, (ultProgress - 0.36) / 0.12) : 0;
    const recover = ultProgress > 0.48 ? Math.min(1, (ultProgress - 0.48) / 0.16) : 0;
    const hold = 1 - recover * recover;

    motionRoot.position.y = baseY + 0.72 * Math.sin(charge * Math.PI * 0.5) * (1 - slam * 0.55) * hold;
    applySkinnedDelta(sp.chest, (-0.18 * charge + 0.36 * slam) * hold, (-0.28 * charge + 0.52 * slam) * hold, 0);
    applySkinnedDelta(sp.head, (-0.22 * charge + 0.14 * slam) * hold, 0, 0);
    // Brazo derecho eleva la lanza al cielo y descarga hacia abajo
    applySkinnedDelta(sp.rightArm, (-2.35 * charge + 1.95 * slam) * hold, 0, (-0.25 * charge + 0.12 * slam) * hold);
    applySkinnedDelta(sp.rightForearm, (-0.25 * charge + 0.1 * slam) * hold, 0, 0);
    applySkinnedDelta(sp.leftArm, (-0.65 * charge + 0.3 * slam) * hold, 0, (0.35 * charge - 0.15 * slam) * hold);
    applySkinnedDelta(sp.leftForearm, -0.45 * charge * hold, 0, 0);
    applySkinnedDelta(sp.leftThigh, 0.25 * charge * hold, 0, 0);
    applySkinnedDelta(sp.leftShin, 0.42 * charge * hold, 0, 0);
    applySkinnedDelta(sp.rightThigh, -0.18 * charge * hold, 0, 0);
    applySkinnedDelta(sp.rightShin, 0.28 * charge * hold, 0, 0);
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = (0.18 * charge + 1.15 * slam) * hold;
    }
    return;
  }

  // 1. DASH RELÁMPAGO — Vuelo horizontal propulsado con la lanza al frente
  if (dodgeProgress > 0) {
    const t = clamp01(1 - dodgeProgress);
    const flight = Math.sin(t * Math.PI);
    const bodyPitch = easeOutCubic(Math.min(1, t / 0.18)) * (1 - clamp01((t - 0.78) / 0.22));

    motionRoot.position.y = baseY + 0.44 * flight;
    motionRoot.rotation.x = 1.18 * bodyPitch;
    motionRoot.rotation.z = -0.14 * bodyPitch;

    applySkinnedDelta(sp.chest, -0.16 * bodyPitch, 0.24 * bodyPitch, 0);
    applySkinnedDelta(sp.head, -0.78 * bodyPitch, -0.16 * bodyPitch, 0);
    // Brazo derecho extendido hacia arriba del cuerpo (= directo hacia adelante en vuelo horizontal!)
    applySkinnedDelta(sp.rightArm, -2.55 * bodyPitch, 0, 0.24 * bodyPitch);
    applySkinnedDelta(sp.rightForearm, -0.12 * bodyPitch, 0, 0);
    // Brazo izquierdo barrido atrás para perfil aerodinámico
    applySkinnedDelta(sp.leftArm, 0.85 * bodyPitch, 0, -0.12 * bodyPitch);
    applySkinnedDelta(sp.leftForearm, -0.25 * bodyPitch, 0, 0);
    applySkinnedDelta(sp.leftThigh, 0.34 * bodyPitch, 0, 0);
    applySkinnedDelta(sp.leftShin, 0.28 * bodyPitch, 0, 0);
    applySkinnedDelta(sp.rightThigh, 0.14 * bodyPitch, 0, 0);
    applySkinnedDelta(sp.rightShin, 0.18 * bodyPitch, 0, 0);
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = 0.08 * bodyPitch;
      rig.weaponPivot.position.y = 0.08 * bodyPitch;
    }
    return;
  }

  // Base de piernas en carrera o postura firme
  const stride = isMoving ? Math.sin(walkPhase) : 0;
  const bounce = isMoving ? Math.abs(Math.cos(walkPhase)) : 0;

  if (isMoving) {
    motionRoot.position.y = baseY + bounce * 0.07;
    applySkinnedDelta(sp.hips, 0.08, -stride * 0.12, 0);
    applySkinnedDelta(sp.leftThigh, -stride * 0.62, 0, 0);
    applySkinnedDelta(sp.leftShin, Math.max(0, stride) * 0.68 + 0.14, 0, 0);
    applySkinnedDelta(sp.rightThigh, stride * 0.62, 0, 0);
    applySkinnedDelta(sp.rightShin, Math.max(0, -stride) * 0.68 + 0.14, 0, 0);
  } else {
    motionRoot.position.y = baseY + Math.sin(time * 2.1) * 0.012;
    applySkinnedDelta(sp.hips, 0, -0.06, 0);
    applySkinnedDelta(sp.leftThigh, 0.04, 0.06, 0.04);
    applySkinnedDelta(sp.leftShin, 0.04, 0, 0);
    applySkinnedDelta(sp.rightThigh, -0.04, -0.05, -0.04);
    applySkinnedDelta(sp.rightShin, 0.04, 0, 0);
  }

  // 2. COMBO DE LANZA EN 3 TIEMPOS (0: Estocada profunda | 1: Giro acrobático 360° | 2: Swing horizontal 180°)
  if (attackProgress > 0) {
    const t = clamp01(1 - attackProgress);
    const step = attackAnimKind === 'dash_horizontal' ? 2 : attackComboStep % 3;

    if (step === 0) {
      // ESTOCADA PROFUNDA CON DESPLAZAMIENTO DE LANZA
      let coil = 0;
      let thrust = 0;
      if (t < 0.24) {
        coil = easeOutCubic(t / 0.24);
      } else if (t < 0.66) {
        const p = easeOutCubic((t - 0.24) / 0.42);
        coil = 1 - p;
        thrust = p;
      } else {
        thrust = 1 - easeInOutCubic((t - 0.66) / 0.34);
      }

      applySkinnedDelta(sp.chest, 0.1 + 0.22 * thrust - 0.1 * coil, 0.42 * coil - 0.48 * thrust, 0);
      applySkinnedDelta(sp.head, -0.08 * thrust, -0.25 * coil + 0.28 * thrust, 0);
      applySkinnedDelta(sp.rightArm, 0.35 * coil - 1.38 * thrust, 0, 0.26 - 0.14 * thrust);
      applySkinnedDelta(sp.rightForearm, -1.15 * coil - 0.12 * thrust, 0, 0);
      applySkinnedDelta(sp.leftArm, -0.45 * coil + 0.48 * thrust, 0, -0.26 + 0.14 * thrust);
      applySkinnedDelta(sp.leftForearm, -0.42, 0, 0);
      if (rig.weaponPivot) {
        // Inclinar la lanza horizontalmente al frente deslizándola solo dentro de la empuñadura de cuero (±0.15 m)
        rig.weaponPivot.rotation.x = 0.35 + 1.18 * thrust;
        rig.weaponPivot.position.y = 0.15 * thrust - 0.1 * coil;
      }
      return;
    }

    if (step === 1) {
      // GIRO ACROBÁTICO DE LANZA 360° EN LA MANO
      const raise = t < 0.18 ? easeOutCubic(t / 0.18) : t > 0.82 ? 1 - easeOutCubic((t - 0.82) / 0.18) : 1;
      const spinT = clamp01((t - 0.1) / 0.78);
      const spinAngle = easeInOutCubic(spinT) * Math.PI * 2.0;

      applySkinnedDelta(sp.chest, 0.08 * raise, Math.sin(spinT * Math.PI) * 0.45, 0);
      applySkinnedDelta(sp.head, -0.05 * raise, -Math.sin(spinT * Math.PI) * 0.22, 0);
      applySkinnedDelta(sp.rightArm, -1.12 * raise, 0, -0.25 * raise);
      applySkinnedDelta(sp.rightForearm, -0.28 * raise, 0, 0);
      applySkinnedDelta(sp.leftArm, -0.35 * raise, 0, -0.18 * raise);
      applySkinnedDelta(sp.leftForearm, -0.4 * raise, 0, 0);
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = 0.65 * raise + spinAngle;
        rig.weaponPivot.rotation.z = -0.16 * raise;
      }
      return;
    }

    // SWING HORIZONTAL AMPLIO DE 180°
    let wind = 0;
    let slash = 0;
    if (t < 0.22) {
      wind = easeOutCubic(t / 0.22);
    } else if (t < 0.66) {
      const p = easeOutCubic((t - 0.22) / 0.44);
      wind = 1 - p;
      slash = p;
    } else {
      slash = 1 - easeInOutCubic((t - 0.66) / 0.34);
    }

    const yaw = -0.95 * wind + 1.05 * slash;
    applySkinnedDelta(sp.chest, 0.14, yaw, 0);
    applySkinnedDelta(sp.head, -0.06, -yaw * 0.55, 0);
    applySkinnedDelta(sp.rightArm, -1.25 * (wind + slash), -0.5 * wind + 0.85 * slash, -0.58 * wind + 0.35 * slash);
    applySkinnedDelta(sp.rightForearm, -0.24, 0, 0);
    applySkinnedDelta(sp.leftArm, 0.35 * slash - 0.2 * wind, 0, -0.22);
    applySkinnedDelta(sp.leftForearm, -0.38, 0, 0);
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = 1.48;
      rig.weaponPivot.rotation.z = -0.32 * wind + 0.55 * slash;
    }
    return;
  }

  // 3. CARRERA O POSTURA HEROICA ATENIENSE (IDLE / VICTORIA)
  if (isMoving) {
    applySkinnedDelta(sp.chest, 0.16, stride * 0.18, 0);
    applySkinnedDelta(sp.head, -0.1, -stride * 0.12, 0);
    // Brazo izquierdo contrabalancea carrera (baja desde A-pose con -rz)
    applySkinnedDelta(sp.leftArm, stride * 0.55, 0, -0.32);
    applySkinnedDelta(sp.leftForearm, -0.52 - Math.max(0, -stride) * 0.28, 0, 0);
    // Brazo derecho porta la lanza inclinada lista para embestir (baja desde A-pose con +rz)
    applySkinnedDelta(sp.rightArm, 0.22 - stride * 0.22, 0, 0.28);
    applySkinnedDelta(sp.rightForearm, -0.68, 0, 0);
    if (rig.weaponPivot) {
      // Lanza inclinada hacia adelante en diagonal combativa
      rig.weaponPivot.rotation.x = 0.92;
      rig.weaponPivot.rotation.z = 0.08;
    }
  } else {
    // Postura imperial ateniense fiel al arte oficial y escena de victoria
    const breath = Math.sin(time * 2.1);
    applySkinnedDelta(sp.chest, -0.02 + breath * 0.015, 0.08, 0);
    applySkinnedDelta(sp.head, -0.03 - breath * 0.012, -0.06 + Math.sin(time * 0.75) * 0.035, 0);
    // Brazo izquierdo (lado hombrera +X): relajado abajo con clavícula natural (sin pellizco)
    applySkinnedDelta(sp.leftShoulder, 0.02, 0, -0.06);
    applySkinnedDelta(sp.leftArm, 0.05 + breath * 0.015, 0, -0.32);
    applySkinnedDelta(sp.leftForearm, -0.18, 0, 0);
    // Brazo derecho (lado lanza -X): clavícula y brazo en postura imperial firme sujetando el asta
    applySkinnedDelta(sp.rightShoulder, -0.06, 0, 0.06);
    applySkinnedDelta(sp.rightArm, -0.22 + breath * 0.012, 0, 0.14);
    applySkinnedDelta(sp.rightForearm, -0.58, 0, 0);
    if (rig.weaponPivot) {
      // Compensar el ángulo del brazo/antebrazo para que la lanza quede erguida verticalmente en el puño
      rig.weaponPivot.rotation.x = 0.84;
      rig.weaponPivot.rotation.z = -0.16;
      rig.weaponPivot.position.set(0.0, -0.04, 0.01);
    }
  }
}

/** Mezcla suavemente la mano izquierda de Tsuki sobre el pomo (tsuka) de la katana mediante IK de 2 huesos (0 GC) */
function blendTsukiLeftHandToTsuka(rig: Rig3D, weight: number): void {
  if (weight <= 0.005 || !rig.rightArm || !rig.rightForearm || !rig.weaponPivot || !rig.leftArm || !rig.leftForearm) {
    return;
  }
  _qOrigArm.copy(rig.leftArm.quaternion);
  _qOrigFore.copy(rig.leftForearm.quaternion);

  rig.rightArm.updateMatrix();
  rig.rightForearm.updateMatrix();
  rig.weaponPivot.updateMatrix();
  _tsukiMatA.multiplyMatrices(rig.rightArm.matrix, rig.rightForearm.matrix);
  _tsukiMatB.multiplyMatrices(_tsukiMatA, rig.weaponPivot.matrix);

  // Punto inferior del tsuka (empuñadura de la katana) en espacio local del torso
  _tsukiPommel.set(0, 0, -0.19).applyMatrix4(_tsukiMatB);
  _tsukiPoleL.set(-0.68, -0.18, -0.71).normalize();
  solveArmIK(rig.leftArm, rig.leftForearm, _tsukiPommel, _tsukiPoleL, 0.27, 0.28);

  if (weight < 0.995) {
    _qOrigArm.slerp(rig.leftArm.quaternion, weight);
    _qOrigFore.slerp(rig.leftForearm.quaternion, weight);
    rig.leftArm.quaternion.copy(_qOrigArm);
    rig.leftForearm.quaternion.copy(_qOrigFore);
  }
}

/**
 * Animador procedural de máximo nivel para Tsuki (Ronin de Ceniza):
 * - Inercia real de giro con el mouse (cabeza lidera, plumas/borlas/farol arrastran)
 * - Transición fluida Idle <-> Sprint / Strafe lateral / Backpedal defensivo (8 direcciones estilo Hades)
 * - Tajo descendente Jodan a 2 manos con IK analítica de brazo izquierdo + micro-pausa de impacto
 * - Dash Battojutsu rasante + Corte Horizontal Iaido de 200°
 * - Envaine final Chiburi -> Noto al terminar Filo del Vacío (sincronizado con Cortes Latentes)
 * - Coreografía completa de Ultimate estilo Musou no Hitotachi + alas de cuervo articuladas
 * 100% ZERO-GC por frame.
 */
function animateTsukiRig(
  rig: Rig3D,
  motionRoot: THREE.Group,
  baseY: number,
  opts: AnimateRigOptions
): void {
  const {
    time,
    walkPhase,
    isMoving,
    attackProgress,
    attackAnimKind = 'normal',
    spinProgress = 0,
    dodgeProgress = 0,
    ultProgress = 0,
    voidBladeActive = false,
    moveForwardDot = 1,
    moveRightDot = 0,
    rootYaw = 0,
    dt = 0.016,
    showWeaponVfx = false,
  } = opts;

  // 1. Actualizar estado de inercia y física secundaria prealocado (0 GC)
  const st = rig.animState;
  let moveBlend = isMoving ? 1 : 0;
  let backBlend = isMoving ? clamp01((-moveForwardDot - 0.15) / 0.55) : 0;
  let strafeBlend = isMoving ? THREE.MathUtils.clamp(moveRightDot, -1, 1) : 0;
  let turnVel = 0;
  let sheatheProgress = 0;

  if (st) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const blendFast = 1 - Math.exp(-13 * safeDt);
    const blendMed = 1 - Math.exp(-9.5 * safeDt);

    st.moveBlend += ((isMoving ? 1 : 0) - st.moveBlend) * blendFast;
    st.backBlend += ((isMoving ? clamp01((-moveForwardDot - 0.15) / 0.55) : 0) - st.backBlend) * blendMed;
    st.strafeBlend += ((isMoving ? THREE.MathUtils.clamp(moveRightDot, -1, 1) : 0) - st.strafeBlend) * blendMed;

    // Velocidad angular real al girar con el mouse
    let dYaw = rootYaw - st.prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const rawTurn = THREE.MathUtils.clamp(dYaw / safeDt, -10, 10);
    st.turnVel += (rawTurn - st.turnVel) * (1 - Math.exp(-14 * safeDt));
    st.prevYaw = rootYaw;

    // Disparar envaine Chiburi -> Noto justo cuando expira Filo del Vacío (5s -> 0)
    if (st.prevVoidActive && !voidBladeActive && ultProgress <= 0) {
      st.sheatheTimer = 0.68;
    }
    st.prevVoidActive = voidBladeActive;
    if (st.sheatheTimer > 0) {
      st.sheatheTimer = Math.max(0, st.sheatheTimer - safeDt);
      sheatheProgress = 1 - st.sheatheTimer / 0.68;
    }

    // Péndulo amortiguado para farol ámbar y borlas carmesí del kasa
    const targetLantern = THREE.MathUtils.clamp(-st.turnVel * 0.065 + st.strafeBlend * 0.24, -0.55, 0.55);
    st.lanternSway += (targetLantern - st.lanternSway) * (1 - Math.exp(-8.5 * safeDt));
    const targetTassel = THREE.MathUtils.clamp(-st.turnVel * 0.085 - st.strafeBlend * 0.22, -0.68, 0.68);
    st.tasselSway += (targetTassel - st.tasselSway) * (1 - Math.exp(-7.2 * safeDt));

    moveBlend = st.moveBlend;
    backBlend = st.backBlend;
    strafeBlend = st.strafeBlend;
    turnVel = st.turnVel;
  }

  let wingFlare = 0; // 0 = reposo/aerodinámico, 1 = alas de cuervo desplegadas al máximo
  let wingSweepBack = 0;
  let sayaPitch = -0.56;
  let sayaYaw = 0.14;
  let sayaRoll = -0.24;

  // =========================================================================
  // A. ULTIMATE — COREOGRAFÍA MUSOU NO HITOTACHI (Levitación -> Desenvaine del pecho -> Corte 210° -> Zanshin)
  // =========================================================================
  if (ultProgress > 0 && ultProgress < 0.76) {
    const ascendT = easeInOutCubic(clamp01(ultProgress / 0.16));
    const drawT = easeInOutCubic(clamp01((ultProgress - 0.12) / 0.22));
    const slashT = ultProgress > 0.34 ? easeOutCubic(clamp01((ultProgress - 0.34) / 0.14)) : 0;
    const settleT = ultProgress > 0.54 ? easeInOutCubic(clamp01((ultProgress - 0.54) / 0.22)) : 0;
    const hold = 1 - settleT;
    const tension = ultProgress > 0.22 && ultProgress < 0.34 ? Math.sin(time * 58) * 0.035 : 0;

    motionRoot.position.y = baseY + (0.48 * ascendT * (1 - slashT * 0.32) + Math.sin(time * 5.5) * 0.035) * hold;
    motionRoot.rotation.x = lerp(-0.12 * ascendT, 0.24, slashT) * hold;
    motionRoot.rotation.y = lerp(-0.56 * drawT, 1.18, slashT) * hold;

    if (rig.torso) {
      rig.torso.rotation.x = lerp(-0.14 * ascendT, 0.28, slashT) * hold;
      rig.torso.rotation.y = lerp(-0.62 * drawT, 0.98, slashT) * hold;
    }
    if (rig.head) {
      rig.head.rotation.x = lerp(0.12 * ascendT, -0.2, slashT) * hold;
      rig.head.rotation.y = -lerp(-0.48 * drawT, 0.72, slashT) * hold;
    }
    if (rig.leftLeg) rig.leftLeg.rotation.x = (0.22 * ascendT - 0.58 * slashT) * hold;
    if (rig.leftShin) rig.leftShin.rotation.x = (0.28 * ascendT + 0.45 * slashT) * hold;
    if (rig.rightLeg) rig.rightLeg.rotation.x = (-0.18 * ascendT + 0.46 * slashT) * hold;
    if (rig.rightShin) rig.rightShin.rotation.x = 0.22 * ascendT * hold;

    // Mano izquierda en sello de espada frente al pecho -> abierta en contrapeso al cortar
    if (rig.leftArm) {
      rig.leftArm.rotation.x = lerp(-1.12 * ascendT, 0.42, slashT) * hold;
      rig.leftArm.rotation.z = lerp(0.55 * ascendT, -0.88, slashT) * hold;
    }
    if (rig.leftForearm) rig.leftForearm.rotation.x = lerp(-1.35 * ascendT, -0.28, slashT) * hold;

    // Mano derecha saca la katana lentamente desde el corazón y desata tajo horizontal de 210°
    if (rig.rightArm) {
      rig.rightArm.rotation.x = (lerp(-1.26 * drawT, -1.32, slashT) + tension) * hold;
      rig.rightArm.rotation.z = (lerp(-0.88 * drawT, 1.48, slashT) + tension) * hold;
    }
    if (rig.rightForearm) rig.rightForearm.rotation.x = lerp(-1.18 * drawT, -0.1, slashT) * hold;
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.set(
        (lerp(-0.52 * drawT, 0.14, slashT) + tension) * hold,
        lerp(-1.18 * drawT, 1.38, slashT) * hold,
        lerp(0.62 * drawT, 1.52, slashT) * hold
      );
    }

    wingFlare = (0.65 * ascendT + 0.55 * slashT) * hold;
    wingSweepBack = 0.35 * slashT * hold;
    if (rig.cape) rig.cape.rotation.x = (0.48 * ascendT + 0.92 * slashT + Math.sin(time * 9) * 0.08) * hold;
  } else if (dodgeProgress > 0) {
    // =========================================================================
    // B. ESQUIVE BATTOJUTSU + CORTE HORIZONTAL DE DASH (200° Iaido Sweep)
    // =========================================================================
    const t = clamp01(1 - dodgeProgress);
    const peak = Math.sin(t * Math.PI);
    const isDashSlash = attackProgress > 0 && attackAnimKind === 'dash_horizontal';
    const slashT = isDashSlash ? clamp01(1 - attackProgress) : t;
    const sweep = easeInOutCubic(slashT);

    motionRoot.position.y = baseY - 0.32 * peak;
    motionRoot.rotation.x = 0.52 * peak;
    motionRoot.rotation.z = -0.26 * peak + (isDashSlash ? 0.18 * Math.sin(sweep * Math.PI) : 0);
    if (rig.torso) {
      rig.torso.rotation.x = 0.38 * peak;
      rig.torso.rotation.y = isDashSlash ? lerp(-1.18, 1.32, sweep) : -0.62 * peak;
    }
    if (rig.head) {
      rig.head.rotation.x = -0.46 * peak;
      rig.head.rotation.y = isDashSlash ? -lerp(-0.72, 0.8, sweep) : 0.44 * peak;
    }
    if (rig.leftLeg) rig.leftLeg.rotation.x = -1.04 * peak;
    if (rig.leftShin) rig.leftShin.rotation.x = 1.28 * peak;
    if (rig.rightLeg) rig.rightLeg.rotation.x = 0.92 * peak;
    if (rig.rightShin) rig.rightShin.rotation.x = 0.62 * peak;

    // Mano izquierda sujeta la vaina (saya) durante el dash Battojutsu
    if (rig.leftArm) {
      rig.leftArm.rotation.x = isDashSlash ? lerp(-0.55, 0.35, sweep) : -0.52 * peak;
      rig.leftArm.rotation.z = isDashSlash ? lerp(0.18, -0.76, sweep) : 0.16 * peak;
    }
    if (rig.leftForearm) rig.leftForearm.rotation.x = isDashSlash ? lerp(-1.1, -0.35, sweep) : -1.15 * peak;

    if (rig.rightArm) {
      if (isDashSlash) {
        rig.rightArm.rotation.x = -1.26;
        rig.rightArm.rotation.z = lerp(-0.78, 1.48, sweep);
      } else {
        // Postura agachada Battojutsu: mano derecha cruzada hacia la vaina lista para desenfundar
        rig.rightArm.rotation.x = -0.42 * peak;
        rig.rightArm.rotation.z = -0.58 * peak;
      }
    }
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = isDashSlash ? -0.14 : -0.92 * peak;
    }
    if (rig.weaponPivot) {
      if (isDashSlash) {
        rig.weaponPivot.rotation.set(0.1, lerp(-0.98, 1.42, sweep), 1.5);
      } else {
        rig.weaponPivot.rotation.set(0.42 * peak, -0.55 * peak, 0.28 * peak);
      }
    }
    sayaPitch = -0.78 * peak - 0.56 * (1 - peak);
    wingFlare = isDashSlash ? Math.sin(sweep * Math.PI) * 1.15 : 0.12 * peak;
    wingSweepBack = 0.95 * peak;
    if (rig.cape) rig.cape.rotation.x = 1.56 * peak;
  } else {
    // =========================================================================
    // C. IDLE VIVO (con flourish cada ~6.5s) <-> LOCOMOCIÓN 8 DIRECCIONES HADES
    // =========================================================================
    const bChest = Math.sin(time * 2.05);
    const bShoulders = Math.sin(time * 2.05 - 0.48);
    const sway = Math.sin(time * 1.15);

    // Flourish sutil en Idle cada 6.8s (giro sereno de muñeca inspeccionando el filo + leve inclinación del kasa)
    const idleCycle = time % 6.8;
    const flourishMask =
      attackProgress <= 0 && sheatheProgress <= 0 && moveBlend < 0.15 && idleCycle > 4.6 && idleCycle < 6.4
        ? Math.sin(((idleCycle - 4.6) / 1.8) * Math.PI)
        : 0;
    const flourish = flourishMask * flourishMask;

    // 1) Pose base de Idle (contrapposto fiel al retrato)
    const idleY = baseY - 0.042 + bChest * 0.016;
    const idleRootY = 0.2;
    const idleTorsoX = 0.06 + bChest * 0.022;
    const idleTorsoY = -0.14 + sway * 0.025 + flourish * 0.14;
    const idleHeadX = -0.04 - bShoulders * 0.014 + flourish * 0.12;
    const idleHeadY = -0.06 + Math.sin(time * 0.85) * 0.06 - flourish * 0.08;
    const idleLLegX = -0.16;
    const idleLShinX = 0.2;
    const idleRLegX = 0.16;
    const idleRShinX = 0.14;
    const idleLArmX = 0.12 + bShoulders * 0.025;
    const idleLArmZ = -0.14;
    const idleLForeX = -0.52;
    const idleRArmX = 0.14 - bShoulders * 0.025 - flourish * 0.42;
    const idleRArmZ = 0.34 + flourish * 0.18;
    const idleRForeX = -0.34 - flourish * 0.58;
    const idleWeapX = 0.38 + bShoulders * 0.02 + flourish * 0.28;
    const idleWeapY = -0.36 + flourish * 0.45;
    const idleWeapZ = -0.18 + Math.sin(flourish * Math.PI) * 0.55;
    const idleCapeX = 0.18 + Math.sin(time * 1.8) * 0.05;

    // 2) Pose de Locomoción 8 direcciones (Forward Sprint + Lateral Strafe + Defensive Backpedal)
    const rawS = Math.sin(walkPhase * 1.15);
    const rawC = Math.cos(walkPhase * 1.15);
    const s = lerp(rawS, -rawS * 0.78, backBlend);
    const c = lerp(rawC, -rawC, backBlend);
    const bounce = Math.abs(s);

    const runY = baseY - lerp(0.085, 0.05, backBlend) + bounce * lerp(0.08, 0.05, backBlend);
    const runRootZ = -s * 0.04 - strafeBlend * 0.19;
    const runRootY = strafeBlend * 0.24 * (1 - backBlend * 0.5);
    const runTorsoX = lerp(0.38 + bounce * 0.045, -0.12 + bounce * 0.02, backBlend);
    const runTorsoY = lerp(-0.18 - s * 0.22, 0.16 - s * 0.12, backBlend) - strafeBlend * 0.2;
    const runHeadX = lerp(-0.32, 0.09, backBlend);
    const runHeadY = lerp(0.16 + s * 0.12, -0.12 + s * 0.08, backBlend) + strafeBlend * 0.06;
    const runLLegX = s * lerp(0.92, 0.66, backBlend) - 0.12;
    const runRLegX = -s * lerp(0.92, 0.66, backBlend) - 0.12;
    const runLShinX = 0.18 + Math.max(0, -c) * lerp(1.16, 0.74, backBlend);
    const runRShinX = 0.18 + Math.max(0, c) * lerp(1.16, 0.74, backBlend);
    const runLArmX = lerp(-0.36 - s * 0.34, -0.54 + s * 0.16, backBlend);
    const runLArmZ = lerp(-0.22, -0.34, backBlend);
    const runLForeX = lerp(-0.78, -1.08, backBlend);
    const runRArmX = lerp(0.66 + s * 0.18, -0.46 - s * 0.12, backBlend);
    const runRArmZ = lerp(0.32, 0.22, backBlend);
    const runRForeX = lerp(-0.32, -0.94, backBlend);
    const runWeapX = lerp(0.32, 0.64, backBlend);
    const runWeapY = lerp(0.12, -0.48, backBlend);
    const runWeapZ = lerp(-0.18, 0.22, backBlend);
    const runCapeX = lerp(0.84 + bounce * 0.24, 0.12 + bounce * 0.1, backBlend);

    // 3) Mezcla amortiguada Idle <-> Locomoción (cero saltos robóticos!)
    motionRoot.position.y = lerp(idleY, runY, moveBlend);
    motionRoot.position.x = -s * 0.038 * moveBlend;
    motionRoot.rotation.y = lerp(idleRootY, runRootY, moveBlend);
    motionRoot.rotation.z = lerp(0, runRootZ, moveBlend);

    if (rig.torso) {
      rig.torso.rotation.x = lerp(idleTorsoX, runTorsoX, moveBlend);
      rig.torso.rotation.y = lerp(idleTorsoY, runTorsoY, moveBlend);
      rig.torso.rotation.z = -strafeBlend * 0.08 * moveBlend;
    }
    if (rig.head) {
      rig.head.rotation.x = lerp(idleHeadX, runHeadX, moveBlend);
      rig.head.rotation.y = lerp(idleHeadY, runHeadY, moveBlend);
    }
    if (rig.leftLeg) {
      rig.leftLeg.rotation.x = lerp(idleLLegX, runLLegX, moveBlend);
      rig.leftLeg.rotation.z = lerp(-0.08, -0.04, moveBlend);
    }
    if (rig.leftShin) rig.leftShin.rotation.x = lerp(idleLShinX, runLShinX, moveBlend);
    if (rig.rightLeg) {
      rig.rightLeg.rotation.x = lerp(idleRLegX, runRLegX, moveBlend);
      rig.rightLeg.rotation.z = lerp(0.09, 0.04, moveBlend);
    }
    if (rig.rightShin) rig.rightShin.rotation.x = lerp(idleRShinX, runRShinX, moveBlend);
    if (rig.leftArm) {
      rig.leftArm.rotation.x = lerp(idleLArmX, runLArmX, moveBlend);
      rig.leftArm.rotation.z = lerp(idleLArmZ, runLArmZ, moveBlend);
    }
    if (rig.leftForearm) rig.leftForearm.rotation.x = lerp(idleLForeX, runLForeX, moveBlend);
    if (rig.rightArm) {
      rig.rightArm.rotation.x = lerp(idleRArmX, runRArmX, moveBlend);
      rig.rightArm.rotation.z = lerp(idleRArmZ, runRArmZ, moveBlend);
    }
    if (rig.rightForearm) rig.rightForearm.rotation.x = lerp(idleRForeX, runRForeX, moveBlend);
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.set(
        lerp(idleWeapX, runWeapX, moveBlend),
        lerp(idleWeapY, runWeapY, moveBlend),
        lerp(idleWeapZ, runWeapZ, moveBlend)
      );
    }
    if (rig.cape) {
      rig.cape.rotation.x = lerp(idleCapeX, runCapeX, moveBlend);
      rig.cape.rotation.z = lerp(sway * 0.04, -s * 0.12 - strafeBlend * 0.22, moveBlend);
    }
    sayaPitch = lerp(-0.56, lerp(-0.74, -0.44, backBlend), moveBlend) + s * 0.08 * moveBlend;
    wingFlare = flourish * 0.22 + (voidBladeActive ? 0.18 : 0);
    wingSweepBack = lerp(0.08, lerp(0.62, 0.05, backBlend), moveBlend);

    // =========================================================================
    // D. TORBELLINO / ATAQUES DE KATANA (Jodan 2 manos con IK + Iaido Horizontal)
    // =========================================================================
    if (spinProgress > 0) {
      const t = clamp01(1 - spinProgress);
      motionRoot.position.y = baseY - 0.08;
      motionRoot.rotation.y = easeInOutCubic(t) * Math.PI * 2;
      if (rig.torso) {
        rig.torso.rotation.x = 0.24;
        rig.torso.rotation.y = 0.28;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.25;
        rig.rightArm.rotation.z = 1.05;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.18;
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(0.12, 0.4, 1.48);
      wingFlare = 0.95;
      if (rig.cape) rig.cape.rotation.x = 0.98;
    } else if (attackProgress > 0) {
      const t = clamp01(1 - attackProgress);
      let torsoY = -0.12;
      let torsoX = 0.06;
      let rArmX = 0.12;
      let rArmZ = 0.34;
      let rForeX = -0.32;
      let lArmX = 0.08;
      let lArmZ = -0.18;
      let lForeX = -0.48;
      let weapX = 0.38;
      let weapY = -0.36;
      let weapZ = -0.18;
      let stepZ = 0;
      let twoHandIK = 0;

      if (attackAnimKind === 'dash_horizontal') {
        // Barrido horizontal amplio de Iaido de 200° (3 fases fluidas)
        if (t < 0.18) {
          const p = easeOutCubic(t / 0.18);
          torsoY = lerp(-0.12, -1.16, p);
          torsoX = lerp(0.06, 0.3, p);
          rArmX = lerp(0.12, -1.18, p);
          rArmZ = lerp(0.34, -0.76, p);
          rForeX = lerp(-0.32, -0.72, p);
          lArmX = lerp(0.08, -0.58, p);
          lArmZ = lerp(-0.18, 0.22, p);
          weapX = lerp(0.38, 0.1, p);
          weapY = lerp(-0.36, -0.96, p);
          weapZ = lerp(-0.18, 1.5, p);
          stepZ = -0.05 * p;
        } else if (t < 0.5) {
          const p = easeInOutCubic((t - 0.18) / 0.32);
          torsoY = lerp(-1.16, 1.28, p);
          torsoX = lerp(0.3, 0.36, p);
          rArmX = -1.24;
          rArmZ = lerp(-0.76, 1.48, p);
          rForeX = -0.12;
          lArmX = lerp(-0.58, 0.42, p);
          lArmZ = lerp(0.22, -0.85, p);
          weapX = 0.1;
          weapY = lerp(-0.96, 1.38, p);
          weapZ = 1.5;
          stepZ = 0.16 * Math.sin(p * Math.PI);
          wingFlare = Math.sin(p * Math.PI) * 1.1;
        } else {
          const p = easeOutCubic((t - 0.5) / 0.5);
          torsoY = lerp(1.28, -0.14, p);
          torsoX = lerp(0.36, 0.06, p);
          rArmX = lerp(-1.24, 0.14, p);
          rArmZ = lerp(1.48, 0.34, p);
          rForeX = lerp(-0.12, -0.34, p);
          lArmX = lerp(0.42, 0.12, p);
          lArmZ = lerp(-0.85, -0.14, p);
          weapX = lerp(0.1, 0.38, p);
          weapY = lerp(1.38, -0.36, p);
          weapZ = lerp(1.5, -0.18, p);
          wingFlare = (1 - p) * 0.4;
        }
      } else {
        // CORTE DESCENDENTE JODAN A 2 MANOS (IK en mano izquierda + pausa de peso + Zanshin)
        if (t < 0.23) {
          // Fase 1: Alzada alta sobre el kasa con ambas manos cerrando sobre el tsuka
          const p = easeOutCubic(t / 0.23);
          torsoY = lerp(-0.12, -0.58, p);
          torsoX = lerp(0.06, -0.26, p);
          rArmX = lerp(0.12, -2.92, p);
          rArmZ = lerp(0.34, -0.08, p);
          rForeX = lerp(-0.32, -0.78, p);
          weapX = lerp(0.38, -0.42, p);
          weapY = lerp(-0.36, 0.04, p);
          weapZ = lerp(-0.18, 0.1, p);
          stepZ = -0.07 * p;
          twoHandIK = easeOutCubic(clamp01((t - 0.04) / 0.16));
          wingFlare = 0.15 * p;
        } else if (t < 0.43) {
          // Fase 2: Tajo vertical explosivo con todo el peso del torso y caderas
          const p = easeInOutCubic((t - 0.23) / 0.2);
          torsoY = lerp(-0.58, 0.68, p);
          torsoX = lerp(-0.26, 0.44, p);
          rArmX = lerp(-2.92, -0.02, p);
          rArmZ = lerp(-0.08, -0.26, p);
          rForeX = lerp(-0.78, -0.1, p);
          weapX = lerp(-0.42, 1.24, p);
          weapY = lerp(0.04, -0.22, p);
          weapZ = lerp(0.1, -0.24, p);
          stepZ = 0.16 * Math.sin(p * Math.PI * 0.78);
          twoHandIK = 1.0;
          wingFlare = 0.15 + easeOutCubic(p) * 1.0;
        } else if (t < 0.56) {
          // Fase 3: Micro-retención de impacto con sutil vibración metálica del acero
          const p = (t - 0.43) / 0.13;
          const vib = Math.sin(p * Math.PI * 4) * 0.028 * (1 - p);
          torsoY = 0.68 + vib;
          torsoX = 0.44 + p * 0.04;
          rArmX = -0.02 + vib;
          rArmZ = -0.26;
          rForeX = -0.1;
          weapX = 1.24 + vib * 1.5;
          weapY = -0.22;
          weapZ = -0.24;
          stepZ = 0.1 * (1 - p * 0.4);
          twoHandIK = 1.0 - p * 0.35;
          wingFlare = 1.15 - p * 0.3;
        } else {
          // Fase 4: Liberación elegante de la mano izquierda hacia la vaina (Zanshin)
          const p = easeOutCubic((t - 0.56) / 0.44);
          torsoY = lerp(0.68, -0.14, p);
          torsoX = lerp(0.48, 0.06, p);
          rArmX = lerp(-0.02, 0.14, p);
          rArmZ = lerp(-0.26, 0.34, p);
          rForeX = lerp(-0.1, -0.34, p);
          lArmX = lerp(0.28, 0.12, p);
          lArmZ = lerp(-0.55, -0.14, p);
          lForeX = lerp(-0.62, -0.52, p);
          weapX = lerp(1.24, 0.38, p);
          weapY = lerp(-0.22, -0.36, p);
          weapZ = lerp(-0.24, -0.18, p);
          twoHandIK = Math.max(0, 0.65 * (1 - p * 2.1));
          wingFlare = 0.85 * (1 - p);
        }
      }

      // Mezclar con piernas si Tsuki está corriendo mientras ataca (no congela la locomoción!)
      const staticStance = 1 - moveBlend * 0.65;
      motionRoot.position.y = lerp(motionRoot.position.y, baseY - 0.08 - Math.max(0, stepZ) * 0.48, staticStance);
      motionRoot.position.z = stepZ;
      if (rig.torso) {
        rig.torso.rotation.y = torsoY;
        rig.torso.rotation.x = torsoX;
      }
      if (rig.head) {
        rig.head.rotation.y = -torsoY * 0.64;
        rig.head.rotation.x = -torsoX * 0.46;
      }
      if (moveBlend < 0.25) {
        if (rig.leftLeg) rig.leftLeg.rotation.x = lerp(rig.leftLeg.rotation.x, -0.34 - stepZ * 1.6, 1 - moveBlend * 3);
        if (rig.leftShin) rig.leftShin.rotation.x = lerp(rig.leftShin.rotation.x, 0.42 + Math.max(0, stepZ) * 1.3, 1 - moveBlend * 3);
        if (rig.rightLeg) rig.rightLeg.rotation.x = lerp(rig.rightLeg.rotation.x, 0.3, 1 - moveBlend * 3);
      }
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
        rig.weaponPivot.rotation.set(weapX, weapY, weapZ);
      }
      if (twoHandIK > 0.01) {
        blendTsukiLeftHandToTsuka(rig, twoHandIK);
      }
      if (rig.cape) {
        rig.cape.rotation.x = Math.max(rig.cape.rotation.x, 0.36 + Math.sin(t * Math.PI) * 0.72);
        rig.cape.rotation.z = -torsoY * 0.28;
      }
      if (showWeaponVfx && rig.slashTrail && t >= 0.26 && t <= 0.66) {
        const sp = (t - 0.26) / 0.4;
        rig.slashTrail.visible = true;
        rig.slashTrail.rotation.z = lerp(-0.95, 1.15, easeOutCubic(sp));
        const sc = 0.8 + 0.3 * Math.sin(sp * Math.PI);
        rig.slashTrail.scale.set(sc, sc, 1);
        (rig.slashTrail.material as THREE.MeshBasicMaterial).opacity = Math.sin(sp * Math.PI) * 0.78;
      }
    } else if (sheatheProgress > 0) {
      // =========================================================================
      // E. ENVAINE FINAL CHIBURI -> NOTO (estilo Vergil / Sekiro al terminar Filo del Vacío!)
      // =========================================================================
      const sp = sheatheProgress;
      let rArmX = 0.14;
      let rArmZ = 0.34;
      let rForeX = -0.34;
      let lArmX = 0.12;
      let lArmZ = -0.14;
      let lForeX = -0.52;
      let weapX = 0.38;
      let weapY = -0.36;
      let weapZ = -0.18;
      let torsoY = -0.12;

      if (sp < 0.32) {
        // 1. Chiburi: sacudida lateral tajante con la muñeca
        const p = easeOutCubic(sp / 0.32);
        torsoY = lerp(-0.12, 0.38, p);
        rArmX = lerp(0.14, -0.45, p);
        rArmZ = lerp(0.34, 1.15, p);
        rForeX = lerp(-0.34, -0.22, p);
        weapX = lerp(0.38, 0.25, p);
        weapY = lerp(-0.36, 0.85, p);
        weapZ = lerp(-0.18, 1.1, p);
        wingFlare = 0.55 * p;
      } else if (sp < 0.68) {
        // 2. Noto: la hoja entra limpia en la vaina (saya) mientras la mano izquierda la recibe con un CLACK seco
        const p = easeInOutCubic((sp - 0.32) / 0.36);
        torsoY = lerp(0.38, -0.32, p);
        rArmX = lerp(-0.45, -0.58, p);
        rArmZ = lerp(1.15, -0.78, p);
        rForeX = lerp(-0.22, -1.05, p);
        lArmX = lerp(0.12, -0.45, p);
        lArmZ = lerp(-0.14, 0.28, p);
        lForeX = lerp(-0.52, -0.95, p);
        weapX = lerp(0.25, 0.95, p);
        weapY = lerp(0.85, -1.1, p);
        weapZ = lerp(1.1, -0.25, p);
        sayaPitch = lerp(-0.56, -0.18, p);
        sayaYaw = lerp(0.14, 0.42, p);
        wingFlare = 0.55 * (1 - p);
      } else {
        // 3. Regreso sereno a postura de combate
        const p = easeOutCubic((sp - 0.68) / 0.32);
        torsoY = lerp(-0.32, -0.14, p);
        rArmX = lerp(-0.58, 0.14, p);
        rArmZ = lerp(-0.78, 0.34, p);
        rForeX = lerp(-1.05, -0.34, p);
        lArmX = lerp(-0.45, 0.12, p);
        lArmZ = lerp(0.28, -0.14, p);
        lForeX = lerp(-0.95, -0.52, p);
        weapX = lerp(0.95, 0.38, p);
        weapY = lerp(-1.1, -0.36, p);
        weapZ = lerp(-0.25, -0.18, p);
        sayaPitch = lerp(-0.18, -0.56, p);
        sayaYaw = lerp(0.42, 0.14, p);
      }

      if (rig.torso) rig.torso.rotation.y += torsoY * 0.85;
      if (rig.head) rig.head.rotation.y -= torsoY * 0.55;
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
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(weapX, weapY, weapZ);
    }
  }

  // =========================================================================
  // F. FÍSICA SECUNDARIA EN VIVO (Inercia de giro, alas de cuervo, falda, farol y borlas)
  // =========================================================================
  const turnDrag = THREE.MathUtils.clamp(-turnVel * 0.055, -0.38, 0.38);

  // Cabeza lidera ligeramente el giro del mouse; hombros lo siguen con micro-retardo
  if (rig.head) {
    rig.head.rotation.y -= turnDrag * 0.55;
    rig.head.rotation.z += turnDrag * 0.18;
  }
  if (rig.torso) {
    rig.torso.rotation.y += turnDrag * 0.25;
  }

  // Alas articuladas de plumas de cuervo (respiración asincrónica + despliegue dramático en cortes y ulti!)
  if (rig.leftWing && rig.rightWing) {
    const waveL = Math.sin(time * 2.9) * 0.08;
    const waveR = Math.sin(time * 2.9 - 0.85) * 0.08;
    rig.leftWing.rotation.set(
      0.16 + wingSweepBack * 0.58 + waveL * 0.6,
      0.24 + wingFlare * 0.72 + turnDrag * 0.75 + waveL,
      -wingFlare * 0.28
    );
    rig.rightWing.rotation.set(
      0.16 + wingSweepBack * 0.58 + waveR * 0.6,
      -0.28 - wingFlare * 0.78 + turnDrag * 0.75 - waveR,
      wingFlare * 0.32
    );
  }

  // Capa central y cabello arrastrados por el giro
  if (rig.cape) {
    rig.cape.rotation.z += turnDrag * 0.9;
  }
  if (rig.hair && rig.cape) {
    rig.hair.rotation.x = Math.max(rig.hair.rotation.x, rig.cape.rotation.x + 0.14);
    rig.hair.rotation.z += turnDrag * 0.65;
  }

  // Paneles de falda articulados reaccionando a cada pierna (cero clipping!)
  if (rig.skirtLeft && rig.leftLeg) {
    const lx = rig.leftLeg.rotation.x;
    rig.skirtLeft.rotation.set(Math.min(0.28, lx * 0.55) + wingSweepBack * 0.22, 0, Math.max(0, -lx) * 0.24 - turnDrag * 0.35);
  }
  if (rig.skirtRight && rig.rightLeg) {
    const rx = rig.rightLeg.rotation.x;
    rig.skirtRight.rotation.set(Math.min(0.28, rx * 0.55) + wingSweepBack * 0.22, 0, -Math.max(0, -rx) * 0.24 - turnDrag * 0.35);
  }

  // Vaina (Saya) articulada
  if (rig.sayaPivot) {
    rig.sayaPivot.rotation.set(sayaPitch, sayaYaw, sayaRoll + turnDrag * 0.25);
  }

  // Farol ámbar de la cintura con péndulo suave
  if (rig.offhandPivot) {
    const lSway = st ? st.lanternSway : Math.sin(time * 1.4) * 0.08;
    rig.offhandPivot.rotation.set(
      0.08 + moveBlend * 0.28 + wingSweepBack * 0.35,
      0,
      lSway + Math.sin(time * 2.2) * 0.07
    );
  }

  // Borlas carmesí del sombrero kasa con retardo pendular
  if (rig.kasaTassels) {
    const tSway = st ? st.tasselSway : Math.sin(time * 2.0) * 0.08;
    rig.kasaTassels.rotation.set(
      moveBlend * 0.36 + wingSweepBack * 0.55 + Math.sin(time * 2.4) * 0.06,
      0,
      tSway + Math.cos(time * 1.9) * 0.06
    );
  }
}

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

/**
 * Animador procedural exclusivo de Jayce (Soberano del Relámpago).
 * Cero alocaciones por frame:
 * - Tela viva: ondulación por vértice en tiempo real sobre `capeGeo` (viento, carrera, vuelo, giro).
 * - Electricidad irregular: micro-rayos quebrados parpadeando de forma asincrónica en extremidades y lanza.
 * - Dash: vuelo horizontal relámpago con la lanza extendida al frente.
 * - Ataque en 3 tiempos reales de lanza: (0) Estocada profunda con desplazamiento de lanza,
 *   (1) Giro de lanza 720° en la mano, (2) Swing horizontal amplio de 180°.
 */
function animateJayceRig(
  rig: Rig3D,
  motionRoot: THREE.Object3D,
  baseY: number,
  opts: AnimateRigOptions
): void {
  const {
    time,
    walkPhase,
    isMoving,
    attackProgress,
    attackAnimKind = 'normal',
    attackComboStep = 0,
    dodgeProgress = 0,
    ultProgress = 0,
    ultReady = false,
    voltBodyActive = false,
  } = opts;

  const isEnergized = voltBodyActive || dodgeProgress > 0 || ultProgress > 0;

  // Anclar SIEMPRE `weaponPivot` en el centro exacto de la palma derecha (0 desprendimiento de la mano)
  if (rig.weaponPivot) {
    rig.weaponPivot.position.set(0, -0.27, 0.012);
  }
  if (rig.spearSlide) {
    rig.spearSlide.position.set(0, 0, 0);
  }

  // Ondulación dinámica de tela en la capa (0 GC por frame)
  const animateCapeCloth = (windSpeed: number, waveAmp: number, trailLift: number, swayBias = 0) => {
    if (!rig.capeGeo || !rig.capeBasePos) return;
    const pos = rig.capeGeo.getAttribute('position') as THREE.BufferAttribute;
    const base = rig.capeBasePos;
    const count = pos.count;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const bx = base[i3];
      const by = base[i3 + 1];
      const bz = base[i3 + 2];
      const t = Math.max(0, Math.min(1, -by / 1.32));
      const tt = t * t;
      const ripple =
        Math.sin(time * windSpeed - t * 5.8 + bx * 5.2) * waveAmp * tt +
        Math.cos(time * (windSpeed * 1.45) - t * 9.0 - bx * 7.5) * (waveAmp * 0.35) * tt;
      const sway = Math.sin(time * (windSpeed * 0.55) - t * 3.1) * (waveAmp * 0.55) * tt + swayBias * tt;
      pos.setXYZ(i, bx + sway, by + trailLift * 0.28 * tt, bz - trailLift * tt + ripple);
    }
    pos.needsUpdate = true;
  };

  // Pulso eléctrico reactivo en ojos y micro-rayos irregulares parpadeando por extremidades
  if (rig.eyeGlowMat) {
    const boost = isEnergized ? 2.45 : ultReady ? 1.85 : 1.35;
    rig.eyeGlowMat.emissiveIntensity = boost + Math.sin(time * 9) * 0.22;
  }
  if (rig.bladeAuraMat) {
    rig.bladeAuraMat.emissiveIntensity = isEnergized
      ? 2.6 + Math.sin(time * 38) * 0.5
      : 1.2 + Math.sin(time * 10) * 0.2;
    rig.bladeAuraMat.opacity = isEnergized ? 0.96 : 0.45;
  }
  if (rig.voltAuraNodes) {
    // Discretizar el tiempo en pasos de ~50ms para que los rayos salten de forma irregular y eléctrica
    const snapTick = Math.floor(time * 20);
    for (let i = 0; i < rig.voltAuraNodes.length; i++) {
      const node = rig.voltAuraNodes[i];
      if (!isEnergized) {
        node.visible = false;
        continue;
      }
      const hash = Math.sin(snapTick * 12.9898 + i * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      node.visible = frac > 0.28;
      if (node.visible) {
        node.rotation.y = (frac * 6.283) + i * 1.1;
        node.rotation.z = (frac - 0.5) * 0.55;
        const s = 0.85 + frac * 0.45;
        node.scale.set(s, 0.9 + frac * 0.25, s);
      }
    }
  }

  // 0. ULTIMATE — "EXCELSIOR" (ascensión eléctrica con lanza al cielo -> descarga fulminante)
  if (ultProgress > 0 && ultProgress < 0.64) {
    const charge = Math.min(1, ultProgress / 0.36);
    const slam = ultProgress > 0.36 ? Math.min(1, (ultProgress - 0.36) / 0.12) : 0;
    const recover = ultProgress > 0.48 ? Math.min(1, (ultProgress - 0.48) / 0.16) : 0;
    const hold = 1 - recover * recover;

    motionRoot.position.y = baseY + (0.72 * Math.sin(charge * Math.PI * 0.5) * (1 - slam * 0.55)) * hold;
    if (rig.torso) {
      rig.torso.rotation.x = (-0.22 * charge + 0.46 * slam) * hold;
      rig.torso.rotation.y = (-0.34 * charge + 0.62 * slam) * hold;
    }
    if (rig.rightArm) {
      rig.rightArm.rotation.x = (-2.65 * charge + 2.05 * slam) * hold;
      rig.rightArm.rotation.z = (0.3 * charge - 0.15 * slam) * hold;
    }
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = (-0.2 * charge + 0.1 * slam) * hold;
    }
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = (0.14 * charge + 1.2 * slam) * hold;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.x = (-0.75 * charge + 0.45 * slam) * hold;
      rig.leftArm.rotation.z = -0.82 * hold;
    }
    if (rig.leftLeg) rig.leftLeg.rotation.x = 0.25 * hold;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -0.22 * hold;
    if (rig.cape) rig.cape.rotation.x = 0.45 * hold;
    animateCapeCloth(18, 0.16, 0.38 * hold);
    return;
  }

  // 1. DASH — VUELO RELÁMPAGO CON LA LANZA AL FRENTE (elevado y horizontal como un rayo)
  if (dodgeProgress > 0) {
    const t = 1 - dodgeProgress;
    const env = Math.sin(Math.min(1, t * 1.1) * Math.PI);
    const flight = t < 0.78 ? Math.min(1, t / 0.16) : Math.max(0, 1 - (t - 0.78) / 0.22);

    motionRoot.position.y = baseY + 0.56 * env;
    motionRoot.position.z = 0.36 * env;
    motionRoot.rotation.x = 1.22 * flight;
    motionRoot.rotation.z = Math.sin(t * Math.PI * 2) * 0.1 * flight;

    if (rig.torso) {
      rig.torso.rotation.x = 0.16 * flight;
      rig.torso.rotation.y = -0.22 * flight;
    }
    if (rig.head) {
      rig.head.rotation.x = -0.86 * flight;
      rig.head.rotation.y = 0.2 * flight;
    }
    if (rig.rightArm) {
      rig.rightArm.rotation.x = -2.88 * flight;
      rig.rightArm.rotation.z = 0.06 * flight;
    }
    if (rig.rightForearm) rig.rightForearm.rotation.x = -0.04;
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = 0.03;
    }
    if (rig.spearSlide) {
      rig.spearSlide.position.y = 0.16 * flight;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.x = 0.42 * flight;
      rig.leftArm.rotation.z = -0.26 * flight;
    }
    if (rig.leftForearm) rig.leftForearm.rotation.x = -0.18 * flight;
    if (rig.leftLeg) rig.leftLeg.rotation.x = 0.2 * flight;
    if (rig.leftShin) rig.leftShin.rotation.x = 0.24 * flight;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -0.06 * flight;
    if (rig.rightShin) rig.rightShin.rotation.x = 0.32 * flight;
    if (rig.cape) rig.cape.rotation.x = 0.18 * flight;
    animateCapeCloth(26, 0.15, 0.55 * flight);
    return;
  }

  // 2. LOCOMOCIÓN BASE (Idle altivo ateniense / Carrera atlética con capa fluida)
  const breath = Math.sin(time * 2.2);
  let capeWind = 4.2;
  let capeAmp = 0.065;
  let capeTrail = 0.1;
  let capeSway = 0;

  if (isMoving) {
    const s = Math.sin(walkPhase);
    const c = Math.cos(walkPhase);
    motionRoot.position.y = baseY + Math.abs(c) * 0.068;
    if (rig.torso) {
      rig.torso.rotation.x = 0.22;
      rig.torso.rotation.y = -s * 0.18;
    }
    if (rig.head) {
      rig.head.rotation.x = -0.14;
      rig.head.rotation.y = s * 0.12;
    }
    if (rig.leftLeg) rig.leftLeg.rotation.x = s * 0.76;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -s * 0.76;
    if (rig.leftShin) rig.leftShin.rotation.x = Math.max(0, -c) * 0.74;
    if (rig.rightShin) rig.rightShin.rotation.x = Math.max(0, c) * 0.74;

    if (rig.leftArm) {
      rig.leftArm.rotation.x = -s * 0.64;
      rig.leftArm.rotation.z = -0.18;
    }
    if (rig.leftForearm) rig.leftForearm.rotation.x = -0.46 - Math.max(0, s) * 0.34;

    if (rig.rightArm) {
      rig.rightArm.rotation.x = 0.34 + s * 0.24;
      rig.rightArm.rotation.z = 0.18;
    }
    if (rig.rightForearm) rig.rightForearm.rotation.x = -0.52 - Math.max(0, -s) * 0.16;
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = 0.92 + c * 0.08;
      rig.weaponPivot.rotation.z = -0.1 + s * 0.05;
    }
    if (rig.cape) rig.cape.rotation.x = 0.32;
    capeWind = 13.5;
    capeAmp = 0.12;
    capeTrail = 0.42;
    capeSway = s * 0.08;
  } else {
    motionRoot.position.y = baseY + breath * 0.016;
    if (rig.torso) {
      rig.torso.rotation.x = -0.03 + breath * 0.015;
      rig.torso.rotation.y = 0.14;
    }
    if (rig.head) {
      rig.head.rotation.x = -0.04;
      rig.head.rotation.y = -0.11;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.x = 0.05;
      rig.leftArm.rotation.z = -0.15 - breath * 0.02;
    }
    if (rig.leftForearm) rig.leftForearm.rotation.x = -0.22;
    if (rig.rightArm) {
      rig.rightArm.rotation.x = -0.22 + breath * 0.018;
      rig.rightArm.rotation.z = 0.2 + breath * 0.02;
    }
    if (rig.rightForearm) rig.rightForearm.rotation.x = -0.44 - breath * 0.02;
    if (rig.weaponPivot) {
      // Balanceo natural del asta apoyada con porte ateniense (siempre fija en la palma)
      rig.weaponPivot.rotation.x = 0.66 - breath * 0.025;
      rig.weaponPivot.rotation.z = -0.1 + Math.sin(time * 1.1) * 0.02;
    }
    if (rig.cape) rig.cape.rotation.x = 0.08;
  }

  // 3. COMBO DE LANZA LEGIBLE EN 3 TIEMPOS (0.74s por golpe: estocada sostenida, giro 360° claro, swing horizontal 180°)
  if (attackProgress > 0) {
    const t = 1 - attackProgress; // 0 -> 1 sobre 0.74s
    const combo = attackAnimKind === 'dash_horizontal' ? 0 : attackComboStep % 3;

    if (combo === 1) {
      // TIEMPO 2: GIRO DE LANZA 360° LEGIBLE EN LA MANO (1 vuelta completa nítida, nunca borrosa)
      const lift = t < 0.18 ? t / 0.18 : t > 0.82 ? (1 - t) / 0.18 : 1;
      const spinPhase = Math.max(0, Math.min(1, (t - 0.14) / 0.68));
      const spinEase = spinPhase < 0.5
        ? 2 * spinPhase * spinPhase
        : 1 - Math.pow(-2 * spinPhase + 2, 2) / 2;

      motionRoot.position.y = baseY + 0.08 * lift;
      if (rig.torso) {
        rig.torso.rotation.y = -0.32 * lift + 0.64 * spinEase;
        rig.torso.rotation.x = 0.08 * lift;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.28 * lift;
        rig.rightArm.rotation.z = 0.52 * lift;
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = -0.38 * lift;
      }
      if (rig.weaponPivot) {
        // 1 vuelta completa (360° = 2π) girando sobre el centro de la mano sin despegarse jamás
        rig.weaponPivot.rotation.x = -Math.PI * 2 * spinEase;
        rig.weaponPivot.rotation.z = 0.28 * lift;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.45 * lift;
        rig.leftArm.rotation.z = -0.62 * lift;
      }
      capeWind = 16;
      capeAmp = 0.13;
      capeTrail = 0.32 * lift;
      capeSway = -0.2 * lift;
    } else if (combo === 2) {
      // TIEMPO 3: SWING HORIZONTAL AMPLIO DE 180° (Preparación a la derecha -> barrido horizontal lento y legible -> pausa final)
      let coil = 0;
      let sweep = 0;
      if (t < 0.28) {
        coil = Math.sin((t / 0.28) * Math.PI * 0.5);
      } else if (t < 0.7) {
        const k = (t - 0.28) / 0.42;
        sweep = 1 - Math.pow(1 - k, 2.6);
        coil = 1 - sweep;
      } else {
        const k = (t - 0.7) / 0.3;
        sweep = 1 - k * k * 0.35;
      }

      const arc = Math.sin(t * Math.PI);
      motionRoot.position.y = baseY + 0.06 * arc;
      if (rig.torso) {
        rig.torso.rotation.y = -0.95 * coil + 1.05 * sweep;
        rig.torso.rotation.x = 0.16 * arc;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.42 * (coil + sweep * 0.95);
        rig.rightArm.rotation.y = -0.92 * coil + 1.2 * sweep;
        rig.rightArm.rotation.z = 0.98 * coil - 0.45 * sweep;
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = -0.12;
      }
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = 0.06;
        rig.weaponPivot.rotation.z = -1.48 * coil + 0.38 * sweep;
      }
      if (rig.spearSlide) {
        rig.spearSlide.position.y = 0.14 * arc;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = 0.42 * coil - 0.72 * sweep;
        rig.leftArm.rotation.z = -0.55 * arc;
      }
      capeWind = 18;
      capeAmp = 0.15;
      capeTrail = 0.34 * arc;
      capeSway = (sweep - coil) * 0.3;
    } else {
      // TIEMPO 1: ESTOCADA PROFUNDA SOSTENIDA (Retroceso claro -> proyección lineal sostenida -> retorno)
      let windup = 0;
      let thrust = 0;
      if (t < 0.28) {
        windup = Math.sin((t / 0.28) * Math.PI * 0.5);
      } else if (t < 0.52) {
        const ease = 1 - Math.pow(1 - (t - 0.28) / 0.24, 3);
        windup = 1 - ease;
        thrust = ease;
      } else if (t < 0.72) {
        // Breve sostén en máxima extensión para que la estocada se aprecie nítidamente
        thrust = 1;
      } else {
        const k = (t - 0.72) / 0.28;
        thrust = 1 - k * k;
      }

      motionRoot.position.z = 0.26 * thrust - 0.1 * windup;
      if (rig.torso) {
        rig.torso.rotation.y = -0.65 * windup + 0.62 * thrust;
        rig.torso.rotation.x = -0.08 * windup + 0.32 * thrust;
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.98 * windup - 1.62 * thrust;
        rig.rightArm.rotation.z = 0.22 * windup + 0.04 * thrust;
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = -1.35 * windup - 0.04 * thrust;
      }
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = 0.52 * windup + 0.02 * thrust;
      }
      if (rig.spearSlide) {
        // Deslizamiento realista de la mano a lo largo de la empuñadura de cuero (dentro de ±0.22 m)
        rig.spearSlide.position.y = -0.18 * windup + 0.24 * thrust;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.78 * windup + 0.86 * thrust;
        rig.leftArm.rotation.z = -0.22 - 0.38 * thrust;
      }
      capeWind = 15;
      capeAmp = 0.12;
      capeTrail = 0.32 * thrust;
    }
  }

  animateCapeCloth(capeWind, capeAmp, capeTrail, capeSway);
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
    ultReady = false,
    voidBladeActive = false,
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

  // Estados reactivos visuales de Tsuki (ojos carmesí al 100% Perihelio + hoja índigo en Filo del Vacío, 0 GC)
  if (characterId === 'tsuki' && rig.eyeGlowMat) {
    if (ultReady || voidBladeActive || ultProgress > 0) {
      const pulse = 1.9 + Math.sin(time * 9) * 0.45;
      rig.eyeGlowMat.color.setHex(0xff384c);
      rig.eyeGlowMat.emissive.setHex(0xff142c);
      rig.eyeGlowMat.emissiveIntensity = pulse;
    } else {
      rig.eyeGlowMat.color.setHex(0xdce4f2);
      rig.eyeGlowMat.emissive.setHex(0x6b7c9e);
      rig.eyeGlowMat.emissiveIntensity = 0.65;
    }
  }
  if (characterId === 'tsuki' && rig.bladeAuraMat) {
    if (voidBladeActive || ultProgress > 0) {
      rig.bladeAuraMat.emissive.setHex(0x6366f1);
      rig.bladeAuraMat.emissiveIntensity = 1.45 + Math.sin(time * 14) * 0.35;
    } else {
      rig.bladeAuraMat.emissive.setHex(0x000000);
      rig.bladeAuraMat.emissiveIntensity = 0;
    }
  }
  if (characterId === 'vaelen' && rig.bladeFireMat) {
    rig.bladeFireMat.uniforms.uTime.value = time;
    const atkBoost =
      attackProgress > 0
        ? Math.sin(attackProgress * Math.PI) * 1.45
        : spinProgress > 0
          ? 1.55
          : ultProgress > 0
            ? 1.8
            : 0;
    rig.bladeFireMat.uniforms.uIntensity.value = 0.36 + atkBoost + Math.sin(time * 9) * 0.08;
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

  // Delegación al animador de máximo nivel exclusivo de Tsuki (0 GC, IK a 2 manos, inercia, alas y envaine)
  if (characterId === 'tsuki') {
    animateTsukiRig(rig, motionRoot, baseY, opts);
    applyMotionCraftPostPass(rig, motionRoot, {
      characterId,
      isMoving,
      speedRatio: opts.speedRatio,
      moveForwardDot: opts.moveForwardDot,
      moveRightDot: opts.moveRightDot,
      rootYaw: opts.rootYaw,
      attackProgress,
      spinProgress,
      dodgeProgress,
      ultProgress,
      hitFlash,
      hitDirLocalX: opts.hitDirLocalX,
      hitDirLocalZ: opts.hitDirLocalZ,
      dt,
    });
    return;
  }

  // Delegación al animador procedural exclusivo de Jayce (modelo .glb skinned AAA o fallback procedural)
  if (characterId === 'jayce') {
    const isExtSkinned = Boolean(rig.skinnedPose);
    if (isExtSkinned) {
      animateExternalSkinnedJayce(rig, motionRoot, baseY, opts);
    } else {
      animateJayceRig(rig, motionRoot, baseY, opts);
    }
    applyMotionCraftPostPass(rig, motionRoot, {
      characterId,
      isMoving,
      speedRatio: opts.speedRatio,
      moveForwardDot: opts.moveForwardDot,
      moveRightDot: opts.moveRightDot,
      rootYaw: opts.rootYaw,
      attackProgress,
      spinProgress,
      dodgeProgress,
      ultProgress,
      hitFlash,
      hitDirLocalX: opts.hitDirLocalX,
      hitDirLocalZ: opts.hitDirLocalZ,
      dt,
      isExternalSkinned: isExtSkinned,
    });
    return;
  }

  // Ocultar la hoz normal de Vaelen mientras la Hoz Milagrosa Dorada toma protagonismo
  if (rig.weaponPivot && characterId === 'vaelen') {
    rig.weaponPivot.visible = !(ultProgress > 0 && ultProgress < 0.9);
  }

  // ==========================================================================
  // 0. POSE CINEMATOGRÁFICA DE ULTIMATE (Perihelio: carga + detonación + aterrizaje suave)
  // ==========================================================================
  const ultPoseEnd = characterId === 'vaelen' ? 0.98 : characterId === 'lyra' ? 0.66 : 0.54;
  if (ultProgress > 0 && ultProgress < ultPoseEnd && characterId) {
    if (characterId === 'lyra') {
      // Lyra — Coreografía etérea biomecánica (solsticio-motion-craft):
      // #7 Anticipation (0.00..0.12 repliegue arcano) -> Ascensión + #8 Hang Time (0.12..0.49) ->
      // #12 Kinetic Chain al detonar (0.42..0.52) -> #9 Landing Recovery grácil (0.50..0.66)
      const gatherT = ultProgress < 0.12 ? Math.sin((ultProgress / 0.12) * Math.PI) : 0;
      const hangArc = applyHangTimeCurve(clamp01((ultProgress - 0.08) / 0.46), 0.34, 0.82);
      const releaseRaw = clamp01((ultProgress - 0.41) / 0.14);
      const relHip = easeOutCubic(kineticLag(releaseRaw, 0.0, 0.72));
      const relTorso = easeOutCubic(kineticLag(releaseRaw, 0.08, 0.78));
      const relArms = easeOutCubic(kineticLag(releaseRaw, 0.16, 0.82));
      const landT = ultProgress > 0.5 ? clamp01((ultProgress - 0.5) / 0.16) : 0;
      const landSoft = landT > 0 ? Math.sin(landT * Math.PI) : 0;
      const hold = 1 - easeOutCubic(landT);

      motionRoot.position.y =
        baseY - 0.12 * gatherT + (0.86 * hangArc + Math.sin(time * 6.5) * 0.045) * hold - 0.11 * landSoft;
      motionRoot.rotation.x = 0.12 * gatherT + (-0.16 * hangArc - 0.1 * relTorso) * hold + 0.1 * landSoft;
      motionRoot.rotation.y = (0.38 * relHip - 0.12 * gatherT) * hold;

      if (rig.torso) {
        rig.torso.rotation.x = 0.14 * gatherT + (-0.12 * hangArc - 0.12 * relTorso) * hold + 0.12 * landSoft;
        rig.torso.rotation.y = (-0.18 * (1 - relTorso) + 0.28 * relTorso) * hangArc * hold;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.1 * gatherT - 0.14 * relTorso * hold;
        rig.head.rotation.y = -0.16 * relTorso * hold;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = (0.22 * gatherT - 0.72 * hangArc - 0.35 * relArms) * hold;
        rig.leftArm.rotation.z = (0.18 * gatherT - 1.18 * hangArc - 0.32 * relArms) * hold;
      }
      if (rig.leftForearm) {
        rig.leftForearm.rotation.x = -0.35 * hangArc * hold;
      }
      if (rig.rightArm) {
        // Brazo derecho hacia afuera y arriba canalizando el báculo astrolabio sin cruzar el torso
        rig.rightArm.rotation.x = (-0.95 * hangArc - 0.42 * relArms) * hold;
        rig.rightArm.rotation.z = (0.54 * hangArc + 0.28 * relArms) * hold;
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = (-0.34 * hangArc + 0.12 * relArms) * hold;
      }
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = (0.78 * hangArc + 0.24 * relArms) * hold;
        rig.weaponPivot.rotation.z = (-0.62 * hangArc - 0.14 * relArms) * hold;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.22 * gatherT + 0.24 * hangArc * hold - 0.28 * landSoft;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.42 * gatherT + 0.22 * hangArc * hold + 0.56 * landSoft;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.14 * gatherT - 0.18 * hangArc * hold - 0.22 * landSoft;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.34 * gatherT + 0.16 * hangArc * hold + 0.48 * landSoft;
      if (rig.cape) rig.cape.rotation.x = (0.88 * hangArc + 0.35 * relArms + Math.sin(time * 10) * 0.1) * hold + 0.45 * landSoft;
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
      // Vaelen — Coreografía biomecánica (solsticio-motion-craft):
      // #7 Anticipation (0.00..0.11 crouch acorazado) -> Ascensión + #8 Hang Time (0.11..0.76) ->
      // #12 Kinetic Chain (cadera -> torso -> brazo al cielo) -> #9 Landing Recovery (0.76..0.98 rodillas absorben)
      const crouchT = ultProgress < 0.11 ? Math.sin((ultProgress / 0.11) * Math.PI) : 0;
      const hangArc = applyHangTimeCurve(clamp01((ultProgress - 0.08) / 0.72), 0.24, 0.78);
      const skyHip = easeInOutCubic(kineticLag(clamp01((ultProgress - 0.22) / 0.2), 0.0, 0.75));
      const skyTorso = easeInOutCubic(kineticLag(clamp01((ultProgress - 0.22) / 0.2), 0.08, 0.78));
      const skyArm = easeInOutCubic(kineticLag(clamp01((ultProgress - 0.22) / 0.2), 0.16, 0.82));
      const landT = ultProgress > 0.78 ? clamp01((ultProgress - 0.78) / 0.2) : 0;
      const landAbsorb = landT > 0 ? Math.sin(landT * Math.PI) : 0;
      const activeWeight = 1 - easeOutCubic(landT);

      motionRoot.position.y =
        baseY - 0.22 * crouchT + (1.58 * hangArc + Math.sin(time * 5.0) * 0.045) * activeWeight - 0.22 * landAbsorb;
      motionRoot.rotation.x = 0.2 * crouchT + (-0.15 * hangArc + 0.08 * skyTorso) * activeWeight + 0.18 * landAbsorb;
      motionRoot.rotation.y = (skyHip * 0.22 + Math.sin(ultProgress * Math.PI * 1.4) * 0.16) * activeWeight;
      motionRoot.rotation.z = 0;

      if (rig.torso) {
        rig.torso.rotation.x = 0.22 * crouchT + (-0.1 * hangArc + 0.06 * skyTorso) * activeWeight + 0.2 * landAbsorb;
        rig.torso.rotation.y = -0.18 * skyTorso * activeWeight;
      }
      if (rig.head) {
        rig.head.rotation.x = -0.16 * crouchT - 0.12 * skyArm * activeWeight - 0.12 * landAbsorb;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.45 * crouchT + 0.26 * hangArc * activeWeight - 0.42 * landAbsorb;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.78 * crouchT + 0.18 * hangArc * activeWeight + 0.82 * landAbsorb;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.32 * crouchT - 0.18 * hangArc * activeWeight - 0.34 * landAbsorb;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.65 * crouchT + 0.14 * hangArc * activeWeight + 0.72 * landAbsorb;

      const rightLower = clamp01((ultProgress - 0.36) / 0.16);
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -2.85 * hangArc * (1 - rightLower * 0.65) * activeWeight;
        rig.rightArm.rotation.z = (0.2 + rightLower * 0.42) * hangArc * activeWeight;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = (-0.52 * hangArc - 2.38 * skyArm) * activeWeight;
        rig.leftArm.rotation.z = (-0.42 * hangArc + 0.24 * skyArm) * activeWeight;
      }
      if (rig.cape) {
        rig.cape.rotation.x = 0.16 + (0.82 * hangArc + Math.sin(time * 8.5) * 0.1) * activeWeight + 0.48 * landAbsorb;
      }
    }
    if (rig.spinner) rig.spinner.rotation.y = time * 14;
    if (rig.halo) rig.halo.rotation.z = time * 3.5;
    applyMotionCraftPostPass(rig, motionRoot, {
      characterId,
      isMoving,
      speedRatio: opts.speedRatio,
      moveForwardDot: opts.moveForwardDot,
      moveRightDot: opts.moveRightDot,
      rootYaw: opts.rootYaw,
      attackProgress,
      spinProgress,
      dodgeProgress,
      ultProgress,
      hitFlash,
      hitDirLocalX: opts.hitDirLocalX,
      hitDirLocalZ: opts.hitDirLocalZ,
      dt,
    });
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
        // #9 Landing Recovery: absorción de peso en rodillas al salir del roll
        const p = easeOutCubic((t - 0.78) / 0.22);
        const kneeAbsorb = Math.sin(p * Math.PI);
        rollX = Math.PI * 2;
        tuck = 0.75 * (1 - p) + kneeAbsorb * 0.24;
        dropY = -0.22 * (1 - p) - kneeAbsorb * 0.14;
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
    applyMotionCraftPostPass(rig, motionRoot, {
      characterId,
      isMoving,
      speedRatio: opts.speedRatio,
      moveForwardDot: opts.moveForwardDot,
      moveRightDot: opts.moveRightDot,
      rootYaw: opts.rootYaw,
      attackProgress,
      spinProgress,
      dodgeProgress,
      ultProgress,
      hitFlash,
      hitDirLocalX: opts.hitDirLocalX,
      hitDirLocalZ: opts.hitDirLocalZ,
      dt,
    });
    return;
  }

  // ==========================================================================
  // 2. IDLE REALISTA Y LOCOMOCIÓN DIFERENCIADA POR HÉROE (#1 Gait, #3 Counter-Rotation, #6 Stride Warping)
  // ==========================================================================
  const spdRatio = opts.speedRatio ?? (isMoving ? 1.0 : 0.0);

  if (characterId === 'vaelen') {
    if (isMoving) {
      const g = computeGait(walkPhase, spdRatio, 'heavy', GAIT_SCRATCH);
      const s = Math.sin(walkPhase);
      const bounce = Math.abs(s);
      motionRoot.position.y = baseY - 0.04 + g.hipY;
      motionRoot.position.x = g.hipSwayX;
      motionRoot.rotation.y = g.hipYaw;
      motionRoot.rotation.z = -s * 0.042 * g.strideAmp;
      if (rig.torso) {
        rig.torso.rotation.x = g.forwardLean + bounce * 0.04;
        rig.torso.rotation.y = -0.1 + g.counterTorsoYaw;
        rig.torso.rotation.z = s * 0.038 * g.strideAmp;
      }
      if (rig.head) {
        rig.head.rotation.x = -g.forwardLean * 0.82;
        rig.head.rotation.y = 0.1 + g.headStabilizeYaw;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = g.leftThighX;
      if (rig.rightLeg) rig.rightLeg.rotation.x = g.rightThighX;
      if (rig.leftShin) rig.leftShin.rotation.x = g.leftShinX;
      if (rig.rightShin) rig.rightShin.rotation.x = g.rightShinX;

      if (rig.weaponPivot) {
        rig.weaponPivot.position.set(-0.44, 0.1 + bounce * 0.03, 0.04 + s * 0.06 * g.strideAmp);
        rig.weaponPivot.rotation.set(0.18, -1.48 + s * 0.06, 0.22);
        lockVaelenHandsToScythe(rig, 0.06, null);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = s * 0.68 * g.strideAmp - 0.16;
        rig.rightArm.rotation.z = 0.18;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.78 - Math.max(0, s) * 0.28 * g.strideAmp;
      if (rig.cape) {
        rig.cape.rotation.x = 0.56 + bounce * 0.24 * g.strideAmp;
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
      const g = computeGait(walkPhase * 1.12, spdRatio, 'light', GAIT_SCRATCH);
      const s = Math.sin(walkPhase * 1.12);
      const bounce = Math.abs(s);
      motionRoot.position.y = baseY - 0.09 + g.hipY;
      motionRoot.position.x = g.hipSwayX;
      motionRoot.rotation.y = g.hipYaw;
      motionRoot.rotation.z = -s * 0.048 * g.strideAmp;
      if (rig.torso) {
        rig.torso.rotation.x = g.forwardLean + 0.08 + bounce * 0.05;
        rig.torso.rotation.y = g.counterTorsoYaw;
      }
      if (rig.head) {
        rig.head.rotation.x = -g.forwardLean * 0.92;
        rig.head.rotation.y = g.headStabilizeYaw;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = g.leftThighX;
      if (rig.rightLeg) rig.rightLeg.rotation.x = g.rightThighX;
      if (rig.leftShin) rig.leftShin.rotation.x = g.leftShinX + 0.08;
      if (rig.rightShin) rig.rightShin.rotation.x = g.rightShinX + 0.08;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.58 - s * 0.38 * g.strideAmp;
        rig.leftArm.rotation.z = -0.18;
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = -1.05;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = 0.55 + s * 0.32 * g.strideAmp;
        rig.rightArm.rotation.z = 0.24;
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.45;
      if (rig.weaponPivot) rig.weaponPivot.rotation.x = 0.35;
      if (rig.cape) {
        rig.cape.rotation.x = 0.68 + bounce * 0.26 * g.strideAmp;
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
      // Juicio del Solsticio: #7 Anticipation -> #8 Hang Time en ápex -> #12 Kinetic Chain -> #9 Landing Recovery + #10 Motion Warping
      const warpReach = computeMotionWarpFactor(opts.targetDist, 3.2, 0.72, 1.32);
      const hangArc = applyHangTimeCurve(bp, 0.34, 0.48);
      let rArmX = -0.42;
      let torsoX = 0.08;
      let torsoY = 0;
      let hipYaw = 0;
      let weapX = 0.72;
      let yOff = 0;
      let zOff = 0;
      let kneeFlex = 0.12;

      if (bp < 0.48) {
        // #7 Anticipation + #8 Hang Time: agacha rodillas al iniciar el alzado y suspende el hacha en el ápex
        const rise = easeOutCubic(clamp01(bp / 0.34));
        const crouch = Math.sin(clamp01(bp / 0.26) * Math.PI);
        rArmX = lerp(-0.42, -2.82, rise) - (hangArc > 1 ? (hangArc - 1) * 1.4 : 0);
        torsoX = lerp(0.08, -0.32, rise);
        torsoY = lerp(0, -0.26, rise);
        hipYaw = lerp(0, -0.14, rise);
        weapX = lerp(0.72, 0.22, rise);
        yOff = -0.1 * crouch + 0.2 * rise + (hangArc > 1 ? (hangArc - 1) * 0.6 : 0);
        kneeFlex = 0.16 + crouch * 0.38;
      } else if (bp < 0.72) {
        // #12 Kinetic Chain: cadera -> torso -> brazo -> hacha caen con desfase secuencial y #10 Motion Warping
        const swingT = (bp - 0.48) / 0.24;
        const pHip = easeInOutCubic(kineticLag(swingT, 0.0, 0.72));
        const pTorso = easeInOutCubic(kineticLag(swingT, 0.06, 0.76));
        const pArm = easeInOutCubic(kineticLag(swingT, 0.12, 0.8));
        const pWeap = easeInOutCubic(kineticLag(swingT, 0.18, 0.82));
        hipYaw = lerp(-0.14, 0.2, pHip);
        torsoX = lerp(-0.32, 0.52, pTorso);
        torsoY = lerp(-0.26, 0.28, pTorso);
        rArmX = lerp(-2.82, -0.06, pArm);
        weapX = lerp(0.22, 1.64, pWeap);
        yOff = lerp(0.2, -0.2, pTorso);
        zOff = 0.26 * warpReach * Math.sin(pHip * Math.PI);
        kneeFlex = lerp(0.16, 0.56, pTorso);
      } else {
        // #9 Landing Recovery: rodillas absorben el impacto del hachazo y remontan con peso
        const recT = (bp - 0.72) / 0.28;
        const p = easeOutCubic(recT);
        const rebound = Math.sin(recT * Math.PI) * 0.14;
        hipYaw = lerp(0.2, 0, p);
        torsoX = lerp(0.52, 0.08, p) + rebound * 0.35;
        torsoY = lerp(0.28, 0, p);
        rArmX = lerp(-0.06, -0.42, p);
        weapX = lerp(1.64, 0.72, p) + rebound * 0.45;
        yOff = lerp(-0.2, 0, p) - rebound * 0.4;
        zOff = lerp(0.08 * warpReach, 0, p);
        kneeFlex = lerp(0.56, 0.14, p) + rebound * 0.85;
      }

      motionRoot.position.y = baseY + yOff;
      motionRoot.position.z = zOff;
      motionRoot.rotation.y = hipYaw;
      if (rig.torso) {
        rig.torso.rotation.x = torsoX;
        rig.torso.rotation.y = torsoY;
      }
      if (rig.head) {
        rig.head.rotation.x = -torsoX * 0.52;
        rig.head.rotation.y = -torsoY * 0.55;
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.32 - kneeFlex * 0.42;
      if (rig.leftShin) rig.leftShin.rotation.x = kneeFlex;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.28 - kneeFlex * 0.28;
      if (rig.rightShin) rig.rightShin.rotation.x = kneeFlex * 0.85;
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
      if (rig.cape) rig.cape.rotation.x = 0.4 + Math.sin(bp * Math.PI) * 0.72;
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
      // Embestida del Eclipse (Tajo final 360°): #10 Motion Warping + #12 Kinetic Chain + #9 Landing Recovery en rodillas
      const warpReach = computeMotionWarpFactor(opts.targetDist, 3.0, 0.7, 1.3);
      const pHip = easeOutCubic(kineticLag(bp, 0.0, 0.76));
      const pTorso = easeOutCubic(kineticLag(bp, 0.06, 0.8));
      const pWeap = easeOutCubic(kineticLag(bp, 0.12, 0.84));
      const settle = bp > 0.7 ? Math.sin(((bp - 0.7) / 0.3) * Math.PI) : 0;

      motionRoot.position.y = baseY - 0.08 * (1 - pHip) - settle * 0.14;
      motionRoot.position.z = 0.24 * warpReach * Math.sin(pHip * Math.PI);
      motionRoot.rotation.y = pHip * Math.PI * 2;
      if (rig.torso) {
        rig.torso.rotation.x = 0.24 * (1 - pTorso * 0.45) + settle * 0.12;
        rig.torso.rotation.y = lerp(-0.32, 0.52, pTorso);
      }
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.26 - settle * 0.28;
      if (rig.leftShin) rig.leftShin.rotation.x = 0.24 + settle * 0.52;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.22 - settle * 0.22;
      if (rig.rightShin) rig.rightShin.rotation.x = 0.2 + settle * 0.44;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = lerp(-0.85, -1.35, pTorso);
        rig.rightArm.rotation.z = lerp(0.75, 1.18, pTorso);
      }
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.22;
      if (rig.weaponPivot) rig.weaponPivot.rotation.set(lerp(1.22, 1.54, pWeap), lerp(-0.2, 0.4, pWeap), -0.15);
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.45;
        rig.leftArm.rotation.z = -0.85;
      }
      if (rig.cape) rig.cape.rotation.x = 1.18 * (1 - pHip * 0.35);
    } else if (bossAnimKind === 'solar_cross') {
      // Cruz del Solsticio: #8 Hang Time en el ápex + #9 Landing Recovery al descender
      const arc = applyHangTimeCurve(bp, 0.32, 0.64);
      const landSettle = bp > 0.78 ? Math.sin(((bp - 0.78) / 0.22) * Math.PI) : 0;
      motionRoot.position.y = baseY + 0.62 * arc - landSettle * 0.16;
      motionRoot.rotation.x = -0.16 * arc + landSettle * 0.14;
      if (rig.torso) {
        rig.torso.rotation.x = -0.18 * arc + landSettle * 0.16;
      }
      if (rig.head) rig.head.rotation.x = -0.22 * arc;
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.24 * arc - landSettle * 0.32;
      if (rig.leftShin) rig.leftShin.rotation.x = landSettle * 0.64;
      if (rig.rightLeg) rig.rightLeg.rotation.x = -0.16 * arc - landSettle * 0.26;
      if (rig.rightShin) rig.rightShin.rotation.x = landSettle * 0.56;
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
      // Marcha pesada de coloso del Solsticio (#1 Gait, #2 Foot Lock, #3 Counter-Rotation, #6 Stride Warping)
      if (isMoving) {
        const g = computeGait(walkPhase, spdRatio, 'boss', GAIT_SCRATCH);
        motionRoot.position.y = baseY + g.hipY + heave * 0.02;
        motionRoot.position.x = g.hipSwayX;
        motionRoot.rotation.x = g.forwardLean;
        motionRoot.rotation.y = g.hipYaw;
        motionRoot.rotation.z = -stride * 0.042 * g.strideAmp;
        if (rig.torso) {
          rig.torso.rotation.x = 0.07 + heave * 0.028;
          rig.torso.rotation.y = -0.1 + g.counterTorsoYaw;
        }
        if (rig.head) {
          rig.head.rotation.x = -0.06 - heave * 0.02;
          rig.head.rotation.y = 0.1 + g.headStabilizeYaw;
        }
        if (rig.leftLeg) rig.leftLeg.rotation.x = g.leftThighX;
        if (rig.rightLeg) rig.rightLeg.rotation.x = g.rightThighX;
        if (rig.leftShin) rig.leftShin.rotation.x = g.leftShinX;
        if (rig.rightShin) rig.rightShin.rotation.x = g.rightShinX;
        if (rig.rightArm) {
          rig.rightArm.rotation.x = -0.42 + stride * 0.2 * g.strideAmp + heave * 0.05;
          rig.rightArm.rotation.z = 0.34;
        }
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.64;
        if (rig.weaponPivot) rig.weaponPivot.rotation.set(0.72, 0.12, -0.26);
        if (rig.leftArm) {
          rig.leftArm.rotation.x = -0.48 - stride * 0.18 * g.strideAmp;
          rig.leftArm.rotation.z = -0.32;
        }
        if (rig.leftForearm) rig.leftForearm.rotation.x = -0.78 + heave * 0.08;
        if (rig.cape) {
          rig.cape.rotation.x = 0.26 + Math.abs(stride) * 0.2 * g.strideAmp + Math.sin(time * 2.6) * 0.05;
        }
      } else {
        // Guardia imperial en reposo del Arconte
        motionRoot.position.y = baseY + heave * 0.028;
        motionRoot.rotation.x = 0.03;
        if (rig.torso) {
          rig.torso.rotation.x = 0.04 + heave * 0.025;
          rig.torso.rotation.y = -0.1;
        }
        if (rig.head) {
          rig.head.rotation.x = -0.04 - heave * 0.015;
          rig.head.rotation.y = 0.1;
        }
        if (rig.leftLeg) rig.leftLeg.rotation.x = -0.08;
        if (rig.rightLeg) rig.rightLeg.rotation.x = 0.08;
        if (rig.leftShin) rig.leftShin.rotation.x = 0.12;
        if (rig.rightShin) rig.rightShin.rotation.x = 0.1;
        if (rig.rightArm) {
          rig.rightArm.rotation.x = -0.42 + heave * 0.04;
          rig.rightArm.rotation.z = 0.34;
        }
        if (rig.rightForearm) rig.rightForearm.rotation.x = -0.64;
        if (rig.weaponPivot) rig.weaponPivot.rotation.set(0.72, 0.12, -0.26);
        if (rig.leftArm) {
          rig.leftArm.rotation.x = -0.46 - heave * 0.03;
          rig.leftArm.rotation.z = -0.32;
        }
        if (rig.leftForearm) rig.leftForearm.rotation.x = -0.76 + heave * 0.06;
        if (rig.cape) rig.cape.rotation.x = 0.18 + Math.sin(time * 2.1) * 0.04;
      }
    }
  } else {
    if (isFloating) {
      motionRoot.position.y = baseY + 0.24 + Math.sin(time * 4.5 + walkPhase) * 0.14;
      motionRoot.rotation.x = 0.1;
    } else if (isMoving) {
      const g = computeGait(walkPhase, spdRatio, 'medium', GAIT_SCRATCH);
      const stride = Math.sin(walkPhase);
      motionRoot.position.y = baseY + g.hipY;
      motionRoot.position.x = g.hipSwayX;
      motionRoot.rotation.x = g.forwardLean * 0.55;
      motionRoot.rotation.y = g.hipYaw;
      if (rig.torso) rig.torso.rotation.y = g.counterTorsoYaw;
      if (rig.head) rig.head.rotation.y = g.headStabilizeYaw;
      if (rig.leftLeg) rig.leftLeg.rotation.x = g.leftThighX;
      if (rig.rightLeg) rig.rightLeg.rotation.x = g.rightThighX;
      if (rig.leftShin) rig.leftShin.rotation.x = g.leftShinX;
      if (rig.rightShin) rig.rightShin.rotation.x = g.rightShinX;
      if (rig.leftArm) rig.leftArm.rotation.x = -stride * 0.45 * g.strideAmp;
      if (rig.rightArm) rig.rightArm.rotation.x = stride * 0.35 * g.strideAmp;
      if (rig.cape) rig.cape.rotation.x = 0.26 + Math.abs(stride) * 0.2 * g.strideAmp;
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
      // #10 Motion Warping + #12 Kinetic Chain (cadera -> torso -> guadaña) + #9 Landing Recovery
      const warpReach = computeMotionWarpFactor(opts.targetDist, 2.3, 0.72, 1.35);
      let hipYaw = -0.06;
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
        hipYaw = lerp(-0.06, -0.32, p);
        torsoY = lerp(-0.06, -0.98, p);
        torsoX = lerp(0.07, -0.06, p);
        wx = lerp(-0.04, -0.2, p);
        wy = lerp(0.17, 0.25, p);
        wz = lerp(0.32, 0.2, p);
        rx = lerp(0.06, -1.45, p);
        ry = lerp(0.06, -0.95, p);
        rz = lerp(0.32, 0.04, p);
        lunge = -0.07 * p;
      } else if (t < 0.62) {
        const swingT = (t - 0.3) / 0.32;
        const pHip = easeInOutCubic(kineticLag(swingT, 0.0, 0.76));
        const pTorso = easeInOutCubic(kineticLag(swingT, 0.06, 0.8));
        const whip = easeInOutCubic(kineticLag(swingT, 0.14, 0.84));
        hipYaw = lerp(-0.32, 0.34, pHip);
        torsoY = lerp(-0.98, 1.08, pTorso);
        torsoX = lerp(-0.06, 0.26, pTorso);
        wx = lerp(-0.2, 0.14, pTorso);
        wy = lerp(0.25, 0.22, pTorso);
        wz = 0.24 + Math.sin(pTorso * Math.PI) * 0.18 * warpReach;
        rx = -1.48;
        ry = lerp(-0.95, 1.26, whip);
        rz = lerp(0.04, -0.1, whip);
        lunge = 0.12 * warpReach * Math.sin(pHip * Math.PI);
      } else {
        const p = easeOutCubic((t - 0.62) / 0.38);
        hipYaw = lerp(0.34, -0.06, p);
        torsoY = lerp(1.08, -0.06, p);
        torsoX = lerp(0.26, 0.07, p);
        wx = lerp(0.14, -0.04, p);
        wy = lerp(0.22, 0.17, p);
        wz = lerp(0.24, 0.32, p);
        rx = lerp(-1.48, 0.06, p);
        ry = lerp(1.26, 0.06, p);
        rz = lerp(-0.1, 0.32, p);
        lunge = 0.03 * warpReach * (1 - p);
      }

      motionRoot.position.y = baseY - 0.07 - Math.max(0, lunge) * 0.55;
      motionRoot.position.z = lunge;
      motionRoot.rotation.y = hipYaw;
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

  // Post-pass biomecánico unificado: #5 Additive Lean, #13 Active Ragdoll, #11 Inertialization y #4 Overlapping Action
  applyMotionCraftPostPass(rig, motionRoot, {
    characterId,
    isBoss,
    bossAnimKind,
    isMoving,
    speedRatio: opts.speedRatio,
    moveForwardDot: opts.moveForwardDot,
    moveRightDot: opts.moveRightDot,
    rootYaw: opts.rootYaw,
    attackProgress,
    spinProgress,
    dodgeProgress,
    ultProgress,
    hitFlash,
    hitDirLocalX: opts.hitDirLocalX,
    hitDirLocalZ: opts.hitDirLocalZ,
    dt,
  });
}
