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

  // Ocultar la hoz de mano de Vaelen mientras la Guadaña Sagrada toma protagonismo (reaparece suavemente al aterrizar)
  if (rig.weapon) {
    rig.weapon.visible = !(characterId === 'vaelen' && ultProgress > 0 && ultProgress < 0.9);
  }

  // Pose cinematográfica de Ultimate (Perihelio: carga + detonación + transición sutil a normalidad)
  if (ultProgress > 0) {
    const poseEnd = characterId === 'vaelen' ? 0.98 : characterId === 'lyra' ? 0.58 : 0.54;
    if (ultProgress < poseEnd) {
      rig.body.scale.set(1, 1, 1);

      if (characterId === 'lyra') {
        const chargePhase = Math.min(1, ultProgress / 0.42);
        const smoothCharge = Math.sin(chargePhase * Math.PI * 0.5);
        const descend = ultProgress > 0.47 ? Math.min(1, (ultProgress - 0.47) / 0.11) : 0;
        const hold = 1 - descend * descend;
        rig.body.position.y = (0.78 * smoothCharge + Math.sin(time * 7) * 0.05) * hold;
        rig.body.rotation.x = -0.14 * smoothCharge * hold;
        rig.body.rotation.y = (ultProgress > 0.42 ? 0.35 : 0) * hold;
        rig.body.rotation.z = 0;
        if (rig.leftArm) {
          rig.leftArm.rotation.x = -0.58 * smoothCharge * hold;
          rig.leftArm.rotation.z = 1.28 * smoothCharge * hold;
        }
        if (rig.rightArm) {
          rig.rightArm.rotation.x = -0.58 * smoothCharge * hold;
          rig.rightArm.rotation.z = -1.28 * smoothCharge * hold;
        }
        if (rig.leftLeg) rig.leftLeg.rotation.x = 0.22 * smoothCharge * hold;
        if (rig.rightLeg) rig.rightLeg.rotation.x = -0.18 * smoothCharge * hold;
        if (rig.cape) rig.cape.rotation.x = (0.85 * smoothCharge + Math.sin(time * 10) * 0.12) * hold;
      } else if (characterId === 'kael') {
        const chargePhase = Math.min(1, ultProgress / 0.36);
        const rise = ultProgress > 0.42 ? Math.min(1, (ultProgress - 0.42) / 0.12) : 0;
        const slam = Math.pow(chargePhase, 1.3) * (1 - rise * rise);
        rig.body.position.y = -0.24 * slam;
        rig.body.rotation.x = 0.46 * slam;
        rig.body.rotation.y = 0;
        rig.body.rotation.z = 0;
        if (rig.leftArm) { rig.leftArm.rotation.x = -1.18 * slam; rig.leftArm.rotation.z = 0.28 * slam; }
        if (rig.rightArm) { rig.rightArm.rotation.x = -1.18 * slam; rig.rightArm.rotation.z = -0.28 * slam; }
        if (rig.leftLeg) rig.leftLeg.rotation.x = -0.46 * slam;
        if (rig.rightLeg) rig.rightLeg.rotation.x = 0.46 * slam;
        if (rig.cape) rig.cape.rotation.x = 1.05 * slam;
      } else {
        // Vaelen — Coreografía de 5 pasos:
        // 1) Se eleva en el aire (0.00 -> 0.24)
        // 2) Extiende su hoz hacia arriba mientras crece y se vuelve dorada milagrosa (0.04 -> 0.30)
        // 3) Extiende su mano al cielo invocando la lluvia de guadañas (0.26 -> 0.42)
        // 4) Comanda los swipes celestes flotando majestuosamente (0.42 -> 0.78)
        // 5) Transición sutil y sedosa de regreso a la normalidad (0.78 -> 0.98)
        const riseT = Math.min(1, ultProgress / 0.24);
        const smoothRise = riseT * riseT * (3 - 2 * riseT);
        const skyHandT = Math.max(0, Math.min(1, (ultProgress - 0.24) / 0.14));
        const smoothSkyHand = skyHandT * skyHandT * (3 - 2 * skyHandT);
        const settleT = ultProgress > 0.78 ? Math.min(1, (ultProgress - 0.78) / 0.2) : 0;
        const smoothSettle = settleT * settleT * (3 - 2 * settleT);
        const activeWeight = 1 - smoothSettle;

        const hoverHeight = (1.58 * smoothRise + Math.sin(time * 5.2) * 0.055) * activeWeight;
        rig.body.position.y = hoverHeight;
        rig.body.rotation.x = (-0.14 * smoothRise + 0.06 * smoothSkyHand) * activeWeight;
        rig.body.rotation.y = Math.sin(ultProgress * Math.PI * 1.4) * 0.18 * activeWeight;
        rig.body.rotation.z = 0;

        if (rig.leftLeg) rig.leftLeg.rotation.x = 0.24 * smoothRise * activeWeight;
        if (rig.rightLeg) rig.rightLeg.rotation.x = -0.16 * smoothRise * activeWeight;

        // Brazo derecho: extiende la hoz hacia el cielo y luego baja con solemnidad tras lanzarla
        const rightLower = Math.max(0, Math.min(1, (ultProgress - 0.36) / 0.16));
        if (rig.rightArm) {
          const raiseX = -2.85 * smoothRise * (1 - rightLower * 0.65);
          rig.rightArm.rotation.x = raiseX * activeWeight;
          rig.rightArm.rotation.z = (-0.18 - rightLower * 0.42) * smoothRise * activeWeight;
        }

        // Brazo izquierdo: se extiende alto al cielo para convocar las guadañas doradas
        if (rig.leftArm) {
          const leftX = (-0.55 * smoothRise - 2.35 * smoothSkyHand) * activeWeight;
          const leftZ = (0.45 * smoothRise - 0.22 * smoothSkyHand) * activeWeight;
          rig.leftArm.rotation.x = leftX;
          rig.leftArm.rotation.z = leftZ;
        }

        if (rig.cape) {
          rig.cape.rotation.x = (0.14 + (0.76 * smoothRise + Math.sin(time * 8.5) * 0.1) * activeWeight);
        }
      }
      return;
    }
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
    rig.body.position.y = 0.26 + Math.sin(time * 4.2 + walkPhase) * 0.15;
    rig.body.rotation.x = 0.12 + Math.cos(time * 3.1 + walkPhase) * 0.05;
    rig.body.rotation.z = Math.sin(time * 2.8 + walkPhase) * 0.08;
  } else if (isMoving) {
    const stride = Math.sin(walkPhase);
    const bounce = Math.abs(stride);
    rig.body.position.y = bounce * 0.125;
    rig.body.rotation.x = 0.11 + bounce * 0.04;
    rig.body.rotation.z = stride * 0.055;
    if (rig.leftLeg) rig.leftLeg.rotation.x = stride * 0.74;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -stride * 0.74;
    if (rig.leftArm) {
      rig.leftArm.rotation.x = -stride * 0.52;
      rig.leftArm.rotation.z = 0.1 + bounce * 0.06;
    }
    if (rig.rightArm && attackProgress <= 0 && spinProgress <= 0) {
      rig.rightArm.rotation.x = stride * 0.42;
      rig.rightArm.rotation.z = -0.08 - bounce * 0.05;
    }
    if (rig.cape) rig.cape.rotation.x = 0.28 + bounce * 0.24 + Math.sin(time * 9) * 0.04;
  } else {
    const breath = Math.sin(time * 2.6);
    rig.body.position.y = breath * 0.032;
    rig.body.rotation.x = breath * 0.018;
    rig.body.rotation.z *= 0.82;
    if (rig.leftLeg) rig.leftLeg.rotation.x *= 0.82;
    if (rig.rightLeg) rig.rightLeg.rotation.x *= 0.82;
    if (rig.leftArm) {
      rig.leftArm.rotation.x *= 0.82;
      rig.leftArm.rotation.z = 0.08 + breath * 0.03;
    }
    if (rig.rightArm && attackProgress <= 0 && spinProgress <= 0) {
      rig.rightArm.rotation.x *= 0.82;
      rig.rightArm.rotation.z = -0.08 - breath * 0.03;
    }
    if (rig.cape) rig.cape.rotation.x = 0.12 + Math.sin(time * 2.2) * 0.05;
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
    const arc = Math.sin(t * Math.PI);
    if (characterId === 'lyra') {
      // Lyra: proyección arcana elegante con ligera elevación
      rig.body.position.y += arc * 0.14;
      rig.body.rotation.y = -0.35 + ease * 0.85;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.35 * arc;
        rig.rightArm.rotation.z = -0.25 * arc;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.85 * arc;
        rig.leftArm.rotation.z = 0.65 * arc;
      }
    } else if (characterId === 'kael') {
      // Kael: lanzamiento ágil con giro rápido de torso
      rig.body.rotation.y = -0.55 + ease * 1.3;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.55 * arc;
        rig.rightArm.rotation.z = -0.45 * arc;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = 0.45 * arc;
      }
    } else {
      // Vaelen: tajo pesado con inercia de hombros y capa
      rig.body.rotation.y = -0.88 + ease * 1.85;
      rig.body.rotation.x += arc * 0.14;
      if (rig.rightArm) {
        rig.rightArm.rotation.x = -1.38 * arc;
        rig.rightArm.rotation.z = -0.35 - arc * 0.95;
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = -0.55 * arc;
      }
      if (rig.cape) rig.cape.rotation.x += arc * 0.35;
    }
  } else {
    const runTwist = isMoving ? Math.sin(walkPhase) * 0.14 : 0;
    rig.body.rotation.y = rig.body.rotation.y * 0.78 + runTwist * 0.22;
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
