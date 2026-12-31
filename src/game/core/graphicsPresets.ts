import type { GraphicsPresetId, GraphicsQuality, GraphicsSettings } from '../types';

/**
 * Presets gráficos puros (sin DOM ni WebGL) compartidos entre `core/`, `storage` y `render/`.
 */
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
