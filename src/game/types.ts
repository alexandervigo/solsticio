export type CharacterId = 'vaelen' | 'lyra' | 'kael' | 'tsuki' | 'jayce';

export type SkinOrnament =
  | 'none'
  | 'eclipse_halo'
  | 'reliquary_crest'
  | 'astral_crescent'
  | 'blood_ring'
  | 'plague_censer'
  | 'gilded_band'
  | 'tengu_mask'
  | 'frost_bell'
  | 'laurel_crown'
  | 'storm_halo';

export interface SkinMaterialSpec {
  primaryColor?: number;
  secondaryColor?: number;
  trimColor?: number;
  clothColor?: number;
  glowColor?: number;
  glowEmissive?: number;
  hairColor?: number;
  metalnessShift?: number;
  roughnessShift?: number;
}

export interface SkinDef {
  id: string;
  characterId: CharacterId;
  name: string;
  subtitle: string;
  swatchColors: [string, string, string];
  accentColor: string;
  dodgeColor: string;
  slashOuterHex?: number;
  slashInnerHex?: number;
  ornament: SkinOrnament;
  materials: SkinMaterialSpec;
}

export type WeaponId =
  // Vaelen (5 exclusivas)
  | 'scythe'
  | 'golden_wave'
  | 'whirlwind'
  | 'nova'
  | 'ember_spears'
  // Lyra (5 exclusivas)
  | 'orbs'
  | 'arcane_beam'
  | 'gravity_well'
  | 'lightning'
  | 'arcane_orbs'
  // Kael (5 exclusivas)
  | 'flask'
  | 'alchemical_blast'
  | 'knives'
  | 'miasma'
  | 'acid_vials'
  // Tsuki (5 exclusivas)
  | 'katana'
  | 'shadow_clone'
  | 'cold_moon_thrust'
  | 'soul_lantern'
  | 'oni_presence'
  // Jayce (5 exclusivas)
  | 'spear'
  | 'ego_aegis'
  | 'thunder_javelin'
  | 'volt_flurry'
  | 'supremacy_field';

export type PassiveId =
  | 'ember_heart'
  | 'hourglass'
  | 'gravity_tome'
  | 'ash_boots'
  | 'crimson_chalice'
  | 'obsidian_lens';

export type MetaUpgradeId = 'vitality' | 'might' | 'swiftness' | 'greed';

export type PerformanceTier = 0 | 1 | 2;
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type GraphicsPresetId = GraphicsQuality | 'custom';
export type Language = 'es' | 'en';

export interface GraphicsSettings {
  preset: GraphicsPresetId;
  baseTier: GraphicsQuality;
  /** 5. Sombras direccionales suaves */
  shadows: boolean;
  /** 11. Resplandor emisivo (Bloom) */
  bloom: boolean;
  /** 12. Etalonaje cinematográfico (color grading + viñeteado; ACES siempre activo) */
  colorGrading: boolean;
  /** 9. Niebla atmosférica (estratos volumétricos + brasas) */
  volumetricFog: boolean;
  /** 6. Malla de alta densidad (modelos .glb esculpidos + DPR alto) */
  highDensityMesh: boolean;
  /** 10. Desenfoque de movimiento sutil en esquives (OFF por defecto, respeta reduced-motion) */
  motionBlur: boolean;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  icon: string;
  accentColor: string;
  cloakColor: string;
  startWeapon: WeaponId;
  allowedWeapons: WeaponId[];
  bonusText: string;
  stats: {
    maxHp: number;
    speed: number;
    damageMult: number;
    cooldownMult: number;
    pickupRadius: number;
    critChance: number;
  };
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  evolvedName?: string;
  evolvesWith?: PassiveId;
  icon: string;
  evolvedIcon?: string;
  description: string;
  evolvedDescription?: string;
  maxLevel: number;
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  icon: string;
  description: string;
  maxLevel: number;
}

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  icon: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
}

export interface UpgradeChoice {
  kind: 'weapon' | 'passive' | 'evolution' | 'heal';
  id: string;
  title: string;
  description: string;
  icon: string;
  badge: string;
  featured: boolean;
  currentLevel?: number;
  nextLevel?: number;
  maxLevel?: number;
  synergyText?: string;
  synergyActive?: boolean;
}

export interface SaveData {
  gold: number;
  bestTime: number;
  bestKills: number;
  victories: number;
  metaLevels: Record<MetaUpgradeId, number>;
  selectedSkins: Record<CharacterId, string>;
  muted: boolean;
  lightMode: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  graphicsQuality: GraphicsQuality;
  graphicsSettings: GraphicsSettings;
  tutorialSeen: boolean;
  language: Language;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  dodgeReady: number; // 0..1
  ultCharge: number; // 0..100
  ultActive: boolean;
  ultName: string;
  xp: number;
  xpNext: number;
  level: number;
  elapsed: number;
  kills: number;
  gold: number;
  fps: number;
  tier: PerformanceTier;
  pendingUpgrades: number;
  weapons: Array<{
    id: WeaponId;
    icon: string;
    name: string;
    level: number;
    maxLevel: number;
    evolved: boolean;
    cdRatio: number; // 0 = lista, 1 = recién disparada
  }>;
  passives: Array<{ id: PassiveId; icon: string; name: string; level: number; maxLevel: number }>;
  altar: {
    progress: number;
    dx: number;
    dy: number;
    dist: number;
    screenX: number;
    screenY: number;
    offscreen: boolean;
  } | null;
  portal: {
    kind: 'portal' | 'ritual';
    dx: number;
    dy: number;
    dist: number;
    screenX: number;
    screenY: number;
    offscreen: boolean;
  } | null;
  boss: {
    kind: 'miniboss' | 'boss';
    name: string;
    hp: number;
    maxHp: number;
    dx: number;
    dy: number;
    dist: number;
    screenX: number;
    screenY: number;
    offscreen: boolean;
  } | null;
}

export interface DamageBreakdownEntry {
  id: string;
  name: string;
  icon: string;
  damage: number;
  share: number; // 0..100
}

export interface RunSummary {
  victory: boolean;
  elapsed: number;
  kills: number;
  level: number;
  goldEarned: number;
  characterName: string;
  isNewRecord: boolean;
  damageBreakdown: DamageBreakdownEntry[];
}

export type ScreenProjector = (
  wx2d: number,
  wy2d: number,
  height3d?: number
) => { x: number; y: number };
