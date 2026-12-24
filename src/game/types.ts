export type CharacterId = 'vaelen' | 'lyra' | 'kael';

export type WeaponId =
  | 'scythe'
  | 'golden_wave'
  | 'whirlwind'
  | 'knives'
  | 'needles'
  | 'orbs'
  | 'arcane_beam'
  | 'gravity_well'
  | 'lightning'
  | 'flask'
  | 'alchemical_blast'
  | 'nova';

export type PassiveId =
  | 'ember_heart'
  | 'hourglass'
  | 'gravity_tome'
  | 'ash_boots'
  | 'crimson_chalice'
  | 'obsidian_lens';

export type MetaUpgradeId = 'vitality' | 'might' | 'swiftness' | 'greed';

export type PerformanceTier = 0 | 1 | 2;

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
  nextLevel?: number;
}

export interface SaveData {
  gold: number;
  bestTime: number;
  bestKills: number;
  victories: number;
  metaLevels: Record<MetaUpgradeId, number>;
  muted: boolean;
  lightMode: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  dodgeReady: number; // 0..1
  xp: number;
  xpNext: number;
  level: number;
  elapsed: number;
  kills: number;
  gold: number;
  fps: number;
  tier: PerformanceTier;
  weapons: Array<{ id: WeaponId; icon: string; name: string; level: number; evolved: boolean }>;
  passives: Array<{ id: PassiveId; icon: string; name: string; level: number }>;
  boss: {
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

export interface RunSummary {
  victory: boolean;
  elapsed: number;
  kills: number;
  level: number;
  goldEarned: number;
  characterName: string;
  isNewRecord: boolean;
}
