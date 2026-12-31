import type { BossAnimKind, EnemyKind, RitualPillarColor } from '../core/entities';
import type { CharacterId, PerformanceTier } from '../types';

export const WORLD_SCALE = 0.025; // 40px = 1 unidad 3D

export interface RenderState3D {
  elapsed: number;
  tier: PerformanceTier;
  shakeX: number;
  shakeY: number;
  player: {
    characterId: CharacterId;
    skinId: string;
    x: number;
    y: number;
    facingX: number;
    facingY: number;
    walkPhase: number;
    isMoving: boolean;
    attackProgress: number;
    attackAnimKind: 'normal' | 'down' | 'up' | 'dash_horizontal';
    attackComboStep: number;
    spinProgress: number;
    dodgeProgress: number;
    ultProgress: number;
    ultReady: boolean;
    voidBladeActive: boolean;
    voidBladeProgress: number;
    voltBodyActive: boolean;
    guaranteedCrit: boolean;
    dashSlashReady: boolean;
    moveForwardDot: number;
    moveRightDot: number;
    moveSpeedRatio: number;
    targetDist: number;
    hitDirLocalX: number;
    hitDirLocalZ: number;
    lanternLevel: number;
    hurtFlash: boolean;
    accentColor: string;
  };
  ultimate: {
    characterId: CharacterId;
    progress: number;
    detonated: boolean;
    facingAngle: number;
    anchorX: number;
    anchorY: number;
    anchorAngle: number;
  } | null;
  telegraphs: Array<{ x: number; y: number; radius: number; progress: number }>;
  altars: Array<{ x: number; y: number; radius: number; progress: number }>;
  ritualPillars: Array<{
    id: RitualPillarColor;
    x: number;
    y: number;
    radius: number;
    progress: number;
    ignited: boolean;
    portalX: number;
    portalY: number;
  }>;
  bossPortal: {
    x: number;
    y: number;
    radius: number;
    openProgress: number;
  } | null;
  bossArena: {
    active: boolean;
    centerX: number;
    centerY: number;
    radius: number;
  } | null;
  bossIntro: {
    active: boolean;
    progress: number;
    elapsed: number;
    duration: number;
    bossX: number;
    bossY: number;
    playerX: number;
    playerY: number;
  } | null;
  victoryCinematic: {
    active: boolean;
    elapsed: number;
    duration: number;
    bossX: number;
    bossY: number;
    bossAngle: number;
  } | null;
  orbs: Array<{ x: number; y: number; evolved: boolean; kind?: 'arcane' | 'electric' }>;
  thrownFlasks: Array<{ x: number; y: number; height: number; progress: number }>;
  beams: Array<{
    x: number;
    y: number;
    angle: number;
    length: number;
    width: number;
    alpha: number;
    evolved: boolean;
    style?: 'default' | 'jayce_thrust' | 'jayce_chain';
    colorOuter?: string;
    colorCore?: string;
  }>;
  vortices: Array<{
    x: number;
    y: number;
    radius: number;
    alpha: number;
    evolved: boolean;
  }>;
  alchemySeals: Array<{
    x: number;
    y: number;
    radius: number;
    alpha: number;
    evolved: boolean;
  }>;
  shadowClones: Array<{
    x: number;
    y: number;
    angle: number;
    alpha: number;
    evolved: boolean;
    spinning: boolean;
  }>;
  heavenlyScythes: Array<{
    x: number;
    y: number;
    angle: number;
    progress: number;
  }>;
  dashStreaks: Array<{
    x: number;
    y: number;
    angle: number;
    length: number;
    color: string;
    alpha: number;
  }>;
  groundScars: Array<{
    x: number;
    y: number;
    angle: number;
    length: number;
    color: string;
    alpha: number;
  }>;
  crowFeathers: Array<{
    x: number;
    y: number;
    height: number;
    rot: number;
    alpha: number;
  }>;
  particles: Array<{
    x: number;
    y: number;
    color: string;
    size: number;
    alpha: number;
  }>;
  enemies: Array<{
    id: number;
    kind: EnemyKind;
    x: number;
    y: number;
    hitFlash: boolean;
    bossAnimKind?: BossAnimKind;
    bossAnimProgress?: number;
    bossDashDirX?: number;
    bossDashDirY?: number;
    bossDashing?: boolean;
    ashMarked?: boolean;
    ashMarkEvolved?: boolean;
    oniExposed?: boolean;
    voidCutStacks?: number;
  }>;
  projectiles: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: string;
    fromEnemy: boolean;
    isWave?: boolean;
    visual?: 'blade' | 'energy_orb' | 'spear' | 'lightning_bolt' | 'acid' | 'enemy' | 'boss_ordnance';
  }>;
  slashes: Array<{
    x: number;
    y: number;
    angle: number;
    radius: number;
    arc: number;
    alpha: number;
    evolved: boolean;
    style?:
      | 'default'
      | 'tsuki_down'
      | 'tsuki_up'
      | 'tsuki_dash'
      | 'tsuki_spin'
      | 'jayce_sweep'
      | 'jayce_spin'
      | 'vaelen_scythe'
      | 'vaelen_whirlwind'
      | 'lyra_runic'
      | 'kael_blast';
    outerColor?: string;
    innerColor?: string;
  }>;
  fireZones: Array<{ x: number; y: number; radius: number; alpha: number; color?: string }>;
  shockwaves: Array<{
    x: number;
    y: number;
    radius: number;
    alpha: number;
    color: string;
    style?: 'default' | 'jayce_pulse';
  }>;
  bolts: Array<{ x: number; y: number; alpha: number; seed: number }>;
  gems: Array<{ x: number; y: number; tier: 'small' | 'med' | 'large' }>;
  pickups: Array<{
    x: number;
    y: number;
    kind: 'heal' | 'magnet' | 'gold' | 'chest';
    bob: number;
  }>;
  braziers: Array<{ x: number; y: number; hitFlash: boolean }>;
}
