export type EnemyKind =
  | 'wisp'
  | 'acolyte'
  | 'golem'
  | 'wraith'
  | 'cultist'
  | 'miniboss'
  | 'boss';

export type BossAttackPattern = 'idle' | 'spiral_barrage' | 'ash_slams' | 'eclipse_dash' | 'solar_cross';

export type BossAnimKind =
  | 'none'
  | 'intro_throne_rise'
  | 'intro_shoulder_gaze'
  | 'intro_walk_drag'
  | 'intro_axe_empower'
  | 'spiral_cast'
  | 'axe_slam'
  | 'dash_charge'
  | 'dash_run'
  | 'dash_cleave'
  | 'solar_cross';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  goldValue: number;
  hitFlash: number;
  shootTimer: number;
  name?: string;
  // Patrones de combate del Jefe Final
  bossPhase?: 1 | 2;
  bossPattern?: BossAttackPattern;
  bossPatternTimer?: number;
  bossPatternStep?: number;
  bossDashDirX?: number;
  bossDashDirY?: number;
  bossDashing?: boolean;
  bossAnimKind?: BossAnimKind;
  bossAnimTimer?: number;
  bossAnimDuration?: number;
  /** Sello de Ceniza (Farol de Ánimas de Tsuki), vulnerabilidad Oni, cortes latentes de Filo del Vacío, cargas eléctricas de Jayce y ralentización */
  ashMarkTimer?: number;
  ashMarkEvolved?: boolean;
  oniExposedTimer?: number;
  voidCutStacks?: number;
  voltStacks?: number;
  slowTimer?: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  pierce: number;
  life: number;
  maxLife: number;
  color: string;
  fromEnemy: boolean;
  isWave?: boolean;
  visual?: 'blade' | 'energy_orb' | 'spear' | 'lightning_bolt' | 'acid' | 'enemy' | 'boss_ordnance';
  sourceId?: string;
  hitIds: Set<number>;
}

export interface ArcaneBeam {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  life: number;
  maxLife: number;
  evolved: boolean;
  style?: 'default' | 'jayce_thrust' | 'jayce_chain';
  colorOuter?: string;
  colorCore?: string;
}

export interface GravityWell {
  x: number;
  y: number;
  radius: number;
  pullStrength: number;
  damagePerTick: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  evolved: boolean;
}

export interface AlchemySeal {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  evolved: boolean;
}

export interface DashStreak {
  x: number;
  y: number;
  angle: number;
  length: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface GroundScar {
  x: number;
  y: number;
  angle: number;
  length: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface CrowFeather {
  x: number;
  y: number;
  height: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  life: number;
  maxLife: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  life: number;
  maxLife: number;
  evolved: boolean;
  followPlayer?: boolean;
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
}

export interface ShadowClone {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  attackDelay: number;
  radius: number;
  damage: number;
  evolved: boolean;
  slashed: boolean;
  spinTimer: number;
}

export interface FireZone {
  x: number;
  y: number;
  radius: number;
  damagePerTick: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  color?: string;
  sourceId?: string;
}

export interface TelegraphZone {
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  damage: number;
}

export interface Altar {
  x: number;
  y: number;
  radius: number;
  progress: number;
  duration: number;
}

export type RitualPillarColor = 'green' | 'purple' | 'red';

export interface RitualPillar {
  id: RitualPillarColor;
  label: string;
  color: string;
  x: number;
  y: number;
  radius: number;
  progress: number;
  duration: number;
  ignited: boolean;
}

export interface BossPortal {
  x: number;
  y: number;
  radius: number;
  openProgress: number; // 0..1 animacion de apertura al encender los 3 pilares
  entered: boolean;
}

export interface ThrownFlask {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  height: number;
  progress: number;
  duration: number;
  radius: number;
  damage: number;
  zoneLife: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  style?: 'default' | 'jayce_pulse';
}

export interface LightningBolt {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  seed: number;
}

export interface Gem {
  x: number;
  y: number;
  value: number;
  tier: 'small' | 'med' | 'large';
  magnetized: boolean;
}

export interface Pickup {
  x: number;
  y: number;
  kind: 'heal' | 'magnet' | 'gold' | 'chest';
  value: number;
  bob: number;
}

export interface Brazier {
  x: number;
  y: number;
  hp: number;
  hitFlash: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  crit: boolean;
}
