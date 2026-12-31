import * as THREE from 'three';
import type { Rig3D } from '../materials3d';
import type { AnimateRigOptions } from './animShared';

/**
 * Animador procedural exclusivo de Jayce (Soberano del Relámpago).
 * Cero alocaciones por frame:
 * - Tela viva: ondulación por vértice en tiempo real sobre `capeGeo` (viento, carrera, vuelo, giro).
 * - Electricidad irregular: micro-rayos quebrados parpadeando de forma asincrónica en extremidades y lanza.
 * - Dash: vuelo horizontal relámpago con la lanza extendida al frente.
 * - Ataque en 3 tiempos reales de lanza: (0) Estocada profunda con desplazamiento de lanza,
 *   (1) Giro de lanza 720° en la mano, (2) Swing horizontal amplio de 180°.
 */
function animateJayceCapeCloth(
  rig: Rig3D,
  time: number,
  windSpeed: number,
  waveAmp: number,
  trailLift: number,
  swayBias = 0
): void {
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
}

export function animateJayceRig(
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
    animateJayceCapeCloth(rig, time, 18, 0.16, 0.38 * hold);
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
    animateJayceCapeCloth(rig, time, 26, 0.15, 0.55 * flight);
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

  animateJayceCapeCloth(rig, time, capeWind, capeAmp, capeTrail, capeSway);
}
