export type EnemyKind =
  | 'wisp'
  | 'acolyte'
  | 'golem'
  | 'wraith'
  | 'cultist'
  | 'miniboss'
  | 'boss';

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
  visual?: 'blade' | 'energy_orb' | 'spear' | 'acid' | 'enemy';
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

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  life: number;
  maxLife: number;
  evolved: boolean;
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
