import * as THREE from 'three';
import type { Rig3D } from '../materials3d';
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  solveArmIK,
  type AnimateRigOptions,
} from './animShared';

const _tsukiMatA = new THREE.Matrix4();
const _tsukiMatB = new THREE.Matrix4();
const _tsukiPommel = new THREE.Vector3();
const _tsukiPoleL = new THREE.Vector3();
const _qOrigArm = new THREE.Quaternion();
const _qOrigFore = new THREE.Quaternion();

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
export function animateTsukiRig(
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
