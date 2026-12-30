import { CHARACTER_MAP, DEFAULT_SKIN_IDS, getSkinDef } from '../catalog';
import { createGraphicsPreset } from './graphicsPresets';
import type { CharacterId, PassiveId, PerformanceTier, SaveData, WeaponId } from '../types';
import type {
  AlchemySeal,
  Altar,
  ArcaneBeam,
  BossPortal,
  Brazier,
  CrowFeather,
  DashStreak,
  Enemy,
  FireZone,
  FloatingText,
  Gem,
  GravityWell,
  GroundScar,
  LightningBolt,
  Particle,
  Pickup,
  Projectile,
  RitualPillar,
  ShadowClone,
  Shockwave,
  SlashEffect,
  TelegraphZone,
  ThrownFlask,
} from './entities';

export const PLAYER_TIMINGS = {
  attackAnimDuration: 0.5,
  spinAnimDuration: 0.56,
  dodgeDuration: 0.3,
  dodgeCooldownMax: 0.95,
  ultDuration: 4.8,
} as const;

export function getUltimateTimings(charId: CharacterId): { duration: number; detonateAt: number } {
  if (charId === 'lyra') {
    return { duration: 5.2, detonateAt: 2.25 };
  }
  if (charId === 'kael') {
    return { duration: 4.8, detonateAt: 1.85 };
  }
  if (charId === 'tsuki' || charId === 'jayce') {
    return { duration: 4.8, detonateAt: 1.65 };
  }
  // Vaelen: 1.95s ascensión + hoz milagrosa + mano al cielo, ~2.4s lluvia de guadañas, ~1.05s transición sutil
  return { duration: 5.4, detonateAt: 1.95 };
}

export interface HeavenlyScytheStrike {
  x: number;
  y: number;
  angle: number;
  delay: number;
  elapsed: number;
  duration: number;
  struck: boolean;
}

export interface PlayerState {
  characterId: CharacterId;
  skinId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  isMoving: boolean;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hurtFlashTimer: number;
  xp: number;
  xpNext: number;
  level: number;
  orbAngle: number;
  walkAnim: number;
  attackAnimTimer: number;
  attackComboStep: 0 | 1 | 2;
  attackAnimKind: 'normal' | 'down' | 'up' | 'dash_horizontal';
  spinAnimTimer: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirX: number;
  dodgeDirY: number;
  dodgeTrailTick: number;
  dashSlashReadyTimer: number;
  perfectDodgeCooldown: number;
  guaranteedCritTimer: number;
  voidBladeTimer: number;
  stormOverloadTimer: number;
  voltBodyTimer: number;
  dashHitIds: Set<number>;
  featherTick: number;
  ultCharge: number;
  ultTimer: number;
  ultDetonated: boolean;
  ultSecondaryDone: boolean;
  ultAnchorX: number;
  ultAnchorY: number;
  ultAnchorAngle: number;
}

export interface DirectorState {
  spawnTimer: number;
  brazierTimer: number;
  altarSpawnTimer: number;
  nextMiniBossTime: number;
  bossSpawned: boolean;
  ritualSpawned: boolean;
  waveAnnounced: number;
}

export interface BossArenaState {
  active: boolean;
  centerX: number;
  centerY: number;
  radius: number;
}

export interface VictoryCinematicState {
  active: boolean;
  elapsed: number;
  duration: number;
  bossX: number;
  bossY: number;
  bossAngle: number;
  summaryShown: boolean;
}

export interface BossIntroState {
  active: boolean;
  elapsed: number;
  duration: number;
  bossX: number;
  bossY: number;
  playerX: number;
  playerY: number;
}

export interface WorldState {
  running: boolean;
  paused: boolean;
  endlessMode: boolean;
  godMode: boolean;
  reducedMotion: boolean;
  tier: PerformanceTier;
  currentFps: number;
  elapsed: number;
  kills: number;
  runGold: number;
  bankedRunGold: number;
  shakeTime: number;
  shakeMag: number;
  hitStopTimer: number;
  hitStopCooldown: number;
  viewportWidth: number;
  viewportHeight: number;
  saveSnapshot: SaveData;

  player: PlayerState;
  director: DirectorState;

  weaponLevels: Map<WeaponId, number>;
  evolvedWeapons: Set<WeaponId>;
  weaponTimers: Map<WeaponId, number>;
  weaponCooldownMax: Map<WeaponId, number>;
  passiveLevels: Map<PassiveId, number>;
  weaponDamage: Map<string, number>;

  nextEnemyId: number;
  enemies: Enemy[];
  projectiles: Projectile[];
  slashes: SlashEffect[];
  fireZones: FireZone[];
  telegraphs: TelegraphZone[];
  altars: Altar[];
  ritualPillars: RitualPillar[];
  bossPortal: BossPortal | null;
  bossArena: BossArenaState | null;
  bossIntro: BossIntroState | null;
  victoryCinematic: VictoryCinematicState | null;
  thrownFlasks: ThrownFlask[];
  shockwaves: Shockwave[];
  bolts: LightningBolt[];
  beams: ArcaneBeam[];
  vortices: GravityWell[];
  alchemySeals: AlchemySeal[];
  shadowClones: ShadowClone[];
  heavenlyScythes: HeavenlyScytheStrike[];
  dashStreaks: DashStreak[];
  groundScars: GroundScar[];
  crowFeathers: CrowFeather[];
  gems: Gem[];
  pickups: Pickup[];
  braziers: Brazier[];
  particles: Particle[];
  floatingTexts: FloatingText[];
}

const EMPTY_SAVE: SaveData = {
  gold: 0,
  bestTime: 0,
  bestKills: 0,
  victories: 0,
  metaLevels: { vitality: 0, might: 0, swiftness: 0, greed: 0 },
  selectedSkins: { ...DEFAULT_SKIN_IDS },
  muted: false,
  lightMode: false,
  musicVolume: 0.45,
  sfxVolume: 0.75,
  graphicsQuality: 'high',
  graphicsSettings: createGraphicsPreset('high'),
  tutorialSeen: false,
  language: 'es',
};

export function createWorldState(reducedMotion = false): WorldState {
  return {
    running: false,
    paused: false,
    endlessMode: false,
    godMode: false,
    reducedMotion,
    tier: 2,
    currentFps: 60,
    elapsed: 0,
    kills: 0,
    runGold: 0,
    bankedRunGold: 0,
    shakeTime: 0,
    shakeMag: 0,
    hitStopTimer: 0,
    hitStopCooldown: 0,
    viewportWidth: 1280,
    viewportHeight: 720,
    saveSnapshot: structuredClone(EMPTY_SAVE),
    player: {
      characterId: 'vaelen',
      skinId: DEFAULT_SKIN_IDS.vaelen,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facingX: 1,
      facingY: 0,
      isMoving: false,
      hp: 100,
      maxHp: 100,
      invulnTimer: 0,
      hurtFlashTimer: 0,
      xp: 0,
      xpNext: 8,
      level: 1,
      orbAngle: 0,
      walkAnim: 0,
      attackAnimTimer: 0,
      attackComboStep: 0,
      attackAnimKind: 'normal',
      spinAnimTimer: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      dodgeDirX: 1,
      dodgeDirY: 0,
      dodgeTrailTick: 0,
      dashSlashReadyTimer: 0,
      perfectDodgeCooldown: 0,
      guaranteedCritTimer: 0,
      voidBladeTimer: 0,
      stormOverloadTimer: 0,
      voltBodyTimer: 0,
      dashHitIds: new Set<number>(),
      featherTick: 0,
      ultCharge: 0,
      ultTimer: 0,
      ultDetonated: false,
      ultSecondaryDone: false,
      ultAnchorX: 0,
      ultAnchorY: 0,
      ultAnchorAngle: 0,
    },
    director: {
      spawnTimer: 0.2,
      brazierTimer: 3,
      altarSpawnTimer: 55,
      nextMiniBossTime: 110,
      bossSpawned: false,
      ritualSpawned: false,
      waveAnnounced: 0,
    },
    weaponLevels: new Map(),
    evolvedWeapons: new Set(),
    weaponTimers: new Map(),
    weaponCooldownMax: new Map(),
    passiveLevels: new Map(),
    weaponDamage: new Map(),
    nextEnemyId: 1,
    enemies: [],
    projectiles: [],
    slashes: [],
    fireZones: [],
    telegraphs: [],
    altars: [],
    ritualPillars: [],
    bossPortal: null,
    bossArena: null,
    bossIntro: null,
    victoryCinematic: null,
    thrownFlasks: [],
    shockwaves: [],
    bolts: [],
    beams: [],
    vortices: [],
    alchemySeals: [],
    shadowClones: [],
    heavenlyScythes: [],
    dashStreaks: [],
    groundScars: [],
    crowFeathers: [],
    gems: [],
    pickups: [],
    braziers: [],
    particles: [],
    floatingTexts: [],
  };
}

export function resetPlayerCombatState(p: PlayerState): void {
  p.vx = 0;
  p.vy = 0;
  p.isMoving = false;
  p.attackAnimTimer = 0;
  p.attackComboStep = 0;
  p.attackAnimKind = 'normal';
  p.spinAnimTimer = 0;
  p.dodgeTimer = 0;
  p.dodgeCooldown = 0;
  p.dodgeTrailTick = 0;
  p.dashSlashReadyTimer = 0;
  p.perfectDodgeCooldown = 0;
  p.guaranteedCritTimer = 0;
  p.voidBladeTimer = 0;
  p.stormOverloadTimer = 0;
  p.voltBodyTimer = 0;
  p.dashHitIds.clear();
  p.featherTick = 0;
  p.ultTimer = 0;
  p.ultDetonated = false;
  p.ultSecondaryDone = false;
}

export function clearCombatVfxAndHazards(world: WorldState): void {
  world.projectiles.length = 0;
  world.slashes.length = 0;
  world.fireZones.length = 0;
  world.telegraphs.length = 0;
  world.thrownFlasks.length = 0;
  world.shockwaves.length = 0;
  world.bolts.length = 0;
  world.beams.length = 0;
  world.vortices.length = 0;
  world.alchemySeals.length = 0;
  world.shadowClones.length = 0;
  world.heavenlyScythes.length = 0;
  world.dashStreaks.length = 0;
  world.groundScars.length = 0;
  world.crowFeathers.length = 0;
  world.hitStopTimer = 0;
  world.hitStopCooldown = 0;
  world.shakeTime = 0;
  world.shakeMag = 0;
}

export function resetWorldForRun(
  world: WorldState,
  characterId: CharacterId,
  save: SaveData
): void {
  const char = CHARACTER_MAP[characterId];
  const maxHp = char.stats.maxHp + save.metaLevels.vitality * 15;

  world.saveSnapshot = structuredClone(save);
  world.elapsed = 0;
  world.kills = 0;
  world.runGold = 0;
  world.bankedRunGold = 0;
  world.godMode = false;
  world.endlessMode = false;
  world.tier = 2;
  world.currentFps = 60;
  world.nextEnemyId = 1;

  world.player = {
    characterId,
    skinId: getSkinDef(characterId, save.selectedSkins?.[characterId]).id,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facingX: 1,
    facingY: 0,
    isMoving: false,
    hp: maxHp,
    maxHp,
    invulnTimer: 0,
    hurtFlashTimer: 0,
    xp: 0,
    xpNext: 8,
    level: 1,
    orbAngle: 0,
    walkAnim: 0,
    attackAnimTimer: 0,
    attackComboStep: 0,
    attackAnimKind: 'normal',
    spinAnimTimer: 0,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    dodgeDirX: 1,
    dodgeDirY: 0,
    dodgeTrailTick: 0,
    dashSlashReadyTimer: 0,
    perfectDodgeCooldown: 0,
    guaranteedCritTimer: 0,
    voidBladeTimer: 0,
    stormOverloadTimer: 0,
    voltBodyTimer: 0,
    dashHitIds: new Set<number>(),
    featherTick: 0,
    ultCharge: 0,
    ultTimer: 0,
    ultDetonated: false,
    ultSecondaryDone: false,
    ultAnchorX: 0,
    ultAnchorY: 0,
    ultAnchorAngle: 0,
  };

  world.weaponLevels.clear();
  world.evolvedWeapons.clear();
  world.weaponTimers.clear();
  world.weaponCooldownMax.clear();
  world.passiveLevels.clear();
  world.weaponDamage.clear();

  world.weaponLevels.set(char.startWeapon, 1);
  world.weaponTimers.set(char.startWeapon, 0.15);

  clearCombatVfxAndHazards(world);
  world.enemies.length = 0;
  world.altars.length = 0;
  world.ritualPillars.length = 0;
  world.bossPortal = null;
  world.bossArena = null;
  world.bossIntro = null;
  world.victoryCinematic = null;
  world.gems.length = 0;
  world.pickups.length = 0;
  world.braziers.length = 0;
  world.particles.length = 0;
  world.floatingTexts.length = 0;

  world.director = {
    spawnTimer: 0.2,
    brazierTimer: 3,
    altarSpawnTimer: 55,
    nextMiniBossTime: 110,
    bossSpawned: false,
    ritualSpawned: false,
    waveAnnounced: 0,
  };

  // Initial braziers around spawn
  for (let i = 0; i < 4; i++) {
    const ang = (Math.PI * 2 * i) / 4 + 0.4;
    world.braziers.push({
      x: Math.cos(ang) * 320,
      y: Math.sin(ang) * 320,
      hp: 20,
      hitFlash: 0,
    });
  }

  world.running = true;
  world.paused = false;
}
