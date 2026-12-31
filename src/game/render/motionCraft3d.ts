import * as THREE from 'three';
import type { BossAnimKind } from '../core/entities';
import type { CharacterId } from '../types';
import type { Rig3D } from './materials3d';

/**
 * Solsticio Motion Craft — Motor biomecánico 0 GC por frame.
 * Implementa los 13 principios de `.agents/skills/solsticio-motion-craft/SKILL.md`:
 *  1. Gait (heel -> stance -> toe-off -> swing)
 *  2. Foot Locking (integración de fase por distancia real recorrida)
 *  3. Counter-Rotation (hombros contra caderas + estabilización de cabeza)
 *  4. Overlapping Action (resortes de 2º orden para capa, pelo, borlas, faldas, alas)
 *  5. Additive Lean (inclinación centrífuga en giros, aceleración y strafe)
 *  6. Stride Warping (estiramiento de zancada según speedRatio)
 *  7. Anticipation / 8. Hang Time / 9. Landing Recovery (curvas sin saltos)
 * 10. Motion Warping (ajuste de alcance según distancia al objetivo)
 * 11. Inertialization (decaimiento críticamente amortiguado 0 GC entre estados)
 * 12. Kinetic Chain (desfase pie -> cadera -> torso -> brazo -> arma)
 * 13. Active Ragdoll (pliegue físico direccional alrededor del golpe + recuperación muscular)
 */

export const INERTIA_CHANNELS = 28;

// Índices fijos de canales de Inertialization (0 GC, Float32Array plano)
const CH_ROOT_PY = 0;
const CH_ROOT_PZ = 1;
const CH_ROOT_RX = 2;
const CH_ROOT_RY = 3;
const CH_ROOT_RZ = 4;
const CH_TORSO_RX = 5;
const CH_TORSO_RY = 6;
const CH_TORSO_RZ = 7;
const CH_HEAD_RX = 8;
const CH_HEAD_RY = 9;
const CH_HEAD_RZ = 10;
const CH_LLEG_RX = 11;
const CH_LLEG_RZ = 12;
const CH_RLEG_RX = 13;
const CH_RLEG_RZ = 14;
const CH_LSHIN_RX = 15;
const CH_RSHIN_RX = 16;
const CH_LARM_RX = 17;
const CH_LARM_RZ = 18;
const CH_RARM_RX = 19;
const CH_RARM_RZ = 20;
const CH_LFORE_RX = 21;
const CH_RFORE_RX = 22;
const CH_WEAP_RX = 23;
const CH_WEAP_RY = 24;
const CH_WEAP_RZ = 25;
const CH_CAPE_RX = 26;
const CH_CAPE_RZ = 27;

/** Máscara de canales angulares que pueden dar vueltas de 2π (envolver delta en [-π, π]) */
function isWrapChannel(i: number): boolean {
  return i === CH_ROOT_RX || i === CH_ROOT_RY || i === CH_ROOT_RZ;
}

export interface MotionCraftState {
  // #11 Inertialization (buffers prealocados 0 GC)
  initialized: boolean;
  lastStateTag: number;
  chLast: Float32Array;
  chVel: Float32Array;
  chOff: Float32Array;
  chOffVel: Float32Array;

  // #5 Additive Lean
  yawInitialized: boolean;
  prevYaw: number;
  turnVel: number;
  leanRoll: number;
  leanPitch: number;
  prevSpeedRatio: number;

  // #2 Foot Locking & #6 Stride Warping
  worldPosInitialized: boolean;
  prevWorldX: number;
  prevWorldZ: number;
  lockedWalkPhase: number;
  smoothedSpeedRatio: number;
  footSettleBlend: number;

  // #4 Overlapping Action (springs de 2º orden)
  capeX: number;
  capeVelX: number;
  capeZ: number;
  capeVelZ: number;
  hairX: number;
  hairVelX: number;
  tasselX: number;
  tasselVelX: number;
  tasselZ: number;
  tasselVelZ: number;
  skirtLX: number;
  skirtLVel: number;
  skirtRX: number;
  skirtRVel: number;
  wingY: number;
  wingVelY: number;
  prevRootY: number;

  // #13 Active Ragdoll (pliegue físico direccional ante golpes)
  prevHitFlash: boolean;
  hitPitch: number;
  hitPitchVel: number;
  hitRoll: number;
  hitRollVel: number;
  hitYaw: number;
  hitYawVel: number;
  hitHeadPitch: number;
  hitHeadVel: number;
  hitKneeBuckle: number;
  hitKneeVel: number;
}

export interface GaitResult {
  leftThighX: number;
  rightThighX: number;
  leftShinX: number;
  rightShinX: number;
  hipY: number;
  hipSwayX: number;
  hipYaw: number;
  counterTorsoYaw: number;
  headStabilizeYaw: number;
  forwardLean: number;
  strideAmp: number;
}

/** Scratch prealocado para computeGait (0 GC) */
export const GAIT_SCRATCH: GaitResult = {
  leftThighX: 0,
  rightThighX: 0,
  leftShinX: 0,
  rightShinX: 0,
  hipY: 0,
  hipSwayX: 0,
  hipYaw: 0,
  counterTorsoYaw: 0,
  headStabilizeYaw: 0,
  forwardLean: 0,
  strideAmp: 1,
};

/** Scratch prealocado para targets de inertialization (0 GC) */
const _targetBuf = new Float32Array(INERTIA_CHANNELS);

export function createMotionCraftState(): MotionCraftState {
  return {
    initialized: false,
    lastStateTag: -1,
    chLast: new Float32Array(INERTIA_CHANNELS),
    chVel: new Float32Array(INERTIA_CHANNELS),
    chOff: new Float32Array(INERTIA_CHANNELS),
    chOffVel: new Float32Array(INERTIA_CHANNELS),

    yawInitialized: false,
    prevYaw: 0,
    turnVel: 0,
    leanRoll: 0,
    leanPitch: 0,
    prevSpeedRatio: 0,

    worldPosInitialized: false,
    prevWorldX: 0,
    prevWorldZ: 0,
    lockedWalkPhase: 0,
    smoothedSpeedRatio: 0,
    footSettleBlend: 0,

    capeX: 0,
    capeVelX: 0,
    capeZ: 0,
    capeVelZ: 0,
    hairX: 0,
    hairVelX: 0,
    tasselX: 0,
    tasselVelX: 0,
    tasselZ: 0,
    tasselVelZ: 0,
    skirtLX: 0,
    skirtLVel: 0,
    skirtRX: 0,
    skirtRVel: 0,
    wingY: 0.22,
    wingVelY: 0,
    prevRootY: 0,

    prevHitFlash: false,
    hitPitch: 0,
    hitPitchVel: 0,
    hitRoll: 0,
    hitRollVel: 0,
    hitYaw: 0,
    hitYawVel: 0,
    hitHeadPitch: 0,
    hitHeadVel: 0,
    hitKneeBuckle: 0,
    hitKneeVel: 0,
  };
}

export function ensureMotionCraftState(rig: Rig3D): MotionCraftState {
  if (!rig.motionCraft) {
    rig.motionCraft = createMotionCraftState();
  }
  return rig.motionCraft;
}

export function resetMotionCraftState(rig: Rig3D): void {
  const mc = rig.motionCraft;
  if (!mc) return;
  mc.initialized = false;
  mc.lastStateTag = -1;
  mc.chLast.fill(0);
  mc.chVel.fill(0);
  mc.chOff.fill(0);
  mc.chOffVel.fill(0);
  mc.yawInitialized = false;
  mc.turnVel = 0;
  mc.leanRoll = 0;
  mc.leanPitch = 0;
  mc.prevSpeedRatio = 0;
  mc.worldPosInitialized = false;
  mc.lockedWalkPhase = 0;
  mc.smoothedSpeedRatio = 0;
  mc.footSettleBlend = 0;
  mc.capeX = 0;
  mc.capeVelX = 0;
  mc.capeZ = 0;
  mc.capeVelZ = 0;
  mc.hairX = 0;
  mc.hairVelX = 0;
  mc.tasselX = 0;
  mc.tasselVelX = 0;
  mc.tasselZ = 0;
  mc.tasselVelZ = 0;
  mc.skirtLX = 0;
  mc.skirtLVel = 0;
  mc.skirtRX = 0;
  mc.skirtRVel = 0;
  mc.prevHitFlash = false;
  mc.hitPitch = 0;
  mc.hitPitchVel = 0;
  mc.hitRoll = 0;
  mc.hitRollVel = 0;
  mc.hitYaw = 0;
  mc.hitYawVel = 0;
  mc.hitHeadPitch = 0;
  mc.hitHeadVel = 0;
  mc.hitKneeBuckle = 0;
  mc.hitKneeVel = 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * #2 Foot Locking & #6 Stride Warping:
 * Integra la fase de paso a partir del desplazamiento REAL en mundo (Δdist / strideLen),
 * eliminando el patinaje de pies en enemigos y en el Arconte.
 */
export function updateWorldFootLock(
  mc: MotionCraftState,
  worldX: number,
  worldZ: number,
  strideLen: number,
  baseSpeedUnitsPerSec: number,
  dt: number
): { walkPhase: number; speedRatio: number; isMoving: boolean } {
  const safeDt = Math.max(dt, 0.001);
  if (!mc.worldPosInitialized) {
    mc.worldPosInitialized = true;
    mc.prevWorldX = worldX;
    mc.prevWorldZ = worldZ;
    mc.smoothedSpeedRatio = 0;
    return { walkPhase: mc.lockedWalkPhase, speedRatio: 0, isMoving: false };
  }
  const dx = worldX - mc.prevWorldX;
  const dz = worldZ - mc.prevWorldZ;
  mc.prevWorldX = worldX;
  mc.prevWorldZ = worldZ;

  const dist = Math.hypot(dx, dz);
  // Ignorar teleports (> 2.5u en un solo frame)
  const clampedDist = dist < 2.5 ? dist : 0;
  const instSpeed = clampedDist / safeDt;
  const rawRatio = clamp(instSpeed / Math.max(0.1, baseSpeedUnitsPerSec), 0, 2.2);
  const alpha = 1 - Math.exp(-12 * safeDt);
  mc.smoothedSpeedRatio += (rawRatio - mc.smoothedSpeedRatio) * alpha;

  // Stride warping: al acelerar, el paso se estira ligeramente (strideLen efectivo aumenta)
  // para que la frecuencia suba ~sqrt(speedRatio) y la amplitud se estire con speedRatio.
  const effectiveStride = strideLen * (0.85 + 0.25 * Math.min(1.6, mc.smoothedSpeedRatio));
  if (clampedDist > 0.0005) {
    mc.lockedWalkPhase += (clampedDist / Math.max(0.25, effectiveStride)) * Math.PI * 2;
  }

  return {
    walkPhase: mc.lockedWalkPhase,
    speedRatio: mc.smoothedSpeedRatio,
    isMoving: mc.smoothedSpeedRatio > 0.08,
  };
}

/**
 * #1 Gait (Heel -> Stance -> Toe-off -> Swing) + #3 Counter-Rotation + #6 Stride Warping.
 * Escribe en `out` (0 GC).
 */
export function computeGait(
  phase: number,
  speedRatio: number,
  weightClass: 'light' | 'medium' | 'heavy' | 'boss',
  out: GaitResult = GAIT_SCRATCH
): GaitResult {
  const sr = clamp(speedRatio, 0, 1.8);
  // #6 Stride Warping: zancada se estira al acelerar
  const amp = clamp(0.45 + sr * 0.62, 0.42, 1.38);

  // Fase asimétrica real:
  // sin(p) + 0.16*sin(2p) acelera el swing y prolonga ligeramente el contacto en stance (heel -> toe-off)
  const sL = Math.sin(phase) + 0.15 * Math.sin(phase * 2);
  const sR = Math.sin(phase + Math.PI) + 0.15 * Math.sin((phase + Math.PI) * 2);

  // Derivada aproximada para detectar swing (pie levantándose del suelo) vs stance (pie apoyado)
  const cL = Math.cos(phase);
  const cR = Math.cos(phase + Math.PI);

  // Heel strike: rodilla casi extendida al adelantar; Swing: rodilla se flexiona alto al despegar (toe-off)
  const swingL = Math.max(0, -cL);
  const swingR = Math.max(0, -cR);
  // Absorción de rodilla al recibir peso en heel-strike
  const absorbL = Math.max(0, Math.sin(phase - 0.55)) * 0.24;
  const absorbR = Math.max(0, Math.sin(phase + Math.PI - 0.55)) * 0.24;

  const thighScale =
    weightClass === 'boss' ? 0.5 : weightClass === 'heavy' ? 0.72 : weightClass === 'light' ? 0.84 : 0.78;
  const kneeScale =
    weightClass === 'boss' ? 0.58 : weightClass === 'heavy' ? 0.92 : weightClass === 'light' ? 1.05 : 0.96;

  out.leftThighX = sL * thighScale * amp - 0.08 * amp;
  out.rightThighX = sR * thighScale * amp - 0.08 * amp;
  out.leftShinX = 0.12 + swingL * kneeScale * amp + absorbL * amp;
  out.rightShinX = 0.12 + swingR * kneeScale * amp + absorbR * amp;

  // Cadera: desciende en mid-stance / heel-strike, sube en passing (doble frecuencia)
  const doubleFreq = Math.abs(Math.sin(phase));
  const dipAmp = weightClass === 'boss' ? 0.085 : weightClass === 'heavy' ? 0.075 : 0.068;
  out.hipY = (doubleFreq - 0.38) * dipAmp * amp;

  // Desplazamiento lateral hacia la pierna de apoyo
  const swayAmp = weightClass === 'boss' ? 0.055 : weightClass === 'heavy' ? 0.042 : 0.036;
  out.hipSwayX = -Math.sin(phase) * swayAmp * amp;

  // #3 Counter-Rotation: pelvis adelanta con la pierna, hombros giran en contra, cabeza estabiliza
  const hipYawAmp = weightClass === 'boss' ? 0.11 : weightClass === 'heavy' ? 0.13 : 0.15;
  const counterAmp = weightClass === 'boss' ? 0.17 : weightClass === 'heavy' ? 0.2 : 0.23;
  out.hipYaw = Math.sin(phase) * hipYawAmp * amp;
  out.counterTorsoYaw = -Math.sin(phase) * counterAmp * amp;
  out.headStabilizeYaw = Math.sin(phase) * counterAmp * 0.72 * amp;

  // Inclinación frontal escalada por velocidad
  const baseLean = weightClass === 'boss' ? 0.09 : weightClass === 'heavy' ? 0.2 : weightClass === 'light' ? 0.28 : 0.22;
  out.forwardLean = baseLean * clamp(0.55 + sr * 0.55, 0.4, 1.35);
  out.strideAmp = amp;
  return out;
}

/**
 * #8 Hang Time (adaptado sin saltos):
 * Sube con ease-out hasta `riseEnd`, flota/suspende dramáticamente entre `riseEnd` y `holdEnd`,
 * y cae con aceleración explosiva hasta `1.0`.
 */
export function applyHangTimeCurve(t: number, riseEnd = 0.36, holdEnd = 0.52): number {
  const x = clamp(t, 0, 1);
  if (x < riseEnd) {
    const p = x / Math.max(0.001, riseEnd);
    return 1 - (1 - p) * (1 - p) * (1 - p);
  }
  if (x < holdEnd) {
    // Micro-flotación en el ápex: ligera elevación residual para vender masa antes del desplome
    const p = (x - riseEnd) / Math.max(0.001, holdEnd - riseEnd);
    return 1.0 + Math.sin(p * Math.PI) * 0.06;
  }
  const p = (x - holdEnd) / Math.max(0.001, 1 - holdEnd);
  return 1.0 - p * p * p;
}

/**
 * #12 Kinetic Chain:
 * Desfasa una curva de ataque [0..1] por segmento (pie -> cadera -> torso -> hombro -> brazo -> arma).
 */
export function kineticLag(t: number, lag: number, span = 0.72): number {
  return clamp((t - lag) / Math.max(0.05, span), 0, 1);
}

/**
 * #10 Motion Warping:
 * Modula el alcance de una estocada, lunge o cleave según la distancia real al objetivo.
 */
export function computeMotionWarpFactor(
  targetDist: number | undefined,
  idealDist: number,
  minScale = 0.68,
  maxScale = 1.35
): number {
  if (targetDist === undefined || !Number.isFinite(targetDist) || targetDist <= 0) {
    return 1.0;
  }
  return clamp(targetDist / Math.max(0.25, idealDist), minScale, maxScale);
}

/** Scratch escalar 0 GC para integradores de resorte */
let _spPos = 0;
let _spVel = 0;

/** Resorte críticamente amortiguado (0 GC, incondicionalmente estable para cualquier dt) */
function dampSpring(
  cur: number,
  vel: number,
  target: number,
  halfLife: number,
  dt: number
): void {
  const y = (0.6931472 * 2) / Math.max(0.004, halfLife);
  const j0 = cur - target;
  const j1 = vel + j0 * y;
  const e = Math.exp(-y * dt);
  _spPos = e * (j0 + j1 * dt) + target;
  _spVel = e * (vel - j1 * y * dt);
}

/** Resorte subamortiguado de 2º orden para #4 Overlapping Action y #13 Active Ragdoll (0 GC) */
function stepSecondOrder(
  pos: number,
  vel: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number
): void {
  const safeDt = Math.min(dt, 0.033);
  const acc = (target - pos) * stiffness - vel * damping;
  _spVel = vel + acc * safeDt;
  _spPos = pos + _spVel * safeDt;
}

export interface MotionCraftPostOptions {
  characterId?: CharacterId;
  isBoss?: boolean;
  bossAnimKind?: BossAnimKind;
  isMoving: boolean;
  speedRatio?: number;
  moveForwardDot?: number;
  moveRightDot?: number;
  rootYaw?: number;
  attackProgress: number;
  spinProgress?: number;
  dodgeProgress?: number;
  ultProgress?: number;
  hitFlash: boolean;
  hitDirLocalX?: number;
  hitDirLocalZ?: number;
  dt: number;
  /** Si el rig usa ExternalSkinnedPose (ej. Jayce .glb), aplica lean/ragdoll sobre motionRoot y skips joint channels */
  isExternalSkinned?: boolean;
}

function computeStateTag(opts: MotionCraftPostOptions): number {
  if (opts.isBoss) {
    switch (opts.bossAnimKind) {
      case 'intro_throne_rise':
        return 10;
      case 'intro_shoulder_gaze':
        return 11;
      case 'intro_walk_drag':
        return 12;
      case 'intro_axe_empower':
        return 13;
      case 'spiral_cast':
        return 14;
      case 'axe_slam':
        return 15;
      case 'dash_charge':
        return 16;
      case 'dash_run':
        return 17;
      case 'dash_cleave':
        return 18;
      case 'solar_cross':
        return 19;
      default:
        return opts.isMoving ? 1 : 0;
    }
  }
  if ((opts.ultProgress ?? 0) > 0) return 5;
  if ((opts.dodgeProgress ?? 0) > 0) return 2;
  if ((opts.spinProgress ?? 0) > 0) return 3;
  if (opts.attackProgress > 0) return 4;
  return opts.isMoving ? 1 : 0;
}

function getInertialHalfLife(opts: MotionCraftPostOptions, prevTag: number, nextTag: number): number {
  if (opts.isBoss) {
    // Arconte: transiciones solemnes y pesadas entre patrones
    if (prevTag === 16 && nextTag === 17) return 0.055; // dash_charge -> dash_run rápido
    if (prevTag === 17 && nextTag === 18) return 0.05; // dash_run -> dash_cleave explosivo
    return 0.09;
  }
  // Héroes: reactivo al esquivar/atacar, sedoso al volver a idle/run
  if (nextTag === 2 || nextTag === 4) return 0.035;
  if (opts.characterId === 'vaelen') return 0.062;
  if (opts.characterId === 'lyra') return 0.072;
  if (opts.characterId === 'kael' || opts.characterId === 'tsuki') return 0.044;
  if (opts.characterId === 'jayce') return 0.05;
  return 0.055;
}

function getPoise(opts: MotionCraftPostOptions): number {
  if (opts.isBoss) return 0.28; // Arconte: micro-flinch colosal, no pierde su compostura
  if (opts.characterId === 'vaelen') return 0.55;
  if (opts.characterId === 'jayce') return 0.65;
  if (opts.characterId === 'lyra') return 0.9;
  if (opts.characterId === 'kael' || opts.characterId === 'tsuki') return 0.85;
  return 1.0; // Enemigos normales: se pliegan marcadamente alrededor del golpe
}

/**
 * Post-pass unificado de Solsticio Motion Craft (0 GC por frame).
 * Se ejecuta al final de `animateRig()` sobre la pose destino recién calculada:
 *   - #5 Additive Lean (giro + aceleración + strafe)
 *   - #13 Active Ragdoll (pliegue direccional ante golpes)
 *   - #11 Inertialization (fusión continua entre cualquier par de estados)
 *   - #4 Overlapping Action (resortes de 2º orden para capa, cabello, borlas, faldas y alas)
 */
export function applyMotionCraftPostPass(
  rig: Rig3D,
  motionRoot: THREE.Object3D,
  opts: MotionCraftPostOptions
): void {
  const mc = ensureMotionCraftState(rig);
  const dt = clamp(opts.dt > 0 ? opts.dt : 0.016, 0.001, 0.05);
  const speedRatio = opts.speedRatio ?? (opts.isMoving ? 1.0 : 0.0);
  const moveForwardDot = opts.moveForwardDot ?? 1.0;
  const moveRightDot = opts.moveRightDot ?? 0.0;

  // ==========================================================================
  // A. #5 ADDITIVE LEAN (Inclinación centrífuga en curvas + aceleración/frenado)
  // ==========================================================================
  const yaw = opts.rootYaw ?? rig.root.rotation.y;
  if (!mc.yawInitialized) {
    mc.yawInitialized = true;
    mc.prevYaw = yaw;
    mc.turnVel = 0;
  } else {
    const dYaw = wrapAngle(yaw - mc.prevYaw);
    mc.prevYaw = yaw;
    const rawTurnVel = clamp(dYaw / dt, -10, 10);
    const turnAlpha = 1 - Math.exp(-14 * dt);
    mc.turnVel += (rawTurnVel - mc.turnVel) * turnAlpha;
  }

  const speedAccel = clamp((speedRatio - mc.prevSpeedRatio) / dt, -6, 6);
  mc.prevSpeedRatio = speedRatio;

  const isActionLocked =
    (opts.dodgeProgress ?? 0) > 0 ||
    (opts.spinProgress ?? 0) > 0 ||
    (opts.ultProgress ?? 0) > 0 ||
    (opts.isBoss && opts.bossAnimKind && opts.bossAnimKind !== 'none' && opts.bossAnimKind !== 'intro_walk_drag');

  const leanScale = opts.isBoss ? 0.48 : opts.characterId === 'vaelen' ? 0.72 : 1.0;
  const targetLeanRoll = isActionLocked
    ? 0
    : clamp(
        (-mc.turnVel * 0.048 * Math.max(0.25, speedRatio) - moveRightDot * 0.11 * speedRatio) * leanScale,
        -0.28,
        0.28
      );
  const targetLeanPitch = isActionLocked
    ? 0
    : clamp(
        (speedAccel * 0.032 + (moveForwardDot < -0.25 ? -0.09 * speedRatio : 0)) * leanScale,
        -0.18,
        0.22
      );

  const leanAlpha = 1 - Math.exp(-11 * dt);
  mc.leanRoll += (targetLeanRoll - mc.leanRoll) * leanAlpha;
  mc.leanPitch += (targetLeanPitch - mc.leanPitch) * leanAlpha;

  motionRoot.rotation.z += mc.leanRoll;
  motionRoot.rotation.x += mc.leanPitch * 0.45;
  if (rig.torso) {
    rig.torso.rotation.z += mc.leanRoll * 0.55;
    rig.torso.rotation.x += mc.leanPitch * 0.65;
  }
  if (rig.head) {
    // La cabeza contra-nivela parcialmente el horizonte durante el giro
    rig.head.rotation.z -= mc.leanRoll * 0.42;
  }

  // ==========================================================================
  // B. #13 ACTIVE RAGDOLL (Pliegue físico direccional alrededor del golpe)
  // ==========================================================================
  const hitRisingEdge = opts.hitFlash && !mc.prevHitFlash;
  mc.prevHitFlash = opts.hitFlash;

  if (hitRisingEdge) {
    const poise = getPoise(opts);
    // Vector de impacto en espacio local del personaje (+Z frente, +X derecha)
    const hx = opts.hitDirLocalX ?? 0;
    const hz = opts.hitDirLocalZ ?? -1; // Por defecto golpe frontal empuja hacia atrás (-Z)
    // Impulso de pliegue: torso se dobla en torno al impacto y la cabeza da latigazo
    mc.hitPitchVel += (hz * 5.8 - 2.2) * poise;
    mc.hitRollVel += hx * 6.4 * poise;
    mc.hitYawVel += hx * 5.2 * poise;
    mc.hitHeadVel += (hz * 7.5 - 3.0) * poise;
    mc.hitKneeVel += 3.2 * poise;
  }

  const ragStiff = opts.isBoss ? 140 : 185;
  const ragDamp = opts.isBoss ? 18 : 16;

  stepSecondOrder(mc.hitPitch, mc.hitPitchVel, 0, ragStiff, ragDamp, dt);
  mc.hitPitch = clamp(_spPos, -0.58, 0.58);
  mc.hitPitchVel = _spVel;

  stepSecondOrder(mc.hitRoll, mc.hitRollVel, 0, ragStiff, ragDamp, dt);
  mc.hitRoll = clamp(_spPos, -0.52, 0.52);
  mc.hitRollVel = _spVel;

  stepSecondOrder(mc.hitYaw, mc.hitYawVel, 0, ragStiff, ragDamp, dt);
  mc.hitYaw = clamp(_spPos, -0.55, 0.55);
  mc.hitYawVel = _spVel;

  stepSecondOrder(mc.hitHeadPitch, mc.hitHeadVel, 0, ragStiff * 0.85, ragDamp * 0.9, dt);
  mc.hitHeadPitch = clamp(_spPos, -0.65, 0.65);
  mc.hitHeadVel = _spVel;

  stepSecondOrder(mc.hitKneeBuckle, mc.hitKneeVel, 0, ragStiff * 1.1, ragDamp * 1.1, dt);
  mc.hitKneeBuckle = clamp(_spPos, -0.05, 0.42);
  mc.hitKneeVel = _spVel;

  if (
    Math.abs(mc.hitPitch) > 0.001 ||
    Math.abs(mc.hitRoll) > 0.001 ||
    Math.abs(mc.hitKneeBuckle) > 0.001
  ) {
    motionRoot.position.y -= mc.hitKneeBuckle * 0.22;
    motionRoot.rotation.x += mc.hitPitch * 0.35;
    motionRoot.rotation.z += mc.hitRoll * 0.35;
    if (rig.torso) {
      rig.torso.rotation.x += mc.hitPitch * 0.85;
      rig.torso.rotation.z += mc.hitRoll * 0.85;
      rig.torso.rotation.y += mc.hitYaw * 0.7;
    }
    if (rig.head) {
      rig.head.rotation.x += mc.hitHeadPitch * 0.85;
      rig.head.rotation.z += mc.hitRoll * 0.4;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.z -= Math.abs(mc.hitPitch) * 0.45;
      rig.leftArm.rotation.x += mc.hitPitch * 0.35;
    }
    if (rig.rightArm) {
      rig.rightArm.rotation.z += Math.abs(mc.hitPitch) * 0.45;
      rig.rightArm.rotation.x += mc.hitPitch * 0.25;
    }
    if (rig.leftShin) rig.leftShin.rotation.x += mc.hitKneeBuckle * 0.65;
    if (rig.rightShin) rig.rightShin.rotation.x += mc.hitKneeBuckle * 0.65;
  }

  // ==========================================================================
  // C. #11 INERTIALIZATION (Fusión críticamente amortiguada entre estados)
  // ==========================================================================
  if (!opts.isExternalSkinned) {
    // 1. Leer pose destino recién calculada por `animateRig` en _targetBuf (0 GC)
    _targetBuf[CH_ROOT_PY] = motionRoot.position.y;
    _targetBuf[CH_ROOT_PZ] = motionRoot.position.z;
    _targetBuf[CH_ROOT_RX] = motionRoot.rotation.x;
    _targetBuf[CH_ROOT_RY] = motionRoot.rotation.y;
    _targetBuf[CH_ROOT_RZ] = motionRoot.rotation.z;
    _targetBuf[CH_TORSO_RX] = rig.torso ? rig.torso.rotation.x : 0;
    _targetBuf[CH_TORSO_RY] = rig.torso ? rig.torso.rotation.y : 0;
    _targetBuf[CH_TORSO_RZ] = rig.torso ? rig.torso.rotation.z : 0;
    _targetBuf[CH_HEAD_RX] = rig.head ? rig.head.rotation.x : 0;
    _targetBuf[CH_HEAD_RY] = rig.head ? rig.head.rotation.y : 0;
    _targetBuf[CH_HEAD_RZ] = rig.head ? rig.head.rotation.z : 0;
    _targetBuf[CH_LLEG_RX] = rig.leftLeg ? rig.leftLeg.rotation.x : 0;
    _targetBuf[CH_LLEG_RZ] = rig.leftLeg ? rig.leftLeg.rotation.z : 0;
    _targetBuf[CH_RLEG_RX] = rig.rightLeg ? rig.rightLeg.rotation.x : 0;
    _targetBuf[CH_RLEG_RZ] = rig.rightLeg ? rig.rightLeg.rotation.z : 0;
    _targetBuf[CH_LSHIN_RX] = rig.leftShin ? rig.leftShin.rotation.x : 0;
    _targetBuf[CH_RSHIN_RX] = rig.rightShin ? rig.rightShin.rotation.x : 0;
    _targetBuf[CH_LARM_RX] = rig.leftArm ? rig.leftArm.rotation.x : 0;
    _targetBuf[CH_LARM_RZ] = rig.leftArm ? rig.leftArm.rotation.z : 0;
    _targetBuf[CH_RARM_RX] = rig.rightArm ? rig.rightArm.rotation.x : 0;
    _targetBuf[CH_RARM_RZ] = rig.rightArm ? rig.rightArm.rotation.z : 0;
    _targetBuf[CH_LFORE_RX] = rig.leftForearm ? rig.leftForearm.rotation.x : 0;
    _targetBuf[CH_RFORE_RX] = rig.rightForearm ? rig.rightForearm.rotation.x : 0;
    _targetBuf[CH_WEAP_RX] = rig.weaponPivot ? rig.weaponPivot.rotation.x : 0;
    _targetBuf[CH_WEAP_RY] = rig.weaponPivot ? rig.weaponPivot.rotation.y : 0;
    _targetBuf[CH_WEAP_RZ] = rig.weaponPivot ? rig.weaponPivot.rotation.z : 0;
    _targetBuf[CH_CAPE_RX] = rig.cape ? rig.cape.rotation.x : 0;
    _targetBuf[CH_CAPE_RZ] = rig.cape ? rig.cape.rotation.z : 0;

    const stateTag = computeStateTag(opts);

    if (!mc.initialized) {
      mc.initialized = true;
      mc.lastStateTag = stateTag;
      for (let i = 0; i < INERTIA_CHANNELS; i++) {
        mc.chLast[i] = _targetBuf[i];
        mc.chVel[i] = 0;
        mc.chOff[i] = 0;
        mc.chOffVel[i] = 0;
      }
      mc.prevRootY = motionRoot.position.y;
    } else {
      const transitioned = stateTag !== mc.lastStateTag;
      const halfLife = getInertialHalfLife(opts, mc.lastStateTag, stateTag);
      mc.lastStateTag = stateTag;

      for (let i = 0; i < INERTIA_CHANNELS; i++) {
        const target = _targetBuf[i];
        if (transitioned) {
          let x0 = mc.chLast[i] - target;
          if (isWrapChannel(i)) {
            x0 = wrapAngle(x0);
          }
          // Acotar offset y velocidad inicial para evitar overshoots extremos
          x0 = clamp(x0, -2.4, 2.4);
          let v0 = clamp(mc.chVel[i], -12, 12);
          // Si velocidad apunta en el mismo sentido que el offset, anularla para transición limpia
          if (x0 * v0 > 0) v0 = 0;
          mc.chOff[i] = x0;
          mc.chOffVel[i] = v0;
        }

        // Decaer offset residual hacia 0 con resorte críticamente amortiguado
        let off = mc.chOff[i];
        let offV = mc.chOffVel[i];
        if (Math.abs(off) > 0.0004 || Math.abs(offV) > 0.001) {
          dampSpring(off, offV, 0, halfLife, dt);
          off = _spPos;
          offV = _spVel;
          mc.chOff[i] = off;
          mc.chOffVel[i] = offV;
        } else {
          off = 0;
          mc.chOff[i] = 0;
          mc.chOffVel[i] = 0;
        }

        const finalVal = target + off;
        let diff = finalVal - mc.chLast[i];
        if (isWrapChannel(i)) diff = wrapAngle(diff);
        mc.chVel[i] = clamp(diff / dt, -18, 18);
        mc.chLast[i] = finalVal;
        _targetBuf[i] = finalVal;
      }

      // Escribir pose fusionada de vuelta a los pivotes
      motionRoot.position.y = _targetBuf[CH_ROOT_PY];
      motionRoot.position.z = _targetBuf[CH_ROOT_PZ];
      motionRoot.rotation.x = _targetBuf[CH_ROOT_RX];
      motionRoot.rotation.y = _targetBuf[CH_ROOT_RY];
      motionRoot.rotation.z = _targetBuf[CH_ROOT_RZ];
      if (rig.torso) {
        rig.torso.rotation.x = _targetBuf[CH_TORSO_RX];
        rig.torso.rotation.y = _targetBuf[CH_TORSO_RY];
        rig.torso.rotation.z = _targetBuf[CH_TORSO_RZ];
      }
      if (rig.head) {
        rig.head.rotation.x = _targetBuf[CH_HEAD_RX];
        rig.head.rotation.y = _targetBuf[CH_HEAD_RY];
        rig.head.rotation.z = _targetBuf[CH_HEAD_RZ];
      }
      if (rig.leftLeg) {
        rig.leftLeg.rotation.x = _targetBuf[CH_LLEG_RX];
        rig.leftLeg.rotation.z = _targetBuf[CH_LLEG_RZ];
      }
      if (rig.rightLeg) {
        rig.rightLeg.rotation.x = _targetBuf[CH_RLEG_RX];
        rig.rightLeg.rotation.z = _targetBuf[CH_RLEG_RZ];
      }
      if (rig.leftShin) rig.leftShin.rotation.x = _targetBuf[CH_LSHIN_RX];
      if (rig.rightShin) rig.rightShin.rotation.x = _targetBuf[CH_RSHIN_RX];
      if (rig.leftArm) {
        rig.leftArm.rotation.x = _targetBuf[CH_LARM_RX];
        rig.leftArm.rotation.z = _targetBuf[CH_LARM_RZ];
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = _targetBuf[CH_RARM_RX];
        rig.rightArm.rotation.z = _targetBuf[CH_RARM_RZ];
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = _targetBuf[CH_LFORE_RX];
      if (rig.rightForearm) rig.rightForearm.rotation.x = _targetBuf[CH_RFORE_RX];
      if (rig.weaponPivot) {
        rig.weaponPivot.rotation.x = _targetBuf[CH_WEAP_RX];
        rig.weaponPivot.rotation.y = _targetBuf[CH_WEAP_RY];
        rig.weaponPivot.rotation.z = _targetBuf[CH_WEAP_RZ];
      }
    }
  }

  // ==========================================================================
  // D. #4 OVERLAPPING ACTION (Capas, cabello, borlas, faldas y alas llegan tarde)
  // ==========================================================================
  const rootVelY = clamp((motionRoot.position.y - mc.prevRootY) / dt, -6, 6);
  mc.prevRootY = motionRoot.position.y;

  // Viento relativo + arrastre centrífugo de giro + flotación al descender
  const capeDragZ = clamp(-mc.turnVel * 0.085, -0.45, 0.45);
  const capeLiftFromDrop = clamp(-rootVelY * 0.14, -0.22, 0.45);

  if (rig.cape) {
    const targetCapeX = (opts.isExternalSkinned ? rig.cape.rotation.x : _targetBuf[CH_CAPE_RX]) + capeLiftFromDrop;
    const targetCapeZ = (opts.isExternalSkinned ? rig.cape.rotation.z : _targetBuf[CH_CAPE_RZ]) + capeDragZ;
    // Capa del Arconte es más pesada (menor frecuencia, más inercia); telas ligeras flotan más
    const capeStiff = opts.isBoss ? 34 : opts.characterId === 'vaelen' ? 46 : 62;
    const capeDamp = opts.isBoss ? 7.2 : opts.characterId === 'vaelen' ? 8.2 : 9.4;

    stepSecondOrder(mc.capeX, mc.capeVelX, targetCapeX, capeStiff, capeDamp, dt);
    mc.capeX = clamp(_spPos, -0.35, 1.85);
    mc.capeVelX = _spVel;

    stepSecondOrder(mc.capeZ, mc.capeVelZ, targetCapeZ, capeStiff * 0.85, capeDamp * 0.85, dt);
    mc.capeZ = clamp(_spPos, -0.65, 0.65);
    mc.capeVelZ = _spVel;

    rig.cape.rotation.x = mc.capeX;
    rig.cape.rotation.z = mc.capeZ;
  }

  if (rig.hair) {
    const targetHairX = rig.hair.rotation.x + capeLiftFromDrop * 0.85;
    stepSecondOrder(mc.hairX, mc.hairVelX, targetHairX, 54, 7.8, dt);
    mc.hairX = clamp(_spPos, -0.2, 1.6);
    mc.hairVelX = _spVel;
    rig.hair.rotation.x = rig.cape ? Math.max(mc.hairX, rig.cape.rotation.x + 0.14) : mc.hairX;
  }

  if (rig.kasaTassels) {
    const targetTX = rig.kasaTassels.rotation.x + speedRatio * 0.14;
    const targetTZ = rig.kasaTassels.rotation.z + capeDragZ * 1.15;
    stepSecondOrder(mc.tasselX, mc.tasselVelX, targetTX, 48, 6.2, dt);
    mc.tasselX = clamp(_spPos, -0.6, 1.1);
    mc.tasselVelX = _spVel;
    stepSecondOrder(mc.tasselZ, mc.tasselVelZ, targetTZ, 44, 5.8, dt);
    mc.tasselZ = clamp(_spPos, -0.75, 0.75);
    mc.tasselVelZ = _spVel;
    rig.kasaTassels.rotation.x = mc.tasselX;
    rig.kasaTassels.rotation.z = mc.tasselZ;
  }

  if (rig.skirtLeft && rig.skirtRight) {
    stepSecondOrder(mc.skirtLX, mc.skirtLVel, rig.skirtLeft.rotation.x, 58, 8.5, dt);
    mc.skirtLX = _spPos;
    mc.skirtLVel = _spVel;
    rig.skirtLeft.rotation.x = mc.skirtLX;

    stepSecondOrder(mc.skirtRX, mc.skirtRVel, rig.skirtRight.rotation.x, 58, 8.5, dt);
    mc.skirtRX = _spPos;
    mc.skirtRVel = _spVel;
    rig.skirtRight.rotation.x = mc.skirtRX;
  }

  if (rig.leftWing && rig.rightWing) {
    const targetWing = rig.leftWing.rotation.y + Math.abs(mc.turnVel) * 0.04 + capeLiftFromDrop * 0.35;
    stepSecondOrder(mc.wingY, mc.wingVelY, targetWing, 42, 6.5, dt);
    mc.wingY = clamp(_spPos, -0.45, 0.95);
    mc.wingVelY = _spVel;
    rig.leftWing.rotation.y = mc.wingY;
    rig.rightWing.rotation.y = -mc.wingY;
  }
}
