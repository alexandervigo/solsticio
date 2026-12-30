import type { CharacterId } from '../types';

/**
 * Manifiesto estático de assets de audio presentes en `public/audio/`.
 * Evita peticiones HEAD especulativas (0 errores 404 en consola) y descargas duplicadas.
 */
export const STATIC_SFX_URLS: Readonly<Record<string, string>> = {
  slash: '/audio/sfx/slash.wav',
  needle: '/audio/sfx/needle.wav',
  energy: '/audio/sfx/energy.wav',
  lightning: '/audio/sfx/lightning.wav',
  lightning_1: '/audio/sfx/lightning_1.wav',
  lightning_2: '/audio/sfx/lightning_2.wav',
  lightning_3: '/audio/sfx/lightning_3.wav',
  flask: '/audio/sfx/flask.wav',
  nova: '/audio/sfx/nova.wav',
  hit: '/audio/sfx/hit.wav',
  crit: '/audio/sfx/crit.wav',
  hit_magic: '/audio/sfx/hit_magic.wav',
  crit_magic: '/audio/sfx/crit_magic.wav',
  hurt: '/audio/sfx/hurt.wav',
  ult_charge: '/audio/sfx/ult_charge.wav',
  ult_release: '/audio/sfx/ult_release.wav',
  levelup: '/audio/sfx/levelup.wav',
  boss_horn: '/audio/sfx/boss_horn.wav',
};

export const ULTIMATE_VOICE_URLS: Readonly<Partial<Record<CharacterId, string>>> = {
  vaelen: '/audio/sfx/ult_vaelen_voice.mp3',
  lyra: '/audio/sfx/ult_lyra_voice.mp3',
  kael: '/audio/sfx/ult_kael_voice.mp3',
  jayce: '/audio/sfx/jayce_excelsior.mp3',
};

export const FOLEY_LAYER_MANIFEST: Readonly<Record<string, readonly string[]>> = {
  cloth: ['cloth_1', 'cloth_2', 'cloth_3', 'cloth_4'],
  chop: ['chop_1'],
  scrape: ['scrape_1', 'scrape_2', 'scrape_3'],
  soft_heavy: ['soft_heavy_1', 'soft_heavy_2', 'soft_heavy_3'],
  plate_med: ['plate_med_1', 'plate_med_2', 'plate_med_3'],
  plate_heavy: ['plate_heavy_1', 'plate_heavy_2'],
  metal_light: ['metal_light_1', 'metal_light_2', 'metal_light_3'],
  metal_med: ['metal_med_1', 'metal_med_2', 'metal_med_3'],
  metal_heavy: ['metal_heavy_1', 'metal_heavy_2', 'metal_heavy_3'],
  bell_heavy: ['bell_heavy_1', 'bell_heavy_2'],
  bong: ['bong_1'],
  spark: ['spark_1', 'spark_2', 'spark_3'],
  sheathe_click: ['metal_click', 'metal_latch'],
  punch_med: ['punch_med_1', 'punch_med_2', 'punch_med_3'],
  punch_heavy: ['punch_heavy_1', 'punch_heavy_2', 'punch_heavy_3'],
  glass_light: ['glass_light_1', 'glass_light_2', 'glass_light_3'],
  glass_chime: ['glass_chime_1', 'glass_chime_2'],
};

/** Comprueba si el navegador soporta decodificación nativa de Ogg Vorbis (falso en iOS/Safari). */
export function supportsOggVorbis(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const a = document.createElement('audio');
    return a.canPlayType('audio/ogg; codecs="vorbis"') !== '';
  } catch {
    return false;
  }
}
