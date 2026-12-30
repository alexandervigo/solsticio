import { DEFAULT_SKIN_IDS, getSkinDef } from './catalog';
import { detectDeviceQuality } from './perf';
import type {
  CharacterId,
  GraphicsPresetId,
  GraphicsQuality,
  GraphicsSettings,
  Language,
  MetaUpgradeId,
  SaveData,
} from './types';

const STORAGE_KEY = 'solsticio_ceniza_save_v1';

export function createGraphicsPreset(quality: GraphicsQuality): GraphicsSettings {
  if (quality === 'low') {
    return {
      preset: 'low',
      baseTier: 'low',
      shadows: false,
      bloom: false,
      colorGrading: false,
      volumetricFog: false,
      highDensityMesh: false,
      motionBlur: false,
    };
  }
  if (quality === 'medium') {
    return {
      preset: 'medium',
      baseTier: 'medium',
      shadows: true,
      bloom: true,
      colorGrading: true,
      volumetricFog: false,
      highDensityMesh: true,
      motionBlur: false,
    };
  }
  return {
    preset: 'high',
    baseTier: 'high',
    shadows: true,
    bloom: true,
    colorGrading: true,
    volumetricFog: true,
    highDensityMesh: true,
    motionBlur: false,
  };
}

export function resolveGraphicsPreset(s: GraphicsSettings): GraphicsPresetId {
  for (const q of ['low', 'medium', 'high'] as const) {
    const p = createGraphicsPreset(q);
    if (
      s.shadows === p.shadows &&
      s.bloom === p.bloom &&
      s.colorGrading === p.colorGrading &&
      s.volumetricFog === p.volumetricFog &&
      s.highDensityMesh === p.highDensityMesh &&
      s.motionBlur === p.motionBlur
    ) {
      return q;
    }
  }
  return 'custom';
}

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
  graphicsSettings: createGraphicsPreset('high'),
  tutorialSeen: false,
  language: 'es',
};

/** Primera visita: elige calidad gráfica según el dispositivo (celulares modestos arrancan en 'low'). */
function firstRunSave(): SaveData {
  const s = structuredClone(DEFAULT_SAVE);
  const q = detectDeviceQuality();
  s.graphicsQuality = q;
  s.graphicsSettings = createGraphicsPreset(q);
  return s;
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return firstRunSave();
    const rawParsed: unknown = JSON.parse(raw);
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
      return firstRunSave();
    }
    const parsed = rawParsed as Partial<SaveData>;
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
      jayce: getSkinDef('jayce', rawSkins.jayce).id,
    };
    const baseQuality = parseGraphicsQuality(parsed.graphicsQuality);
    const graphicsSettings = parseGraphicsSettings(parsed.graphicsSettings, baseQuality);
    return {
      gold: safeNonNegInt(parsed.gold),
      bestTime: safeNonNegFloat(parsed.bestTime),
      bestKills: safeNonNegInt(parsed.bestKills),
      victories: safeNonNegInt(parsed.victories),
      metaLevels: meta,
      selectedSkins,
      muted: Boolean(parsed.muted),
      lightMode: Boolean(parsed.lightMode),
      musicVolume: clampFloat(parsed.musicVolume, 0, 1, 0.45),
      sfxVolume: clampFloat(parsed.sfxVolume, 0, 1, 0.75),
      graphicsQuality: graphicsSettings.baseTier,
      graphicsSettings,
      tutorialSeen: Boolean(parsed.tutorialSeen),
      language: parseLanguage(parsed.language),
    };
  } catch {
    return firstRunSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or privacy mode errors gracefully
  }
}

function safeNonNegInt(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

function safeNonNegFloat(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

function clampInt(val: unknown, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseLanguage(val: unknown): Language {
  return val === 'en' ? 'en' : 'es';
}

function parseGraphicsQuality(val: unknown): GraphicsQuality {
  if (val === 'low' || val === 'medium' || val === 'high') return val;
  return 'high';
}

function parseGraphicsSettings(
  raw: unknown,
  fallbackQuality: GraphicsQuality
): GraphicsSettings {
  const base = createGraphicsPreset(fallbackQuality);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<GraphicsSettings>;
  const baseTier = parseGraphicsQuality(r.baseTier ?? fallbackQuality);
  const next: GraphicsSettings = {
    preset: baseTier,
    baseTier,
    shadows: typeof r.shadows === 'boolean' ? r.shadows : base.shadows,
    bloom: typeof r.bloom === 'boolean' ? r.bloom : base.bloom,
    colorGrading: typeof r.colorGrading === 'boolean' ? r.colorGrading : base.colorGrading,
    volumetricFog: typeof r.volumetricFog === 'boolean' ? r.volumetricFog : base.volumetricFog,
    highDensityMesh:
      typeof r.highDensityMesh === 'boolean' ? r.highDensityMesh : base.highDensityMesh,
    motionBlur: typeof r.motionBlur === 'boolean' ? r.motionBlur : base.motionBlur,
  };
  next.preset = resolveGraphicsPreset(next);
  return next;
}
