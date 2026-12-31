import * as THREE from 'three';
import type { Rig3D } from './materials3d';
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  lockVaelenHandsToScythe,
  resetJoint,
  type AnimateRigOptions,
} from './anim/animShared';
import { animateJayceRig } from './anim/jayceAnim3d';
import { animateExternalSkinnedJayce } from './anim/jayceSkinnedAnim3d';
import { animateTsukiRig } from './anim/tsukiAnim3d';
import {
  applyHangTimeCurve,
  applyMotionCraftPostPass,
  computeGait,
  computeMotionWarpFactor,
  GAIT_SCRATCH,
  kineticLag,
} from './motionCraft3d';

export type { AnimateRigOptions };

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
