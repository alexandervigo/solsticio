import { DEFAULT_SKIN_IDS, getSkinDef } from './catalog';
import type { CharacterId, GraphicsQuality, MetaUpgradeId, SaveData } from './types';

const STORAGE_KEY = 'solsticio_ceniza_save_v1';

const DEFAULT_SAVE: SaveData = {
  gold: 0,
  bestTime: 0,
  bestKills: 0,
  victories: 0,
  metaLevels: {
    vitality: 0,
    might: 0,
    swiftness: 0,
    greed: 0,
  },
  selectedSkins: { ...DEFAULT_SKIN_IDS },
  muted: false,
  lightMode: false,
  musicVolume: 0.45,
  sfxVolume: 0.75,
  graphicsQuality: 'high',
  tutorialSeen: false,
};

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const meta: Record<MetaUpgradeId, number> = {
      vitality: clampInt(parsed.metaLevels?.vitality, 0, 5),
      might: clampInt(parsed.metaLevels?.might, 0, 5),
      swiftness: clampInt(parsed.metaLevels?.swiftness, 0, 5),
      greed: clampInt(parsed.metaLevels?.greed, 0, 5),
    };
    const rawSkins = parsed.selectedSkins ?? ({} as Partial<Record<CharacterId, string>>);
    const selectedSkins: Record<CharacterId, string> = {
      vaelen: getSkinDef('vaelen', rawSkins.vaelen).id,
      lyra: getSkinDef('lyra', rawSkins.lyra).id,
      kael: getSkinDef('kael', rawSkins.kael).id,
      tsuki: getSkinDef('tsuki', rawSkins.tsuki).id,
    };
    return {
      gold: Math.max(0, Math.floor(Number(parsed.gold) || 0)),
      bestTime: Math.max(0, Number(parsed.bestTime) || 0),
      bestKills: Math.max(0, Math.floor(Number(parsed.bestKills) || 0)),
      victories: Math.max(0, Math.floor(Number(parsed.victories) || 0)),
      metaLevels: meta,
      selectedSkins,
      muted: Boolean(parsed.muted),
      lightMode: Boolean(parsed.lightMode),
      musicVolume: clampFloat(parsed.musicVolume, 0, 1, 0.45),
      sfxVolume: clampFloat(parsed.sfxVolume, 0, 1, 0.75),
      graphicsQuality: parseGraphicsQuality(parsed.graphicsQuality),
      tutorialSeen: Boolean(parsed.tutorialSeen),
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or privacy mode errors gracefully
  }
}

function clampInt(val: unknown, min: number, max: number): number {
  const n = Math.floor(Number(val) || 0);
  return Math.max(min, Math.min(max, n));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseGraphicsQuality(val: unknown): GraphicsQuality {
  if (val === 'low' || val === 'medium' || val === 'high') return val;
  return 'high';
}
