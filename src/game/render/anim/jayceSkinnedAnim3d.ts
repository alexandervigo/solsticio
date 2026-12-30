import type * as THREE from 'three';
import type { Rig3D } from '../materials3d';
import {
  applySkinnedDelta,
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  resetSkinnedPose,
  type AnimateRigOptions,
} from './animShared';

/**
 * Animador esquelético procedural 0 GC para el modelo AAA `.glb` de Jayce (UniRig 56 huesos).
 * Maneja postura heroica ateniense, carrera biomecánica, vuelo relámpago en dash,
 * combo acrobático de lanza en 3 fases y ultimate EXCELSIOR.
 */
export function animateExternalSkinnedJayce(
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
