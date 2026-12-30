import type { GraphicsQuality, PerformanceTier } from './types';

/**
 * Rendimiento adaptativo para móviles y equipos modestos.
 *  1) detectDeviceQuality(): calidad inicial sugerida la primera vez que se abre el juego.
 *  2) PerfGovernor: si los FPS reales caen, baja escalonadamente resolución y carga de escena.
 */

const STAGE_KEY = 'solsticio_perf_stage_v1';

export function isWebGLHardwareSupported(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function isCoarsePointer(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
}

function gpuRendererName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return '';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

export function detectDeviceQuality(): GraphicsQuality {
  if (typeof navigator === 'undefined' || !isCoarsePointer()) return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 4;
  const mem = nav.deviceMemory ?? 0; // Safari no lo expone
  const ua = nav.userAgent || '';
  const isApple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);

  if (isApple) return cores >= 6 ? 'medium' : 'low';

  // Android / otros táctiles
  const gpu = gpuRendererName();
  if (/Mali-(4|T)\d|Adreno.*\b[1-5]\d\d\b|PowerVR|SGX|Software|SwiftShader/i.test(gpu)) return 'low';
  if (mem >= 8 && cores >= 8) return 'medium';
  return 'low';
}

export interface PerfStageParams {
  /** Multiplicador sobre la resolución de render (1 = nativa del perfil). */
  renderScale: number;
  tier: PerformanceTier;
  /** Desactiva postprocesado (bloom/grading) y sombras. */
  lite: boolean;
}

const STAGES: readonly PerfStageParams[] = [
  { renderScale: 1.0, tier: 2, lite: false },
  { renderScale: 0.8, tier: 2, lite: false },
  { renderScale: 0.7, tier: 1, lite: true },
  { renderScale: 0.58, tier: 0, lite: true },
];

export const MAX_PERF_STAGE = STAGES.length - 1;

export function getStageParams(stage: number): PerfStageParams {
  return STAGES[Math.max(0, Math.min(MAX_PERF_STAGE, stage))];
}

const LOW_FPS = 38;
const WARMUP_SECONDS = 3.0;
const WINDOWS_TO_DROP = 2;

export class PerfGovernor {
  public stage = 0;
  private lowStreak = 0;

  /** Llamar al iniciar partida. Reintenta una etapa mejor que la última guardada. */
  public begin(): number {
    let saved = 0;
    try {
      const parsed = Number(window.localStorage.getItem(STAGE_KEY));
      saved = Number.isFinite(parsed) ? parsed : 0;
    } catch {
      saved = 0;
    }
    this.stage = Math.max(0, Math.min(MAX_PERF_STAGE, Math.floor(saved) - 1));
    this.lowStreak = 0;
    return this.stage;
  }

  /** Recibe el FPS medio de una ventana de ~60 frames. Devuelve true si la etapa cambió. */
  public onFpsWindow(avgFps: number, runElapsed: number): boolean {
    if (runElapsed < WARMUP_SECONDS) return false;
    if (avgFps >= LOW_FPS) {
      this.lowStreak = 0;
      return false;
    }
    this.lowStreak++;
    if (this.lowStreak < WINDOWS_TO_DROP || this.stage >= MAX_PERF_STAGE) return false;
    this.stage++;
    this.lowStreak = 0;
    try {
      window.localStorage.setItem(STAGE_KEY, String(this.stage));
    } catch {
      // modo privado / cuota: ignorar
    }
    return true;
  }
}
