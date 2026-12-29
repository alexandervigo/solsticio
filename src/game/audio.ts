import { Howl, Howler } from 'howler';
import type { CharacterId } from './types';

/**
 * Motor de audio híbrido gótico-alquímico (Howler.js + Web Audio API).
 * - Reproduce automáticamente cualquier soundtrack en /audio/music/soundtrack.(mp3|ogg|wav)
 *   y SFX grabados en /audio/sfx/<nombre>.(mp3|ogg|wav) usando Howler.js (con fade y pitch jitter).
 * - Si un archivo externo no existe, usa el sintetizador procedural con reverb de catedral como respaldo.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicVolume = 0.45;
  private sfxVolume = 0.75;
  private lastPlayed = new Map<string, number>();
  private gemStep = 0;

  // Soundtrack de menú (HTMLAudioElement único: inmune a doble reproducción y pérdida de gesto de usuario)
  private menuAudio: HTMLAudioElement | null = null;
  private wantMenuMusic = false;
  private menuAutoplayBlocked = false;
  private menuFadeRaf: number | null = null;
  // Soundtrack de Jefe Final (/audio/music/boss1.mp3) en HTMLAudioElement dedicado para reproducción instantánea
  private bossAudio: HTMLAudioElement | null = null;
  private bossFadeRaf: number | null = null;
  // Voces de Ultimate decodificadas directamente en Web Audio API (0ms latencia, 100% fiables)
  private ultVoiceBuffers = new Map<CharacterId, AudioBuffer>();
  private ultVoiceLoading = new Map<CharacterId, Promise<AudioBuffer | null>>();
  // Voz cinematográfica del Jefe Final (/audio/sfx/boss_voice.mp3) en HTMLAudioElement para pause/resume exacto
  private bossVoiceAudio: HTMLAudioElement | null = null;
  private bossVoicePausedByGame = false;
  private bossDialogueDuck = false;
  private activeVoiceSource: AudioBufferSourceNode | null = null;

  // Howler.js: soundtrack externo de combate/jefe y banco de SFX reales
  private musicHowl: Howl | null = null;
  private bossMusicHowl: Howl | null = null;
  private musicProbeDone = false;
  private customMusicUrl: string | null = null;
  private bossMusicActive = false;
  private sfxHowls = new Map<string, Howl>();
  private layerHowls = new Map<string, Howl[]>();
  private layerBuffers = new Map<string, AudioBuffer[]>();
  private layerBuffersLoading = false;
  private layerLastIdx = new Map<string, number>();
  private hitVariantIdx = 0;
  private sfxPreloaded = false;

  private readonly layerManifest: Record<string, string[]> = {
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

  constructor() {
    if (typeof window !== 'undefined') {
      // Precargar pista de menú de forma síncrona para que play() conserve el gesto del usuario
      const audio = new Audio('/audio/music/menu.mp3');
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      this.menuAudio = audio;

      // Precargar pista de Jefe Final (/audio/music/boss1.mp3)
      const bossAudio = new Audio('/audio/music/boss1.mp3');
      bossAudio.loop = true;
      bossAudio.preload = 'auto';
      bossAudio.volume = 0;
      this.bossAudio = bossAudio;

      // Precargar voz del Jefe Final (/audio/sfx/boss_voice.mp3)
      const bossVoice = new Audio('/audio/sfx/boss_voice.mp3');
      bossVoice.loop = false;
      bossVoice.preload = 'auto';
      bossVoice.volume = Math.min(1, this.sfxVolume * 1.15);
      this.bossVoiceAudio = bossVoice;

      // Precargar inmediatamente los SFX reales de /audio/sfx/ para que estén listos desde el primer ataque
      this.sfxPreloaded = true;
      void this.preloadCustomSfx();
    }
  }

  private musicTimer: number | null = null;
  private musicStep = 0;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  // Escala gótica en Re menor / Frigio (D5, F5, G5, A5, Bb5, D6)
  private readonly soulScale = [587.33, 698.46, 783.99, 880.0, 932.33, 1174.66];
  // Motivo litúrgico lento (D3, A2, Bb2, G2, F2, E2, A2, D3)
  private readonly liturgyNotes = [146.83, 110.0, 116.54, 98.0, 87.31, 82.41, 110.0, 146.83];

  public setMuted(muted: boolean): void {
    this.muted = muted;
    Howler.mute(muted);
    if (this.menuAudio) {
      this.menuAudio.muted = muted;
    }
    if (this.bossAudio) {
      this.bossAudio.muted = muted;
    }
    if (this.bossVoiceAudio) {
      this.bossVoiceAudio.muted = muted;
    }
    if (muted && this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // ignore
      }
      this.activeVoiceSource = null;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42 * this.sfxVolume, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.menuAudio && !this.menuAudio.paused && this.wantMenuMusic) {
      this.cancelMenuFade();
      this.menuAudio.volume = this.musicVolume;
    }
    if (this.musicHowl && this.musicHowl.playing() && !this.bossMusicActive) {
      this.musicHowl.volume(this.musicVolume);
    }
    if (this.bossAudio && !this.bossAudio.paused && this.bossMusicActive) {
      this.cancelBossFade();
      const scale = this.bossDialogueDuck ? 0.24 : 1.12;
      this.bossAudio.volume = Math.min(1, this.musicVolume * scale);
    }
    if (this.bossMusicHowl && this.bossMusicHowl.playing() && this.bossMusicActive) {
      this.bossMusicHowl.volume(Math.min(1, this.musicVolume * 1.1));
    }
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(0.075 * this.musicVolume, this.ctx.currentTime, 0.06);
    }
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(0.42 * this.sfxVolume, this.ctx.currentTime, 0.04);
    }
    if (this.bossVoiceAudio) {
      this.bossVoiceAudio.volume = Math.min(1, this.sfxVolume * 1.15);
    }
  }

  /** Pausa o reanuda la reproducción de voces activas (ej. monólogo del Jefe) junto con la pausa del juego */
  public setPaused(paused: boolean): void {
    const bv = this.bossVoiceAudio;
    if (!bv) return;
    if (paused) {
      if (!bv.paused && !bv.ended) {
        bv.pause();
        this.bossVoicePausedByGame = true;
      }
    } else if (this.bossVoicePausedByGame) {
      this.bossVoicePausedByGame = false;
      if (this.bossDialogueDuck && !bv.ended) {
        bv.muted = this.muted;
        bv.volume = Math.min(1, this.sfxVolume * 1.15);
        void bv.play().catch(() => {
          // ignore
        });
      }
    }
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Compresor en master para punch sin clipping con 100 enemigos
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42 * this.sfxVolume;

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 0.92;

      // Reverberación de catedral procedural
      const convolver = this.ctx.createConvolver();
      convolver.buffer = this.createCathedralImpulse(this.ctx, 1.55, 2.8);

      const reverbFilter = this.ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 2600;

      this.reverbBus = this.ctx.createGain();
      this.reverbBus.gain.value = 0.34;

      this.dryBus.connect(compressor);
      this.reverbBus.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    // Decodificar las voces de Ultimate y capas foley en Web Audio API apenas se desbloquea el AudioContext
    this.preloadUltimateVoices();
    void this.preloadLayerBuffers();
    if (!this.sfxPreloaded) {
      this.sfxPreloaded = true;
      void this.preloadCustomSfx();
    }
  }

  private preloadUltimateVoices(): void {
    if (!this.ctx) return;
    (['vaelen', 'lyra', 'kael', 'jayce'] as const).forEach((hero) => {
      void this.loadUltimateVoiceBuffer(hero);
    });
  }

  private async loadUltimateVoiceBuffer(hero: CharacterId): Promise<AudioBuffer | null> {
    if (hero === 'tsuki') return null;
    const existing = this.ultVoiceBuffers.get(hero);
    if (existing) return existing;
    if (!this.ctx) return null;
    const inFlight = this.ultVoiceLoading.get(hero);
    if (inFlight) return inFlight;

    const promise = (async (): Promise<AudioBuffer | null> => {
      const candidates =
        hero === 'jayce'
          ? ['/audio/sfx/jayce_excelsior.MP3', '/audio/sfx/jayce_excelsior.mp3', '/audio/sfx/ult_jayce_voice.mp3']
          : [`/audio/sfx/ult_${hero}_voice.mp3`, `/audio/sfx/ult_${hero}_voice.wav`];
      for (const baseUrl of candidates) {
        try {
          const res = await fetch(`${baseUrl}?v=8`, { cache: 'no-store' });
          const ct = res.headers.get('content-type') ?? '';
          if (!res.ok || ct.includes('text/html')) continue;
          const arr = await res.arrayBuffer();
          if (!this.ctx) return null;
          const decoded = await this.ctx.decodeAudioData(arr);
          this.ultVoiceBuffers.set(hero, decoded);
          return decoded;
        } catch {
          // probar siguiente candidato
        }
      }
      return null;
    })().finally(() => {
      this.ultVoiceLoading.delete(hero);
    });

    this.ultVoiceLoading.set(hero, promise);
    return promise;
  }

  private async preloadCustomSfx(): Promise<void> {
    const keys = [
      'slash',
      'needle',
      'energy',
      'lightning',
      'lightning_1',
      'lightning_2',
      'lightning_3',
      'flask',
      'nova',
      'hit',
      'crit',
      'hit_magic',
      'crit_magic',
      'hurt',
      'ult_charge',
      'ult_release',
      'ult_vaelen_charge',
      'ult_vaelen_release',
      'ult_vaelen_voice',
      'ult_lyra_charge',
      'ult_lyra_release',
      'ult_lyra_voice',
      'ult_kael_charge',
      'ult_kael_release',
      'ult_kael_voice',
      'levelup',
      'boss_horn',
    ];
    const exts = ['wav', 'mp3', 'ogg'];
    await Promise.all(
      keys.map(async (key) => {
        for (const ext of exts) {
          const url = `/audio/sfx/${key}.${ext}`;
          try {
            const res = await fetch(url, { method: 'HEAD' });
            if (!res.ok) continue;
            const ct = res.headers.get('content-type') ?? '';
            if (ct.includes('text/html')) continue;
            const howl = new Howl({
              src: [url],
              preload: true,
              pool: 8,
            });
            this.sfxHowls.set(key, howl);
            return;
          } catch {
            // fallback to procedural synth
          }
        }
      })
    );

    // Precargar capas foley reales CC0 (/audio/sfx/layers/*.ogg) para layering multipista
    for (const [group, files] of Object.entries(this.layerManifest)) {
      const howls = files.map(
        (file) =>
          new Howl({
            src: [`/audio/sfx/layers/${file}.ogg`],
            preload: true,
            pool: 6,
          })
      );
      this.layerHowls.set(group, howls);
    }
  }

  /** Decodifica las capas foley en AudioBuffers para procesarlas con filtros, fades y reverb de catedral */
  private async preloadLayerBuffers(): Promise<void> {
    if (!this.ctx || this.layerBuffersLoading) return;
    this.layerBuffersLoading = true;
    const ctx = this.ctx;
    await Promise.all(
      Object.entries(this.layerManifest).map(async ([group, files]) => {
        const buffers: AudioBuffer[] = [];
        for (const file of files) {
          try {
            const res = await fetch(`/audio/sfx/layers/${file}.ogg`);
            if (!res.ok) continue;
            const arr = await res.arrayBuffer();
            const buf = await ctx.decodeAudioData(arr);
            buffers.push(buf);
          } catch {
            // ignorar capa fallida; queda fallback en Howler
          }
        }
        if (buffers.length > 0) {
          this.layerBuffers.set(group, buffers);
        }
      })
    );
  }

  /**
   * Reproduce una capa foley real a través de Web Audio API con control preciso de:
   * - fade-in previo (`fadeInSec`) y fade-out posterior (`fadeOutSec`)
   * - filtro (`lowpassHz` / `highpassHz`) para esculpir cuerpo sin timbre seco
   * - profundidad espacial (`reverbSend` hacia `reverbBus` de catedral)
   */
  private playLayerFx(
    group: string,
    opts: {
      volume: number;
      rateMin?: number;
      rateMax?: number;
      delaySec?: number;
      fadeInSec?: number;
      fadeOutSec?: number;
      lowpassHz?: number;
      highpassHz?: number;
      reverbSend?: number;
    }
  ): boolean {
    if (this.muted || this.sfxVolume <= 0.001) return false;
    const {
      volume,
      rateMin = 0.92,
      rateMax = 1.08,
      delaySec = 0,
      fadeInSec = 0.004,
      fadeOutSec = 0.04,
      lowpassHz,
      highpassHz,
      reverbSend = 0.35,
    } = opts;

    const buffers = this.layerBuffers.get(group);
    if (!this.ctx || !this.dryBus || !this.reverbBus || !buffers || buffers.length === 0) {
      return this.playLayer(group, volume, rateMin, rateMax, Math.round(delaySec * 1000));
    }

    const last = this.layerLastIdx.get(group) ?? -1;
    let idx = Math.floor(Math.random() * buffers.length);
    if (buffers.length > 1 && idx === last) {
      idx = (idx + 1 + Math.floor(Math.random() * (buffers.length - 1))) % buffers.length;
    }
    this.layerLastIdx.set(group, idx);

    const buf = buffers[idx];
    const rate = rateMin + Math.random() * (rateMax - rateMin);
    const startAt = this.ctx.currentTime + Math.max(0, delaySec);
    const dur = buf.duration / rate;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, startAt);

    let tailNode: AudioNode = src;
    if (highpassHz) {
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(highpassHz, startAt);
      tailNode.connect(hp);
      tailNode = hp;
    }
    if (lowpassHz) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(lowpassHz, startAt);
      tailNode.connect(lp);
      tailNode = lp;
    }

    const env = this.ctx.createGain();
    const peakGain = Math.min(1.4, volume * 1.35);
    const fi = Math.min(fadeInSec, dur * 0.45);
    const fo = Math.min(fadeOutSec, dur * 0.65);

    if (fi > 0.004) {
      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(peakGain, startAt + fi);
    } else {
      env.gain.setValueAtTime(peakGain, startAt);
    }
    const fadeOutStart = Math.max(startAt + fi + 0.005, startAt + dur - fo);
    env.gain.setValueAtTime(peakGain, fadeOutStart);
    env.gain.exponentialRampToValueAtTime(0.0001, startAt + dur + 0.02);

    tailNode.connect(env);
    env.connect(this.dryBus);

    if (reverbSend > 0.01) {
      const wet = this.ctx.createGain();
      wet.gain.setValueAtTime(reverbSend, startAt);
      env.connect(wet);
      wet.connect(this.reverbBus);
    }

    src.start(startAt);
    src.stop(startAt + dur + 0.03);
    return true;
  }

  /**
   * Dispara una capa foley real en round-robin (sin repetir variante consecutiva),
   * con pitch aleatorio y micro-delay opcional para escalonado multipista tipo DAW.
   */
  private playLayer(
    group: string,
    volume: number,
    rateMin = 0.92,
    rateMax = 1.08,
    delayMs = 0
  ): boolean {
    if (this.muted || this.sfxVolume <= 0.001) return false;
    const pool = this.layerHowls.get(group);
    if (!pool || pool.length === 0) return false;

    const last = this.layerLastIdx.get(group) ?? -1;
    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === last) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    this.layerLastIdx.set(group, idx);

    const howl = pool[idx];
    if (!howl || howl.state() !== 'loaded') return false;

    const trigger = () => {
      if (this.muted || this.sfxVolume <= 0.001) return;
      const id = howl.play();
      howl.volume(Math.min(1, volume * this.sfxVolume), id);
      const rate = rateMin + Math.random() * (rateMax - rateMin);
      howl.rate(rate, id);
    };

    if (delayMs > 0) {
      window.setTimeout(trigger, delayMs);
    } else {
      trigger();
    }
    return true;
  }

  private playCustomSfx(key: string, volume = 0.55, pitchJitter = 0.08, _withReverb = true): boolean {
    const howl = this.sfxHowls.get(key);
    if (!howl || howl.state() !== 'loaded') return false;
    if (this.sfxVolume <= 0.001) return true;
    const id = howl.play();
    howl.volume(volume * this.sfxVolume, id);
    howl.rate(this.jitter(1.0, pitchJitter), id);
    return true;
  }

  private cancelMenuFade(): void {
    if (this.menuFadeRaf !== null) {
      window.cancelAnimationFrame(this.menuFadeRaf);
      this.menuFadeRaf = null;
    }
  }

  private fadeMenuVolume(target: number, durationMs: number, onDone?: () => void): void {
    const audio = this.menuAudio;
    if (!audio) return;
    this.cancelMenuFade();
    const startVol = audio.volume;
    const clampedTarget = Math.max(0, Math.min(1, target));
    if (durationMs <= 0 || Math.abs(clampedTarget - startVol) < 0.002) {
      audio.volume = clampedTarget;
      onDone?.();
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      audio.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * p));
      if (p < 1) {
        this.menuFadeRaf = window.requestAnimationFrame(step);
      } else {
        this.menuFadeRaf = null;
        onDone?.();
      }
    };
    this.menuFadeRaf = window.requestAnimationFrame(step);
  }

  /** Inicia la música del menú principal (/audio/music/menu.mp3) sin duplicados ni pérdida de gesto */
  public startMenuMusic(): void {
    this.wantMenuMusic = true;
    const audio = this.menuAudio;
    if (!audio || this.musicHowl?.playing()) return;

    audio.muted = this.muted;
    if (!audio.paused) {
      this.menuAutoplayBlocked = false;
      // Ya está sonando: asegurar que llegue al volumen objetivo si venía de un fade-out o estaba silenciado por autoplay
      if (audio.volume < this.musicVolume - 0.02) {
        this.fadeMenuVolume(this.musicVolume, 600);
      }
      return;
    }

    audio.volume = 0;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          this.menuAutoplayBlocked = false;
          if (!this.wantMenuMusic) {
            audio.pause();
            audio.currentTime = 0;
            return;
          }
          this.fadeMenuVolume(this.musicVolume, 1000);
        })
        .catch(() => {
          // El navegador bloqueó el autoplay con sonido: iniciar en silencio para tener el track listo a 0ms
          // y desmutear automáticamente en cuanto ocurra cualquier gesto del usuario.
          this.menuAutoplayBlocked = true;
          if (!this.wantMenuMusic || !this.menuAudio) return;
          this.menuAudio.muted = true;
          void this.menuAudio.play().catch(() => {
            // Se reintentará en el primer gesto del usuario
          });
        });
    } else {
      this.menuAutoplayBlocked = false;
      this.fadeMenuVolume(this.musicVolume, 1000);
    }
  }

  public isMenuAutoplayBlocked(): boolean {
    return this.menuAutoplayBlocked;
  }

  public stopMenuMusic(): void {
    this.wantMenuMusic = false;
    const audio = this.menuAudio;
    if (!audio) return;
    if (audio.paused) {
      this.cancelMenuFade();
      audio.volume = 0;
      return;
    }
    this.fadeMenuVolume(0, 460, () => {
      if (!this.wantMenuMusic && this.menuAudio) {
        this.menuAudio.pause();
        this.menuAudio.currentTime = 0;
      }
    });
  }

  private async probeCustomMusic(): Promise<string | null> {
    if (this.musicProbeDone) return this.customMusicUrl;
    this.musicProbeDone = true;
    for (const ext of ['mp3', 'ogg', 'wav']) {
      const url = `/audio/music/soundtrack.${ext}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const ct = res.headers.get('content-type') ?? '';
        if (res.ok && !ct.includes('text/html')) {
          this.customMusicUrl = url;
          return url;
        }
      } catch {
        // ignore
      }
    }
    return null;
  }

  private cancelBossFade(): void {
    if (this.bossFadeRaf !== null) {
      window.cancelAnimationFrame(this.bossFadeRaf);
      this.bossFadeRaf = null;
    }
  }

  private fadeBossVolume(target: number, durationMs: number, onDone?: () => void): void {
    const audio = this.bossAudio;
    if (!audio) return;
    this.cancelBossFade();
    const startVol = audio.volume;
    const clampedTarget = Math.max(0, Math.min(1, target));
    if (durationMs <= 0 || Math.abs(clampedTarget - startVol) < 0.002) {
      audio.volume = clampedTarget;
      onDone?.();
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      audio.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * p));
      if (p < 1) {
        this.bossFadeRaf = window.requestAnimationFrame(step);
      } else {
        this.bossFadeRaf = null;
        onDone?.();
      }
    };
    this.bossFadeRaf = window.requestAnimationFrame(step);
  }

  /** Crossfade suave entre música de exploración y pista de Jefe (/audio/music/boss1.mp3) */
  public setBossMusic(active: boolean): void {
    if (this.bossMusicActive === active) return;
    this.bossMusicActive = active;
    if (active) {
      // Silenciar música de exploración (Howl + drone procedural)
      if (this.musicHowl && this.musicHowl.playing()) {
        this.musicHowl.fade(this.musicHowl.volume(), 0, 750);
      }
      if (this.droneGain && this.ctx) {
        this.droneGain.gain.setTargetAtTime(0.001, this.ctx.currentTime, 0.25);
      }
      if (this.bossAudio) {
        this.bossAudio.muted = this.muted;
        this.bossAudio.currentTime = 0;
        this.bossAudio.volume = 0;
        const p = this.bossAudio.play();
        const targetVol = Math.min(1, this.musicVolume * (this.bossDialogueDuck ? 0.24 : 1.12));
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!this.bossMusicActive && this.bossAudio) {
              this.bossAudio.pause();
              return;
            }
            this.fadeBossVolume(targetVol, 1100);
          }).catch(() => {
            // fallback silencioso si el navegador bloqueó
          });
        } else {
          this.fadeBossVolume(targetVol, 1100);
        }
      }
    } else {
      if (this.bossAudio && !this.bossAudio.paused) {
        this.fadeBossVolume(0, 800, () => {
          if (!this.bossMusicActive && this.bossAudio) {
            this.bossAudio.pause();
            this.bossAudio.currentTime = 0;
          }
        });
      }
      if (this.bossMusicHowl && this.bossMusicHowl.playing()) {
        this.bossMusicHowl.fade(this.bossMusicHowl.volume(), 0, 900);
        window.setTimeout(() => {
          if (!this.bossMusicActive && this.bossMusicHowl) this.bossMusicHowl.stop();
        }, 950);
      }
      if (this.droneGain && this.ctx) {
        this.droneGain.gain.setTargetAtTime(0.075 * this.musicVolume, this.ctx.currentTime, 0.35);
      }
      if (this.musicHowl) {
        if (!this.musicHowl.playing()) {
          const id = this.musicHowl.play();
          this.musicHowl.fade(0, this.musicVolume, 1000, id);
        } else {
          this.musicHowl.fade(this.musicHowl.volume(), this.musicVolume, 1000);
        }
      }
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private createCathedralImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  private canPlay(key: string, minGapMs: number): boolean {
    if (this.muted || !this.ctx || !this.dryBus || !this.reverbBus || this.ctx.state !== 'running') {
      return false;
    }
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private jitter(base: number, pct = 0.06): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  // =========================================================================
  // MÚSICA AMBIENTAL GÓTICA (Soundtrack propio con Howler.js o Drone procedural)
  // =========================================================================
  public startMusic(): void {
    this.stopMenuMusic();
    if (this.musicHowl) {
      if (!this.musicHowl.playing()) {
        const id = this.musicHowl.play();
        this.musicHowl.fade(0, this.musicVolume, 1200, id);
      }
      return;
    }
    if (this.musicTimer !== null || !this.ctx || !this.dryBus || !this.reverbBus) return;

    void this.probeCustomMusic().then((url) => {
      if (url) {
        this.stopProceduralMusic();
        const howl = new Howl({
          src: [url],
          loop: true,
          html5: true,
          volume: 0,
        });
        this.musicHowl = howl;
        const id = howl.play();
        howl.fade(0, this.musicVolume, 1400, id);
      }
    });

    // Drone grave cálido (Re1 + La1 filtrados) mientras no haya soundtrack externo
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.0001, now);
    this.droneGain.gain.linearRampToValueAtTime(0.075 * this.musicVolume, now + 1.8);

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.value = 73.42; // D2

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 110.0; // A2

    this.droneOsc1.connect(filter);
    this.droneOsc2.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.dryBus);
    this.droneGain.connect(this.reverbBus);

    this.droneOsc1.start(now);
    this.droneOsc2.start(now);

    // Motivo espaciado con timbre de órgano/campana oscura
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !this.reverbBus || !this.dryBus || this.ctx.state !== 'running') return;
      const freq = this.liturgyNotes[this.musicStep % this.liturgyNotes.length];
      this.musicStep++;

      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const harm = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      harm.type = 'sine';
      harm.frequency.setValueAtTime(freq * 2.0, t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + 1.5);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 1.6);

      osc.connect(lp);
      harm.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);

      osc.start(t);
      harm.start(t);
      osc.stop(t + 1.65);
      harm.stop(t + 1.65);
    }, 1750);
  }

  private stopProceduralMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.droneOsc1) {
      try {
        this.droneOsc1.stop();
      } catch {
        // already stopped
      }
      this.droneOsc1 = null;
    }
    if (this.droneOsc2) {
      try {
        this.droneOsc2.stop();
      } catch {
        // already stopped
      }
      this.droneOsc2 = null;
    }
    this.droneGain = null;
  }

  public stopMusic(): void {
    this.stopProceduralMusic();
    this.bossMusicActive = false;
    this.cancelBossFade();
    if (this.bossAudio) {
      this.bossAudio.pause();
      this.bossAudio.currentTime = 0;
      this.bossAudio.volume = 0;
    }
    if (this.musicHowl) {
      this.musicHowl.stop();
    }
    if (this.bossMusicHowl) {
      this.bossMusicHowl.stop();
    }
  }

  // =========================================================================
  // SFX DE ARMAS Y COMBATE (Multicapa con Profundidad y Envolventes)
  // =========================================================================

  /** Dash / Esquive: whoosh limpio de aire + capa de tela (cero sonido de corte) */
  public playDash(charId: CharacterId = 'vaelen'): void {
    if (!this.canPlay('dash', 120) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    // 1. Whoosh de aire principal con timbre calibrado al peso del héroe
    if (charId === 'vaelen') {
      // Capa pesada y desplazamiento denso
      this.swoosh(t, 0.24, this.jitter(190), this.jitter(1150), 170, 0.42);
      this.playLayerFx('cloth', {
        volume: 0.42,
        rateMin: 0.78,
        rateMax: 0.94,
        delaySec: 0.015,
        fadeInSec: 0.03,
        fadeOutSec: 0.08,
        lowpassHz: 1800,
        reverbSend: 0.42,
      });
    } else if (charId === 'lyra') {
      // Deslizamiento etéreo y aireado
      this.swoosh(t, 0.22, this.jitter(420), this.jitter(2200), 380, 0.34);
      this.playLayerFx('cloth', {
        volume: 0.3,
        rateMin: 1.02,
        rateMax: 1.2,
        delaySec: 0.01,
        fadeInSec: 0.035,
        fadeOutSec: 0.09,
        highpassHz: 320,
        reverbSend: 0.55,
      });
    } else if (charId === 'tsuki') {
      // Ráfaga veloz y limpia de viento
      this.swoosh(t, 0.17, this.jitter(520), this.jitter(2900), 420, 0.38);
      this.playLayerFx('cloth', {
        volume: 0.34,
        rateMin: 1.12,
        rateMax: 1.32,
        delaySec: 0.006,
        fadeInSec: 0.02,
        fadeOutSec: 0.06,
        reverbSend: 0.32,
      });
    } else if (charId === 'jayce') {
      // Impulso aéreo rápido con una sutil cola de aire cargado
      this.swoosh(t, 0.2, this.jitter(340), this.jitter(2350), 290, 0.4);
      this.playLayerFx('cloth', {
        volume: 0.32,
        rateMin: 0.95,
        rateMax: 1.12,
        delaySec: 0.012,
        fadeInSec: 0.025,
        fadeOutSec: 0.07,
        reverbSend: 0.38,
      });
    } else {
      // Kael: abrigo acampanado ágil y tenso
      this.swoosh(t, 0.19, this.jitter(310), this.jitter(1850), 250, 0.38);
      this.playLayerFx('cloth', {
        volume: 0.38,
        rateMin: 0.92,
        rateMax: 1.1,
        delaySec: 0.01,
        fadeInSec: 0.025,
        fadeOutSec: 0.07,
        lowpassHz: 2400,
        reverbSend: 0.4,
      });
    }

    // 2. Micro-impulso de aire grave muy suave (sensación de impulso, no golpe)
    this.synthTone(t, 92, 46, 0.11, 'sine', 0.09, true);
  }

  /** Espadazo / Corte de guadaña (whoosh con pre-fade + foley metálico + profundidad en reverb) */
  public playSlash(evolved = false): void {
    if (!this.canPlay('slash', 110) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    // 1. Pre-fade de aire + barrido denso
    this.swoosh(t, evolved ? 0.29 : 0.2, this.jitter(270), this.jitter(1850), 190, evolved ? 0.42 : 0.32);
    this.playCustomSfx('slash', evolved ? 0.34 : 0.26, 0.11, true);

    // 2. Capa foley con profundidad en catedral (tela pesada + raspado metálico, sin samples de cuchillo)
    this.playLayerFx('cloth', {
      volume: evolved ? 0.34 : 0.26,
      rateMin: 0.72,
      rateMax: 0.92,
      delaySec: 0.01,
      fadeInSec: 0.018,
      fadeOutSec: 0.08,
      lowpassHz: 2400,
      reverbSend: 0.5,
    });
    if (evolved || Math.random() < 0.48) {
      this.playLayerFx('scrape', {
        volume: evolved ? 0.22 : 0.14,
        rateMin: 0.85,
        rateMax: 1.15,
        delaySec: 0.024,
        fadeInSec: 0.018,
        fadeOutSec: 0.09,
        highpassHz: 900,
        reverbSend: 0.62,
      });
    }

    // 3. Peso subgrave + eco de campana posterior en ataques evolucionados
    this.synthTone(t + 0.008, evolved ? 126 : 110, 38, evolved ? 0.24 : 0.15, 'sine', evolved ? 0.24 : 0.15, true);
    if (evolved) {
      this.playLayerFx('bell_heavy', {
        volume: 0.18,
        rateMin: 0.68,
        rateMax: 0.82,
        delaySec: 0.032,
        fadeInSec: 0.022,
        fadeOutSec: 0.16,
        lowpassHz: 2200,
        reverbSend: 0.75,
      });
    }
  }

  /**
   * Arquitectura cinematográfica de 6 capas para los ataques pesados de Vaelen ("Six: the hit"):
   * Bloque 1 (Anticipación en crescendo -> corte en seco): 1. Pull + 2. Rise + 3. Static
   * Micro-silencio de contraste (~14ms)
   * Bloque 2 (Impacto simultáneo): 4. Thunder + 5. Crack + 6. Hit
   */
  public playVaelenHeavySlash(evolved = false, connected = true): void {
    if (!this.canPlay('vaelen_slash', 120) || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) {
      return;
    }
    const t = this.ctx.currentTime;
    const preDur = evolved ? 0.082 : 0.066;
    const cutT = t + preDur;
    const hitT = cutT + 0.014; // Micro-vacío de 14ms para máximo impacto cinematográfico

    // === BLOQUE 1: ANTICIPACIÓN (Pull + Rise + Static en crescendo con corte seco) ===
    // 1. Pull (succión / vacío de aire)
    const pullSrc = this.ctx.createBufferSource();
    pullSrc.buffer = this.noiseBuffer;
    const pullFilter = this.ctx.createBiquadFilter();
    pullFilter.type = 'bandpass';
    pullFilter.Q.value = 1.9;
    pullFilter.frequency.setValueAtTime(this.jitter(220, 0.08), t);
    pullFilter.frequency.exponentialRampToValueAtTime(this.jitter(1180, 0.08), cutT);
    const pullGain = this.ctx.createGain();
    pullGain.gain.setValueAtTime(0.0005, t);
    pullGain.gain.exponentialRampToValueAtTime(evolved ? 0.28 : 0.21, cutT);
    pullGain.gain.linearRampToValueAtTime(0.0005, cutT + 0.005);
    pullSrc.connect(pullFilter);
    pullFilter.connect(pullGain);
    pullGain.connect(this.dryBus);
    pullGain.connect(this.reverbBus);
    pullSrc.start(t);
    pullSrc.stop(cutT + 0.012);

    // 2. Rise (elevación tonal filtrada)
    const riseOsc = this.ctx.createOscillator();
    riseOsc.type = 'triangle';
    riseOsc.frequency.setValueAtTime(this.jitter(evolved ? 84 : 96, 0.06), t);
    riseOsc.frequency.exponentialRampToValueAtTime(this.jitter(evolved ? 380 : 320, 0.06), cutT);
    const riseFilter = this.ctx.createBiquadFilter();
    riseFilter.type = 'lowpass';
    riseFilter.frequency.setValueAtTime(520, t);
    riseFilter.frequency.exponentialRampToValueAtTime(1900, cutT);
    const riseGain = this.ctx.createGain();
    riseGain.gain.setValueAtTime(0.0005, t);
    riseGain.gain.exponentialRampToValueAtTime(evolved ? 0.16 : 0.12, cutT);
    riseGain.gain.linearRampToValueAtTime(0.0005, cutT + 0.005);
    riseOsc.connect(riseFilter);
    riseFilter.connect(riseGain);
    riseGain.connect(this.dryBus);
    riseOsc.start(t);
    riseOsc.stop(cutT + 0.012);

    // 3. Static (crepitar de brasa / fricción de acero creciente)
    const staticSrc = this.ctx.createBufferSource();
    staticSrc.buffer = this.noiseBuffer;
    const staticFilter = this.ctx.createBiquadFilter();
    staticFilter.type = 'highpass';
    staticFilter.frequency.setValueAtTime(2600, t);
    staticFilter.frequency.exponentialRampToValueAtTime(5800, cutT);
    const staticGain = this.ctx.createGain();
    staticGain.gain.setValueAtTime(0.0005, t);
    staticGain.gain.exponentialRampToValueAtTime(evolved ? 0.15 : 0.11, cutT);
    staticGain.gain.linearRampToValueAtTime(0.0005, cutT + 0.004);
    staticSrc.connect(staticFilter);
    staticFilter.connect(staticGain);
    staticGain.connect(this.dryBus);
    staticSrc.start(t);
    staticSrc.stop(cutT + 0.01);

    // === BLOQUE 2: IMPACTO EN hitT (Thunder + Crack + Hit) ===
    const hitDelay = hitT - t;
    const impactScale = connected ? 1.0 : 0.72;

    // 4. Thunder (sub-bass drop + retumbe grave con cola en catedral)
    this.synthTone(
      hitT,
      this.jitter(evolved ? 142 : 126, 0.06),
      34,
      evolved ? 0.34 : 0.25,
      'sine',
      (evolved ? 0.34 : 0.26) * impactScale,
      true
    );
    this.noiseBurst(
      hitT,
      evolved ? 0.36 : 0.26,
      'lowpass',
      380,
      72,
      1.1,
      (evolved ? 0.26 : 0.19) * impactScale,
      true
    );
    this.playLayerFx('soft_heavy', {
      volume: (evolved ? 0.42 : 0.32) * impactScale,
      rateMin: 0.64,
      rateMax: 0.82,
      delaySec: hitDelay,
      fadeInSec: 0.005,
      fadeOutSec: 0.18,
      lowpassHz: 1400,
      reverbSend: 0.72,
    });
    if (evolved) {
      this.playLayerFx('bell_heavy', {
        volume: 0.2 * impactScale,
        rateMin: 0.62,
        rateMax: 0.76,
        delaySec: hitDelay + 0.016,
        fadeInSec: 0.015,
        fadeOutSec: 0.22,
        lowpassHz: 2100,
        reverbSend: 0.8,
      });
    }

    // 5. Crack (fractura / chasquido metálico seco en frecuencias medias-altas)
    this.noiseBurst(
      hitT,
      evolved ? 0.14 : 0.1,
      'bandpass',
      this.jitter(3600, 0.08),
      920,
      2.2,
      (evolved ? 0.24 : 0.18) * impactScale,
      true
    );
    this.playLayerFx(evolved ? 'plate_heavy' : 'metal_heavy', {
      volume: (evolved ? 0.3 : 0.22) * impactScale,
      rateMin: 0.76,
      rateMax: 0.96,
      delaySec: hitDelay + 0.003,
      fadeInSec: 0.004,
      fadeOutSec: 0.12,
      highpassHz: 420,
      reverbSend: 0.58,
    });

    // 6. Hit (transiente físico directo + cuerpo del golpe de guadaña)
    this.playLayerFx(connected ? 'punch_heavy' : 'cloth', {
      volume: (connected ? (evolved ? 0.44 : 0.36) : 0.3),
      rateMin: 0.72,
      rateMax: 0.92,
      delaySec: hitDelay,
      fadeInSec: 0.003,
      fadeOutSec: 0.1,
      lowpassHz: 2600,
      reverbSend: 0.45,
    });
    this.synthTone(
      hitT,
      this.jitter(215, 0.07),
      56,
      0.11,
      'triangle',
      (evolved ? 0.22 : 0.16) * impactScale,
      false
    );
  }

  /**
   * 6 Capas para Tsuki (Ronin de Ceniza):
   * Pull aéreo afilado + Rise metálico fino + Static de acero -> micro-corte 11ms -> Thunder seco + Crack agudo + Hit limpio
   */
  public playTsukiHeavySlash(evolved = false, isDash = false): void {
    if (!this.canPlay('tsuki_6l', 95) || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const preDur = isDash ? 0.052 : 0.042;
    const cutT = t + preDur;
    const hitT = cutT + 0.011;
    const hitDelay = hitT - t;

    // 1. Pull (corte de aire veloz en crescendo)
    this.noiseBurst(t, preDur, 'bandpass', 720, 3200, 2.2, isDash ? 0.22 : 0.16, false);
    // 2. Rise (armónico de acero ascendente)
    this.synthTone(t, 420, isDash ? 1680 : 1240, preDur, 'sine', 0.09, false);
    // 3. Static (fricción fina de filo)
    this.noiseBurst(t, preDur, 'highpass', 3800, 6800, 1.4, 0.11, false);

    // 4. Thunder (cuerpo seco y compacto)
    this.synthTone(hitT, 148, 44, isDash ? 0.18 : 0.13, 'sine', isDash ? 0.22 : 0.16, true);
    // 5. Crack (destello metálico agudo + chispa)
    this.playLayerFx('spark', {
      volume: isDash || evolved ? 0.24 : 0.17,
      rateMin: 1.12,
      rateMax: 1.38,
      delaySec: hitDelay,
      fadeInSec: 0.004,
      fadeOutSec: 0.09,
      highpassHz: 1500,
      reverbSend: 0.55,
    });
    this.bellTone(hitT + 0.006, this.jitter(isDash ? 2360 : 1920, 0.06), isDash ? 0.24 : 0.15, 0.08);
    // 6. Hit (desplazamiento limpio de tela/hoja)
    this.playLayerFx('cloth', {
      volume: isDash ? 0.34 : 0.26,
      rateMin: 1.15,
      rateMax: 1.35,
      delaySec: hitDelay,
      fadeInSec: 0.004,
      fadeOutSec: 0.07,
      highpassHz: 420,
      reverbSend: 0.45,
    });
  }

  /**
   * 6 Capas para Lyra (Tejedora Rúnica):
   * Pull etéreo + Rise frigio + Static shimmer -> micro-corte 12ms -> Thunder arcano + Crack cristalino + Hit pulso
   */
  public playLyraArcaneBurst(evolved = false): void {
    if (!this.canPlay('lyra_6l', 165) || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const preDur = evolved ? 0.062 : 0.05;
    const cutT = t + preDur;
    const hitT = cutT + 0.012;
    const hitDelay = hitT - t;

    // 1. Pull (succión arcana suave)
    this.noiseBurst(t, preDur, 'bandpass', 520, 1950, 2.4, 0.14, true);
    // 2. Rise (elevación armónica en escala Frigia)
    this.synthTone(t, 293.66, evolved ? 880 : 698.46, preDur, 'sine', 0.11, true);
    // 3. Static (shimmer cristalino)
    this.noiseBurst(t, preDur, 'highpass', 4200, 7200, 1.8, 0.08, false);

    // 4. Thunder (resonancia arcana grave en catedral)
    this.synthTone(hitT, 165, 48, evolved ? 0.24 : 0.18, 'sine', evolved ? 0.22 : 0.16, true);
    // 5. Crack (cristal rúnico)
    this.playLayerFx(evolved ? 'glass_chime' : 'glass_light', {
      volume: evolved ? 0.28 : 0.2,
      rateMin: 0.94,
      rateMax: 1.24,
      delaySec: hitDelay,
      fadeInSec: 0.005,
      fadeOutSec: 0.12,
      reverbSend: 0.72,
    });
    // 6. Hit (campana etérea)
    this.bellTone(hitT + 0.004, this.jitter(evolved ? 1174.66 : 880, 0.05), 0.24, 0.09);
  }

  /**
   * 6 Capas para Kael (Alquimista Carmesí):
   * Pull vacío de ignición + Rise siseo químico + Static tensión vidrio -> micro-corte 12ms -> Thunder detonación + Crack cristal + Hit ígneo
   */
  public playKaelAlchemicalBurst(evolved = false): void {
    if (!this.canPlay('kael_6l', 135) || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const preDur = evolved ? 0.064 : 0.05;
    const cutT = t + preDur;
    const hitT = cutT + 0.012;
    const hitDelay = hitT - t;

    // 1. Pull (vacío de ignición)
    this.noiseBurst(t, preDur, 'bandpass', 300, 1450, 1.8, 0.17, false);
    // 2. Rise (siseo de presión alquímica)
    this.synthTone(t, 140, 460, preDur, 'triangle', 0.1, false);
    // 3. Static (tensión de cristal)
    this.noiseBurst(t, preDur, 'highpass', 3200, 6200, 1.6, 0.1, false);

    // 4. Thunder (detonación grave)
    this.synthTone(hitT, evolved ? 152 : 132, 36, evolved ? 0.28 : 0.22, 'sine', evolved ? 0.3 : 0.24, true);
    this.noiseBurst(hitT, evolved ? 0.3 : 0.22, 'lowpass', 520, 95, 1.1, evolved ? 0.24 : 0.18, true);
    // 5. Crack (rotura de frasco de vidrio)
    this.playLayerFx('glass_light', {
      volume: evolved ? 0.32 : 0.26,
      rateMin: 0.92,
      rateMax: 1.22,
      delaySec: hitDelay,
      fadeInSec: 0.003,
      fadeOutSec: 0.1,
      reverbSend: 0.58,
    });
    // 6. Hit (golpe físico viscoso/explosivo)
    this.playLayerFx('soft_heavy', {
      volume: evolved ? 0.34 : 0.26,
      rateMin: 0.72,
      rateMax: 0.92,
      delaySec: hitDelay,
      fadeInSec: 0.004,
      fadeOutSec: 0.12,
      lowpassHz: 1800,
      reverbSend: 0.52,
    });
  }

  /**
   * 6 Capas para Jayce (Soberano del Relámpago):
   * Pull magnético + Rise carga voltaica + Static eléctrico -> micro-corte 12ms -> Thunder eléctrico + Crack arco + Hit lanza metálica
   */
  public playJayceVoltStrike(evolved = false, isSpin = false): void {
    if (!this.canPlay('jayce_6l', 110) || !this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const preDur = isSpin ? 0.062 : 0.05;
    const cutT = t + preDur;
    const hitT = cutT + 0.012;
    const hitDelay = hitT - t;

    // 1. Pull (vacío magnético)
    this.noiseBurst(t, preDur, 'bandpass', 420, 2100, 2.0, 0.18, false);
    // 2. Rise (carga voltaica ascendente)
    this.synthTone(t, 180, evolved ? 760 : 580, preDur, 'sawtooth', 0.08, false);
    // 3. Static (chisporroteo eléctrico)
    this.noiseBurst(t, preDur, 'highpass', 3600, 7400, 1.5, 0.13, false);

    // 4. Thunder (trueno voltaico)
    this.synthTone(hitT, evolved ? 156 : 138, 38, evolved ? 0.28 : 0.22, 'sine', evolved ? 0.28 : 0.22, true);
    this.noiseBurst(hitT, 0.22, 'lowpass', 460, 88, 1.2, 0.18, true);
    // 5. Crack (latigazo de arco eléctrico)
    this.noiseBurst(hitT, 0.11, 'bandpass', 4400, 1200, 2.6, 0.22, true);
    this.playLayerFx('spark', {
      volume: evolved ? 0.28 : 0.22,
      rateMin: 1.02,
      rateMax: 1.3,
      delaySec: hitDelay,
      fadeInSec: 0.003,
      fadeOutSec: 0.1,
      reverbSend: 0.6,
    });
    // 6. Hit (lanza ateniense de bronce)
    this.playLayerFx('metal_med', {
      volume: evolved ? 0.28 : 0.22,
      rateMin: 0.88,
      rateMax: 1.12,
      delaySec: hitDelay,
      fadeInSec: 0.004,
      fadeOutSec: 0.1,
      highpassHz: 480,
      reverbSend: 0.55,
    });
  }

  /** Filo fino de katana de Tsuki (acero rápido + foley slice agudo + mordida rasposa + armónico frío) */
  public playKatanaSlash(evolved = false, isDash = false): void {
    if (!this.canPlay('katana', 85) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    // 1. Corte de aire veloz y agudo
    this.swoosh(t, isDash ? 0.16 : 0.11, this.jitter(1200), this.jitter(5400), 700, isDash ? 0.38 : 0.28);
    // 2. Foley de desplazamiento + raspado metálico fino en catedral
    this.playLayerFx('cloth', {
      volume: isDash ? 0.32 : 0.24,
      rateMin: 1.12,
      rateMax: 1.34,
      delaySec: 0.004,
      fadeInSec: 0.01,
      fadeOutSec: 0.06,
      highpassHz: 450,
      reverbSend: 0.45,
    });
    if (evolved || isDash) {
      this.playLayerFx('scrape', {
        volume: 0.22,
        rateMin: 1.15,
        rateMax: 1.45,
        delaySec: 0.014,
        fadeInSec: 0.012,
        fadeOutSec: 0.08,
        highpassHz: 1200,
        reverbSend: 0.55,
      });
      this.playLayerFx('spark', {
        volume: 0.18,
        rateMin: 1.15,
        rateMax: 1.38,
        delaySec: 0.02,
        fadeInSec: 0.01,
        fadeOutSec: 0.09,
        reverbSend: 0.58,
      });
    }
    // 3. Brillo metálico fino + armónico cristalino frío
    this.noiseBurst(t + 0.008, 0.06, 'bandpass', this.jitter(5600), 2600, 4.6, evolved || isDash ? 0.18 : 0.12, true);
    this.bellTone(t + 0.012, this.jitter(isDash ? 2480 : 1960, 0.06), isDash ? 0.26 : 0.15, isDash ? 0.085 : 0.05);
    if (isDash) {
      this.synthTone(t, 260, 68, 0.12, 'triangle', 0.2, false);
    }
  }

  /** Esquive Perfecto / Parry de Katana (choque real de acero + chispas + campana estilo Sekiro) */
  public playKatanaParry(): void {
    if (!this.canPlay('katana_parry', 140) || !this.ctx) return;
    const t = this.ctx.currentTime;
    // 1. Choque real de acero + chispas metálicas
    this.playLayer('metal_heavy', 0.44, 1.05, 1.24, 0);
    this.playLayer('spark', 0.34, 1.12, 1.34, 10);
    // 2. Resonancia aguda de hoja + golpe subgrave seco
    this.bellTone(t, this.jitter(1760, 0.03), 0.48, 0.15);
    this.bellTone(t + 0.024, this.jitter(2637, 0.03), 0.38, 0.11);
    this.noiseBurst(t, 0.05, 'highpass', 4800, 2200, 2.2, 0.18, true);
    this.synthTone(t, 185, 46, 0.14, 'sine', 0.24, false);
  }

  /** Clic metálico seco de envaine en la vaina (saya) al detonar Cortes Latentes estilo Vergil / Sekiro */
  public playKatanaSheathe(): void {
    if (!this.canPlay('katana_sheathe', 200) || !this.ctx) return;
    const t = this.ctx.currentTime;
    // 1. Deslizamiento breve de acero entrando en la saya
    this.playLayerFx('scrape', {
      volume: 0.18,
      rateMin: 1.08,
      rateMax: 1.24,
      delaySec: 0,
      fadeInSec: 0.015,
      fadeOutSec: 0.05,
      highpassHz: 1100,
      reverbSend: 0.42,
    });
    this.noiseBurst(t, 0.085, 'bandpass', 3600, 1800, 5.5, 0.12, true);
    // 2. "CLACK / TING" metálico real de la tsuba cerrando
    this.playLayer('sheathe_click', 0.42, 1.02, 1.18, 72);
    this.bellTone(t + 0.075, 2960, 0.32, 0.14);
    this.bellTone(t + 0.085, 1480, 0.42, 0.1);
    this.synthTone(t + 0.075, 240, 62, 0.09, 'triangle', 0.2, false);
  }

  /** Cuchillos / Agujas metálicas (silbido afilado + chasquido metálico) */
  public playNeedle(evolved = false): void {
    if (!this.canPlay('needle', 75) || !this.ctx) return;
    if (this.playCustomSfx('needle', evolved ? 0.52 : 0.42, 0.1, false)) return;
    const t = this.ctx.currentTime;
    this.swoosh(t, 0.09, 1300, 3600, 880, evolved ? 0.25 : 0.19);
    this.noiseBurst(t, 0.035, 'highpass', 4600, 2800, 1.4, 0.15, false);
  }

  /** Bola de energía arcana de Lyra (pulso cristalino + zumbido etéreo) */
  public playEnergyOrb(evolved = false): void {
    if (!this.canPlay('energy', 85) || !this.ctx) return;
    if (this.playCustomSfx('energy', evolved ? 0.55 : 0.44, 0.09, true)) return;
    const t = this.ctx.currentTime;
    this.synthTone(t, this.jitter(evolved ? 660 : 540), this.jitter(260), 0.15, 'sine', 0.16, true);
    this.synthTone(t, this.jitter(evolved ? 1320 : 1080), this.jitter(480), 0.11, 'triangle', 0.08, true);
    this.swoosh(t, 0.13, 900, 2600, 620, 0.18);
  }

  /** Estocada eléctrica de lanza de Jayce (impulso aéreo + chasquido voltaico + chispas + bronce) */
  public playSpearThrust(evolved = false, isDash = false): void {
    if (!this.canPlay('spear', isDash ? 75 : 90) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;
    this.playLayerFx('cloth', {
      volume: isDash ? 0.3 : 0.22,
      rateMin: 1.04,
      rateMax: 1.24,
      delaySec: 0,
      fadeInSec: 0.012,
      fadeOutSec: 0.06,
      reverbSend: 0.42,
    });
    if (evolved || isDash) {
      this.playLayerFx('spark', {
        volume: 0.24,
        rateMin: 1.12,
        rateMax: 1.38,
        delaySec: 0.014,
        fadeInSec: 0.01,
        fadeOutSec: 0.09,
        reverbSend: 0.55,
      });
    }
    this.swoosh(t, isDash ? 0.17 : 0.12, this.jitter(680), this.jitter(3600), 420, isDash ? 0.36 : 0.26);
    this.noiseBurst(t + 0.006, isDash ? 0.09 : 0.055, 'highpass', this.jitter(3400), 1400, 1.8, isDash ? 0.28 : 0.18, true);
    this.synthTone(t, this.jitter(isDash ? 320 : 240), 58, isDash ? 0.16 : 0.11, 'sawtooth', isDash ? 0.15 : 0.09, false);
    this.bellTone(t + 0.01, this.jitter(evolved || isDash ? 1680 : 1240, 0.05), 0.18, 0.075);
  }

  /** Relámpago de Runa (3 variantes rotativas + trueno grave en catedral, sin monotonía) */
  public playLightning(): void {
    if (!this.canPlay('lightning', 230) || !this.ctx) return;
    const variants = ['lightning_1', 'lightning_2', 'lightning_3'];
    const pick = variants[Math.floor(Math.random() * variants.length)];
    const played =
      this.playCustomSfx(pick, 0.44 + Math.random() * 0.14, 0.16, true) ||
      this.playCustomSfx('lightning', 0.46, 0.15, true);
    const t = this.ctx.currentTime;
    // Cola sutil de trueno lejano en la catedral para dar peso orgánico distinto cada vez
    this.noiseBurst(t + 0.04, 0.55 + Math.random() * 0.25, 'lowpass', this.jitter(260, 0.22), 46, 0.8, 0.24, true);
    if (played) return;
    this.noiseBurst(t, 0.038, 'highpass', 3800, 1600, 0.8, 0.36, false);
    this.synthTone(t, this.jitter(130, 0.15), 34, 0.38, 'sine', 0.28, true);
  }

  /** Frasco Carmesí (cristal rompiéndose + ignición alquímica) */
  public playFlask(): void {
    if (!this.canPlay('flask', 140) || !this.ctx) return;
    if (this.playCustomSfx('flask', 0.58, 0.08, true)) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      this.noiseBurst(t + i * 0.014, 0.024, 'bandpass', this.jitter(4200 + i * 600, 0.12), 2400, 4.0, 0.16, true);
    }
    this.swoosh(t + 0.025, 0.42, 220, 1080, 160, 0.4);
    this.synthTone(t + 0.02, 118, 40, 0.22, 'sine', 0.24, true);
  }

  /** Onda de Sello (subgrave expansivo + resonancia coral oscura) */
  public playNova(): void {
    if (!this.canPlay('nova', 220) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    if (this.playCustomSfx('nova', 0.6, 0.06, true)) return;
    const t = this.ctx.currentTime;

    this.synthTone(t, 145, 36, 0.38, 'sine', 0.34, true);
    this.noiseBurst(t, 0.34, 'lowpass', 640, 110, 1.5, 0.24, true);
    this.synthTone(t, 146.83, 142, 0.42, 'triangle', 0.09, true);
    this.synthTone(t, 220.0, 214, 0.42, 'sine', 0.07, true);
  }

  /**
   * Impacto en enemigo con profundidad espacial y 3 perfiles físicos distintos:
   * - Perfil A: pre-fade (swell aéreo previo) + impacto profundo amortiguado + reverb
   * - Perfil B: golpe seco filtrado + eco metálico posterior con fade-out largo
   * - Perfil C: golpe resonante en armadura con pre-fade + cola grave en catedral
   */
  public playHit(isCrit = false, style: 'physical' | 'magic' = 'physical'): void {
    const throttleKey = `${style}_${isCrit ? 'crit' : 'hit'}`;
    if (!this.canPlay(throttleKey, isCrit ? 68 : 58) || !this.ctx) return;
    const t = this.ctx.currentTime;

    if (style === 'magic') {
      const sfxKey = isCrit ? 'crit_magic' : 'hit_magic';
      const hasBase = this.playCustomSfx(sfxKey, isCrit ? 0.34 : 0.24, 0.14, true);
      this.playLayerFx(isCrit ? 'glass_chime' : 'glass_light', {
        volume: isCrit ? 0.28 : 0.18,
        rateMin: 0.92,
        rateMax: 1.28,
        delaySec: isCrit ? 0.016 : 0.008,
        fadeInSec: 0.012,
        fadeOutSec: 0.09,
        reverbSend: 0.65,
      });
      if (isCrit) {
        this.synthTone(t, this.jitter(145, 0.08), 40, 0.16, 'sine', 0.2, true);
      }
      if (!hasBase) {
        this.bellTone(t, this.jitter(isCrit ? 1320 : 940, 0.08), isCrit ? 0.24 : 0.16, isCrit ? 0.14 : 0.09);
        this.synthTone(t, this.jitter(isCrit ? 880 : 620), 320, 0.12, 'sine', 0.12, true);
      }
      return;
    }

    if (isCrit) {
      // Crítico físico cinematográfico:
      // 1. Pre-fade (succión aérea rápida de 20ms que anticipa el golpe)
      this.swoosh(t, 0.06, 480, 1900, 320, 0.16);
      // 2. Impacto profundo (soft_heavy + plate_heavy filtrados + sub-bass drop)
      this.playLayerFx('soft_heavy', {
        volume: 0.42,
        rateMin: 0.68,
        rateMax: 0.86,
        delaySec: 0.01,
        fadeInSec: 0.008,
        fadeOutSec: 0.12,
        lowpassHz: 1500,
        reverbSend: 0.55,
      });
      this.playLayerFx('plate_heavy', {
        volume: 0.28,
        rateMin: 0.72,
        rateMax: 0.92,
        delaySec: 0.014,
        fadeInSec: 0.01,
        fadeOutSec: 0.14,
        lowpassHz: 2800,
        reverbSend: 0.62,
      });
      this.synthTone(t + 0.01, this.jitter(172, 0.08), 34, 0.22, 'sine', 0.28, true);
      // 3. Cola posterior con fade-out largo (campana gótica grave + chispa metálica)
      this.playLayerFx('bell_heavy', {
        volume: 0.24,
        rateMin: 0.6,
        rateMax: 0.76,
        delaySec: 0.036,
        fadeInSec: 0.024,
        fadeOutSec: 0.22,
        lowpassHz: 2400,
        reverbSend: 0.78,
      });
      this.playLayerFx('spark', {
        volume: 0.18,
        rateMin: 1.08,
        rateMax: 1.32,
        delaySec: 0.028,
        fadeInSec: 0.014,
        fadeOutSec: 0.1,
        highpassHz: 1400,
        reverbSend: 0.6,
      });
      return;
    }

    // Impacto físico normal: alterna 3 perfiles claramente distintos con profundidad y fades
    const profile = this.hitVariantIdx % 3;
    this.hitVariantIdx = (this.hitVariantIdx + 1) % 3;

    if (profile === 0) {
      // Perfil A: Pre-fade aéreo (fade antes) + golpe profundo amortiguado en catedral
      this.swoosh(t, 0.055, 340, 1250, 260, 0.13);
      this.playLayerFx('soft_heavy', {
        volume: 0.36,
        rateMin: 0.74,
        rateMax: 0.94,
        delaySec: 0.016,
        fadeInSec: 0.018,
        fadeOutSec: 0.11,
        lowpassHz: 1450,
        reverbSend: 0.52,
      });
      this.synthTone(t + 0.014, this.jitter(132, 0.1), 42, 0.095, 'sine', 0.18, true);
    } else if (profile === 1) {
      // Perfil B: Golpe compacto + resonancia metálica posterior (fade posterior en reverb)
      this.playLayerFx('punch_med', {
        volume: 0.28,
        rateMin: 0.72,
        rateMax: 0.9,
        delaySec: 0,
        fadeInSec: 0.005,
        fadeOutSec: 0.07,
        lowpassHz: 1200,
        reverbSend: 0.38,
      });
      this.playLayerFx('metal_med', {
        volume: 0.22,
        rateMin: 0.64,
        rateMax: 0.84,
        delaySec: 0.032,
        fadeInSec: 0.022,
        fadeOutSec: 0.15,
        lowpassHz: 2400,
        reverbSend: 0.68,
      });
      this.synthTone(t, this.jitter(124, 0.09), 44, 0.08, 'sine', 0.15, true);
    } else {
      // Perfil C: Armadura/placa con pre-fade de tela + cola subgrave profunda posterior
      this.playLayerFx('cloth', {
        volume: 0.22,
        rateMin: 0.86,
        rateMax: 1.06,
        delaySec: 0,
        fadeInSec: 0.02,
        fadeOutSec: 0.06,
        lowpassHz: 2000,
        reverbSend: 0.4,
      });
      this.playLayerFx('plate_med', {
        volume: 0.3,
        rateMin: 0.68,
        rateMax: 0.88,
        delaySec: 0.012,
        fadeInSec: 0.01,
        fadeOutSec: 0.13,
        lowpassHz: 1850,
        reverbSend: 0.58,
      });
      this.synthTone(t + 0.024, this.jitter(112, 0.1), 38, 0.13, 'sine', 0.19, true);
    }
  }

  /** Muerte de enemigo (ceniza disipándose o campana funeral para jefes) */
  public playEnemyDeath(isBoss = false): void {
    if (!this.canPlay(isBoss ? 'boss_death' : 'death', isBoss ? 300 : 85) || !this.ctx) return;
    const t = this.ctx.currentTime;

    if (isBoss) {
      // Campana funeral profunda + caída subgrave
      this.synthTone(t, 110, 42, 1.2, 'sine', 0.34, true);
      this.bellTone(t, 146.83, 1.8, 0.22);
      this.bellTone(t + 0.18, 220.0, 1.6, 0.14);
      this.noiseBurst(t, 0.7, 'lowpass', 420, 90, 1.0, 0.22, true);
    } else {
      // Siseo breve de ceniza
      this.noiseBurst(t, 0.11, 'bandpass', 1400, 650, 1.6, 0.07, true);
    }
  }

  /** Daño recibido por el jugador (impacto seco en armadura/carne, sin zumbido robótico) */
  public playPlayerHurt(): void {
    if (!this.canPlay('hurt', 220) || !this.ctx) return;
    if (this.playCustomSfx('hurt', 0.62, 0.08, false)) return;
    const t = this.ctx.currentTime;
    this.synthTone(t, 120, 42, 0.18, 'sine', 0.28, false);
    this.noiseBurst(t, 0.14, 'lowpass', 720, 140, 1.1, 0.26, true);
  }

  /** Baja temporalmente la música de fondo para dar impacto cinematográfico a las Ultimates */
  private duckMusic(durationMs = 2600, floorFactor = 0.16): void {
    const targetVol = this.musicVolume * floorFactor;
    if (this.musicHowl && this.musicHowl.playing() && !this.bossMusicActive) {
      this.musicHowl.fade(this.musicHowl.volume(), targetVol, 220);
      window.setTimeout(() => {
        if (this.musicHowl && this.musicHowl.playing() && !this.bossMusicActive) {
          this.musicHowl.fade(this.musicHowl.volume(), this.musicVolume, 900);
        }
      }, durationMs);
    }
    if (this.bossMusicHowl && this.bossMusicHowl.playing() && this.bossMusicActive) {
      const bossVol = Math.min(1, this.musicVolume * 1.1);
      this.bossMusicHowl.fade(this.bossMusicHowl.volume(), bossVol * floorFactor, 220);
      window.setTimeout(() => {
        if (this.bossMusicHowl && this.bossMusicHowl.playing() && this.bossMusicActive) {
          this.bossMusicHowl.fade(this.bossMusicHowl.volume(), bossVol, 900);
        }
      }, durationMs);
    }
    if (this.droneGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.droneGain.gain.cancelScheduledValues(now);
      this.droneGain.gain.setTargetAtTime(0.012 * this.musicVolume, now, 0.08);
      this.droneGain.gain.setTargetAtTime(0.075 * this.musicVolume, now + durationMs / 1000, 0.35);
    }
  }

  /** Curva de saturación suave para que los subgraves (26–55 Hz) retumben tanto en auriculares como en parlantes */
  private createSaturationCurve(drive = 2.6): Float32Array<ArrayBuffer> {
    const samples = 512;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive);
    }
    return curve;
  }

  /** Subgrave cinematográfico con saturación armónica controlada (bass drop / braam) */
  private subBassDrop(
    startTime: number,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    drive = 2.4,
    withReverb = true
  ): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const oscSub = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    const shaper = this.ctx.createWaveShaper();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(startFreq, startTime);
    oscSub.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration * 0.72);
    oscSub.frequency.exponentialRampToValueAtTime(Math.max(18, endFreq * 0.85), startTime + duration);

    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(startFreq * 1.5, startTime);
    oscHarm.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq * 2.0), startTime + duration * 0.75);

    shaper.curve = this.createSaturationCurve(drive);
    shaper.oversample = '2x';

    lp.type = 'lowpass';
    lp.Q.value = 1.8;
    lp.frequency.setValueAtTime(520, startTime);
    lp.frequency.exponentialRampToValueAtTime(95, startTime + duration * 0.85);

    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    g.gain.setValueAtTime(volume * 0.92, startTime + Math.min(0.22, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.34;

    oscSub.connect(shaper);
    oscHarm.connect(harmGain);
    harmGain.connect(shaper);
    shaper.connect(lp);
    lp.connect(g);
    g.connect(this.dryBus);
    if (withReverb) g.connect(this.reverbBus);

    oscSub.start(startTime);
    oscHarm.start(startTime);
    oscSub.stop(startTime + duration + 0.04);
    oscHarm.stop(startTime + duration + 0.04);
  }

  /** Braam cinematográfico de metales oscuros (acorde grave saturado con barrido de filtro) */
  private darkBraam(startTime: number, freqs: number[], duration: number, volume: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.4;
    lp.frequency.setValueAtTime(1450, startTime);
    lp.frequency.exponentialRampToValueAtTime(160, startTime + duration);

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.createSaturationCurve(2.2);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    shaper.connect(lp);
    lp.connect(g);
    g.connect(this.dryBus);
    g.connect(this.reverbBus);

    freqs.forEach((f) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, startTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * 0.94), startTime + duration);
      osc.connect(shaper);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.04);
    });
  }

  private playVoiceBufferNow(buf: AudioBuffer): void {
    if (!this.ctx || this.muted || this.sfxVolume <= 0.001) return;
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // ignore
      }
      this.activeVoiceSource = null;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    // Salida seca directa + 22% reverb de catedral para presencia cinematográfica dentro del templo
    const dryGain = this.ctx.createGain();
    dryGain.gain.value = Math.min(1.15, 0.96 * this.sfxVolume);
    src.connect(dryGain);
    dryGain.connect(this.ctx.destination);

    if (this.reverbBus) {
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = Math.min(0.45, 0.24 * this.sfxVolume);
      src.connect(wetGain);
      wetGain.connect(this.reverbBus);
    }

    src.onended = () => {
      if (this.activeVoiceSource === src) this.activeVoiceSource = null;
    };
    this.activeVoiceSource = src;
    src.start(0);
  }

  public playBossIntroVoice(): void {
    this.bossDialogueDuck = true;
    this.bossVoicePausedByGame = false;
    if (this.bossAudio && this.bossMusicActive) {
      this.fadeBossVolume(Math.min(1, this.musicVolume * 0.24), 420);
    }
    const bv = this.bossVoiceAudio;
    if (!bv) return;
    bv.muted = this.muted;
    bv.volume = Math.min(1, this.sfxVolume * 1.15);
    bv.currentTime = 0;
    if (this.muted || this.sfxVolume <= 0.001) return;
    void bv.play().catch(() => {
      // fallback silencioso si el navegador bloquea
    });
  }

  public stopBossIntroVoice(): void {
    this.bossDialogueDuck = false;
    this.bossVoicePausedByGame = false;
    if (this.bossVoiceAudio) {
      this.bossVoiceAudio.pause();
      this.bossVoiceAudio.currentTime = 0;
    }
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // ignore
      }
      this.activeVoiceSource = null;
    }
    if (this.bossAudio && this.bossMusicActive && !this.bossAudio.paused) {
      this.fadeBossVolume(Math.min(1, this.musicVolume * 1.12), 900);
    }
  }

  private playUltimateVoice(charId: CharacterId): boolean {
    if (charId === 'tsuki') return false;
    if (this.muted || this.sfxVolume <= 0.001) return false;
    if (!this.ctx) this.unlock();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const cached = this.ultVoiceBuffers.get(charId);
    if (cached) {
      this.playVoiceBufferNow(cached);
      return true;
    }
    // Si todavía no había terminado de decodificar, esperar la carga y dispararlo al instante (con fallback HTMLAudioElement)
    void this.loadUltimateVoiceBuffer(charId).then((buf) => {
      if (buf) {
        this.playVoiceBufferNow(buf);
      } else if (charId === 'jayce' && !this.muted && this.sfxVolume > 0.001) {
        const a = new Audio('/audio/sfx/jayce_excelsior.MP3?v=8');
        a.volume = Math.min(1, this.sfxVolume);
        void a.play().catch(() => {});
      }
    });
    return true;
  }

  /** Sonido cinematográfico especial al iniciar la Ultimate (carga / ascensión del Perihelio) */
  public playUltimateCharge(charId: CharacterId): void {
    if (!this.canPlay('ult_charge', 400)) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.duckMusic(charId === 'lyra' ? 5400 : 4800, 0.09);

    // Línea de voz limpia del personaje (Vaelen / Lyra / Kael / Jayce)
    const hasVoice = this.playUltimateVoice(charId);

    // Si existe un archivo específico del héroe en /audio/sfx/ult_<heroe>_charge.(mp3|ogg|wav), priorizarlo
    if (this.playCustomSfx(`ult_${charId}_charge`, hasVoice ? 0.35 : 0.82, 0.01, true)) return;
    if (!hasVoice) {
      this.playCustomSfx('ult_charge', 0.38, 0.02, true);
    }

    const t = this.ctx.currentTime;
    // Truco de "micro-silencio / vacío" de 110ms justo antes del impacto para multiplicar el golpe del Bass Drop
    const detAt =
      charId === 'lyra' ? 2.25 : charId === 'vaelen' ? 1.95 : charId === 'tsuki' || charId === 'jayce' ? 1.65 : 1.85;
    if (this.masterGain && !this.muted) {
      const baseMaster = 0.42 * this.sfxVolume;
      const vacStart = t + Math.max(0.4, detAt - 0.13);
      this.masterGain.gain.setValueAtTime(baseMaster, vacStart);
      this.masterGain.gain.exponentialRampToValueAtTime(0.025, vacStart + 0.04);
      this.masterGain.gain.setValueAtTime(0.025, t + detAt - 0.015);
      this.masterGain.gain.linearRampToValueAtTime(baseMaster, t + detAt + 0.01);
    }

    const bed = hasVoice ? 0.34 : 0.92;
    // Reverse-cymbal / succión de energía ascendente que culmina justo en el micro-silencio previo al impacto
    this.noiseBurst(t + 0.15, Math.max(0.8, detAt - 0.3), 'bandpass', 240, 4200, 3.8, 0.22 * bed, true);
    // Destello cristalino "lock-in" justo al entrar al micro-silencio
    this.bellTone(t + detAt - 0.14, charId === 'lyra' ? 1760.0 : charId === 'vaelen' ? 1174.66 : 1396.91, 0.18, 0.12);

    if (charId === 'lyra') {
      // Colchón subgrave + tensión armónica ascendente para "The power of the sun!"
      this.subBassDrop(t, 130, 32, 2.08, 0.38 * bed, 2.0, true);
      this.darkBraam(t, [55.0, 110.0, 164.81], 2.05, 0.14 * bed);
      this.synthTone(t + 0.25, 220, 880, 1.8, 'sine', 0.08 * bed, true);
    } else if (charId === 'vaelen') {
      // "LET JUDGMENT FALL" — Órgano de catedral + campanas sagradas ascendentes
      this.darkBraam(t, [36.71, 73.42, 110.0, 146.83], 1.78, 0.26 * bed);
      this.bellTone(t, 293.66, 2.0, 0.19 * bed);
      this.bellTone(t + 0.32, 440.0, 1.9, 0.18 * bed);
      this.bellTone(t + 0.64, 587.33, 2.0, 0.19 * bed);
      this.bellTone(t + 0.98, 880.0, 1.6, 0.16 * bed);
      this.swoosh(t + 0.25, 1.35, 160, 1100, 220, 0.24 * bed);
    } else if (charId === 'tsuki') {
      // Tsuki — Desenvaine de katana en silencio lunar + viento cortante + campana fría
      this.subBassDrop(t, 96, 28, 1.45, 0.36 * bed, 2.0, true);
      this.noiseBurst(t + 0.08, 0.38, 'bandpass', 2400, 5200, 4.5, 0.22 * bed, true);
      this.bellTone(t + 0.18, 880.0, 1.4, 0.14 * bed);
      this.bellTone(t + 0.56, 1318.5, 1.2, 0.13 * bed);
    } else if (charId === 'jayce') {
      // Jayce — Carga voltaica ateniense: arcos ascendentes + bronce resonante + trueno contenido
      this.subBassDrop(t, 108, 32, 1.5, 0.38 * bed, 2.2, true);
      this.noiseBurst(t + 0.05, 1.35, 'highpass', 1800, 5600, 2.8, 0.24 * bed, true);
      this.bellTone(t + 0.1, 587.33, 1.4, 0.16 * bed);
      this.bellTone(t + 0.42, 880.0, 1.3, 0.15 * bed);
      this.bellTone(t + 0.78, 1174.66, 1.1, 0.15 * bed);
    } else {
      // "ALL MATTER DISSOLVES" — Presión alquímica ascendente + efervescencia cristalina
      this.subBassDrop(t, 42, 112, 1.68, 0.42 * bed, 2.3, true);
      this.noiseBurst(t, 1.55, 'bandpass', 420, 3100, 3.6, 0.22 * bed, true);
      [293.66, 349.23, 440.0, 523.25, 659.25, 880.0].forEach((f, idx) => {
        this.bellTone(t + idx * 0.22, f, 0.85, 0.13 * bed);
      });
    }
  }

  /** Sonido cinematográfico de detonación de Ultimate (multicapa: transiente + subgrave + firma de héroe) */
  public playUltimateRelease(charId: CharacterId): void {
    if (!this.canPlay('ult_release', 400) || !this.ctx) return;

    if (this.playCustomSfx(`ult_${charId}_release`, 0.9, 0.01, true)) return;
    this.playCustomSfx('ult_release', 0.46, 0.02, true);

    const t = this.ctx.currentTime;
    if (charId === 'lyra') {
      // "THE POWER OF THE SUN" — Estallido Solar Esmeralda: grieta de plasma + bass drop sísmico + coro armónico
      this.noiseBurst(t, 0.08, 'highpass', 3800, 950, 0.9, 0.46, false);
      this.subBassDrop(t, 112, 22, 2.6, 0.78, 3.4, true);
      this.synthTone(t + 0.015, 64, 21, 2.4, 'sine', 0.48, false);
      this.darkBraam(t + 0.01, [36.71, 73.42, 110.0, 146.83, 220.0], 2.3, 0.36);
      this.noiseBurst(t + 0.04, 2.2, 'lowpass', 480, 38, 0.85, 0.5, true);
      [587.33, 880.0, 1174.66, 1760.0].forEach((f, idx) => {
        this.bellTone(t + 0.05 + idx * 0.06, f, 2.3 - idx * 0.2, 0.15 - idx * 0.02);
      });
    } else if (charId === 'vaelen') {
      // "LET JUDGMENT FALL" — Campana monumental de catedral + trueno solar + apertura celeste
      this.noiseBurst(t, 0.09, 'highpass', 2600, 720, 0.85, 0.42, false);
      this.subBassDrop(t, 118, 25, 2.2, 0.72, 3.0, true);
      this.synthTone(t + 0.02, 58, 24, 1.9, 'sine', 0.42, false);
      this.darkBraam(t + 0.01, [73.42, 110.0, 146.83, 220.0, 293.66], 2.0, 0.34);
      this.bellTone(t, 146.83, 2.8, 0.26);
      this.bellTone(t, 293.66, 2.5, 0.22);
      this.bellTone(t + 0.02, 352.0, 2.2, 0.15);
      this.bellTone(t + 0.05, 587.33, 2.4, 0.18);
      this.swoosh(t + 0.06, 1.45, 210, 1650, 130, 0.48);
    } else if (charId === 'tsuki') {
      // Tsuki — Corte Dimensional (estilo Raiden): rasgadura espacial de acero + bass drop + estallido de cristal
      this.noiseBurst(t, 0.08, 'highpass', 5200, 1400, 1.1, 0.52, false);
      this.subBassDrop(t, 124, 22, 2.25, 0.78, 3.2, true);
      this.darkBraam(t + 0.01, [55.0, 110.0, 164.81, 220.0], 1.75, 0.3);
      this.swoosh(t + 0.02, 0.34, 420, 4600, 260, 0.5);
      [880.0, 1318.5, 1760.0].forEach((f, idx) => {
        this.bellTone(t + 0.03 + idx * 0.05, f, 1.4, 0.13);
      });
    } else if (charId === 'jayce') {
      // Jayce — Juicio del Único: trueno colosal + 3 impactos de lanza eléctrica + subgrave
      this.playLightning();
      this.noiseBurst(t, 0.1, 'highpass', 4600, 1200, 1.0, 0.54, false);
      this.subBassDrop(t, 132, 24, 2.2, 0.78, 3.2, true);
      this.darkBraam(t + 0.01, [73.42, 110.0, 146.83, 220.0], 1.85, 0.32);
      [0.08, 0.22, 0.38].forEach((off, idx) => {
        this.noiseBurst(t + off, 0.14, 'bandpass', 2400 + idx * 600, 620, 2.0, 0.28, true);
        this.bellTone(t + off, 587.33 * (1 + idx * 0.25), 1.1, 0.14);
      });
    } else {
      // "ALL MATTER DISSOLVES" — Estallido de cristal alquímico + subgrave + 4 detonaciones en cadena
      this.noiseBurst(t, 0.12, 'highpass', 4200, 1400, 1.2, 0.44, false);
      this.subBassDrop(t, 128, 25, 2.1, 0.72, 3.1, true);
      this.darkBraam(t + 0.01, [65.41, 98.0, 130.81, 196.0], 1.8, 0.32);
      this.noiseBurst(t + 0.03, 1.5, 'lowpass', 720, 58, 1.0, 0.44, true);
      [0.14, 0.29, 0.46, 0.64].forEach((offset, idx) => {
        this.subBassDrop(t + offset, 95 - idx * 8, 32, 0.42, 0.36, 2.2, true);
        this.noiseBurst(t + offset, 0.22, 'bandpass', 1800 + idx * 420, 420, 2.2, 0.24, true);
        this.bellTone(t + offset, 440 + idx * 110, 0.65, 0.11);
      });
    }
  }

  /** Recolección de gema de alma (campanilla cristalina en catedral) */
  public playGem(): void {
    if (!this.canPlay('gem', 50) || !this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = this.soulScale[this.gemStep % this.soulScale.length];
    this.gemStep = (this.gemStep + 1) % this.soulScale.length;
    this.bellTone(t, this.jitter(freq, 0.015), 0.28, 0.085);
  }

  /** Comunión de Ceniza / Subida de nivel (acorde solemne de órgano y campana en Re menor) */
  public playLevelUp(): void {
    if (!this.canPlay('lvl', 250) || !this.ctx) return;
    if (this.playCustomSfx('levelup', 0.62, 0.02, true)) return;
    const t = this.ctx.currentTime;
    const chord = [146.83, 220.0, 293.66, 349.23, 440.0]; // Dm9 solemne
    chord.forEach((f, idx) => {
      this.synthTone(t + idx * 0.04, f, f * 1.003, 0.95, 'triangle', 0.085, true);
    });
    this.bellTone(t + 0.16, 587.33, 1.1, 0.12);
  }

  /** Cuerno de guerra + campana al aparecer un Jefe */
  public playBossHorn(): void {
    if (!this.canPlay('boss', 450) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    if (this.playCustomSfx('boss_horn', 0.7, 0.02, true)) return;
    const t = this.ctx.currentTime;

    [73.42, 74.1, 110.0].forEach((f) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * 0.96, t + 1.15);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, t);
      lp.frequency.linearRampToValueAtTime(680, t + 0.35);
      lp.frequency.exponentialRampToValueAtTime(160, t + 1.2);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.25);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t);
      osc.stop(t + 1.3);
    });

    this.bellTone(t + 0.05, 146.83, 1.7, 0.18);
  }

  /** Síntesis procedural Web Audio (0ms latencia, 0 decode) al abrirse el Portal en Llamas del Jefe */
  public playPortalOpen(): void {
    if (!this.canPlay('portal_open', 400) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    // 1. Subgrave dimensional en Re (D1 -> D2 -> D1)
    this.synthTone(t, 55, 110, 0.26, 'sine', 0.22, true);
    this.synthTone(t + 0.18, 110, 36.71, 0.95, 'sine', 0.24, true);

    // 2. Ignición de llamas arcanas (ruido filtrado resonante ascendente)
    this.noiseBurst(t, 0.78, 'bandpass', 240, 1650, 2.2, 0.2, true);
    this.noiseBurst(t + 0.12, 0.65, 'lowpass', 920, 180, 1.4, 0.16, true);

    // 3. Acorde litúrgico FM (Re menor / quinta justa en campana de catedral)
    this.bellTone(t + 0.04, 146.83, 1.85, 0.17);
    this.bellTone(t + 0.14, 220.0, 1.55, 0.12);
    this.bellTone(t + 0.24, 293.66, 1.35, 0.09);
  }

  /** Síntesis procedural Web Audio al cruzar el Portal hacia la Dimensión del Solsticio */
  public playPortalEnter(): void {
    if (!this.canPlay('portal_enter', 500) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    // Barrido de distorsión espacial con 2 osciladores desafinados + filtro paso-bajo
    const freqs = [110.0, 111.4, 164.81];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 1.4, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, t + 1.15);

      lp.type = 'lowpass';
      lp.Q.value = 3.2;
      lp.frequency.setValueAtTime(1400, t);
      lp.frequency.exponentialRampToValueAtTime(140, t + 1.1);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.095, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.25);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(t);
      osc.stop(t + 1.3);
    }

    // Golpe de vacío + estela de ceniza en reverb de catedral
    this.noiseBurst(t, 0.9, 'bandpass', 1900, 190, 2.4, 0.18, true);
    this.bellTone(t + 0.08, 73.42, 2.2, 0.2);
  }

  /** Reliquia / Cofre / Ofrenda en el Santuario */
  public playPickupSpecial(): void {
    if (!this.canPlay('special', 140) || !this.ctx) return;
    const t = this.ctx.currentTime;
    [440.0, 587.33, 880.0].forEach((f, idx) => {
      this.bellTone(t + idx * 0.065, f, 0.55, 0.11);
    });
  }

  /** Clic sutil de interfaz (piedra/pergamino) */
  public playUiClick(): void {
    if (!this.canPlay('ui', 40) || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.025, 'bandpass', 1800, 900, 2.0, 0.06, false);
    this.synthTone(t, 320, 180, 0.03, 'triangle', 0.04, false);
  }

  // =========================================================================
  // PRIMITIVAS DE SÍNTESIS
  // =========================================================================
  private synthTone(
    startTime: number,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    withReverb: boolean
  ): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    g.gain.setValueAtTime(0.0005, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.012, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    osc.connect(g);
    g.connect(this.dryBus);
    if (withReverb) g.connect(this.reverbBus);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private bellTone(startTime: number, freq: number, duration: number, volume: number): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus) return;
    // Fundamental + parcial metálico (2.76x típico de campana)
    [
      { mult: 1.0, vol: volume, dur: duration },
      { mult: 2.756, vol: volume * 0.32, dur: duration * 0.55 },
    ].forEach((p) => {
      if (!this.ctx || !this.dryBus || !this.reverbBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * p.mult, startTime);
      g.gain.setValueAtTime(0.0005, startTime);
      g.gain.linearRampToValueAtTime(p.vol, startTime + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, startTime + p.dur);
      osc.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbBus);
      osc.start(startTime);
      osc.stop(startTime + p.dur + 0.02);
    });
  }

  /** Barrido aerodinámico natural (sube y baja la frecuencia del filtro como aire cortado) */
  private swoosh(
    startTime: number,
    duration: number,
    startFreq: number,
    peakFreq: number,
    endFreq: number,
    volume: number
  ): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, peakFreq), startTime + duration * 0.35);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + duration * 0.32);
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.dryBus);
    g.connect(this.reverbBus);

    src.start(startTime, Math.random() * 0.8, duration + 0.03);
  }

  /** Transición Portada -> Mesa 3D: mapa de pergamino grueso foldeándose / desplegándose sobre madera */
  public playGateOpen(): void {
    if (this.muted || !this.ctx || !this.dryBus || !this.reverbBus || this.ctx.state !== 'running') return;
    if (!this.canPlay('gate_open', 260)) return;
    const t = this.ctx.currentTime;

    // 1. Levantamiento inicial y primer pliegue del mapa de pergamino
    this.noiseBurst(t, 0.115, 'bandpass', 1150, 3250, 1.4, 0.36, false);
    // Crujidos secos de los dobleces del papel al abrirse
    this.noiseBurst(t + 0.038, 0.022, 'highpass', 3600, 1900, 1.8, 0.26, false);
    this.noiseBurst(t + 0.078, 0.026, 'bandpass', 4100, 2100, 2.2, 0.22, false);

    // 2. Despliegue principal de la hoja ancha del mapa
    this.noiseBurst(t + 0.11, 0.185, 'bandpass', 2850, 880, 1.25, 0.4, true);
    this.noiseBurst(t + 0.165, 0.03, 'highpass', 3200, 1750, 1.9, 0.22, false);

    // 3. Segundo doblez extendiéndose y alisado sobre la mesa de roble
    this.noiseBurst(t + 0.27, 0.165, 'bandpass', 2150, 740, 1.5, 0.32, true);
    this.noiseBurst(t + 0.365, 0.095, 'bandpass', 1500, 620, 1.8, 0.19, false);

    // Asentamiento orgánico y breve del pergamino sobre la madera
    const thump = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(142, t + 0.33);
    thump.frequency.exponentialRampToValueAtTime(64, t + 0.405);
    g.gain.setValueAtTime(0.0005, t + 0.33);
    g.gain.linearRampToValueAtTime(0.095, t + 0.342);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.415);
    thump.connect(g);
    g.connect(this.dryBus);
    thump.start(t + 0.33);
    thump.stop(t + 0.425);
  }

  /** Foldeo / paso de hoja de pergamino al cambiar de sección en el Hub */
  public playPageTurn(): void {
    if (this.muted || !this.ctx || !this.dryBus || !this.reverbBus || this.ctx.state !== 'running') return;
    if (!this.canPlay('page_turn', 70)) return;
    const t = this.ctx.currentTime;

    // Arrastre inicial del pergamino al levantarse
    this.noiseBurst(t, 0.075, 'bandpass', 900, 2350, 1.6, 0.14, false);
    // Asentamiento / foldeo suave de la hoja sobre la mesa
    this.noiseBurst(t + 0.06, 0.095, 'bandpass', 2100, 920, 1.9, 0.11, true);

    // Golpe sutil de papel asentándose en madera
    const thump = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(160, t + 0.11);
    thump.frequency.exponentialRampToValueAtTime(86, t + 0.165);
    g.gain.setValueAtTime(0.0005, t + 0.11);
    g.gain.linearRampToValueAtTime(0.045, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.17);
    thump.connect(g);
    g.connect(this.dryBus);
    thump.start(t + 0.11);
    thump.stop(t + 0.18);
  }

  /** Sonido progresivo/regresivo nítido tipo "tic" mecánico al deslizar las barras de volumen */
  public playSliderTick(normValue: number, direction: 1 | -1): void {
    if (this.muted || !this.ctx || !this.dryBus || this.ctx.state !== 'running') return;
    if (!this.canPlay('slider_tick', 32)) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, normValue));
    const baseFreq = 380 * Math.pow(2.55, clamped); // ~380 Hz -> ~969 Hz progresivo/regresivo
    const clickFreq = 2400 + clamped * 3000; // 2.4 kHz -> 5.4 kHz

    // 1. Transiente percusivo seco ("tic")
    this.noiseBurst(
      t,
      0.013,
      'bandpass',
      clickFreq,
      direction > 0 ? clickFreq * 1.15 : clickFreq * 0.78,
      2.6,
      direction > 0 ? 0.4 : 0.32,
      false
    );

    // 2. Cuerpo tonal corto y marcado que sube o baja según la dirección
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const startF = direction > 0 ? baseFreq * 0.92 : baseFreq * 1.08;
    const endF = direction > 0 ? baseFreq * 1.18 : Math.max(180, baseFreq * 0.78);
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(endF, t + 0.026);
    const peak = direction > 0 ? 0.34 : 0.27;
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.032);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(t);
    osc.stop(t + 0.038);

    // 3. Armónico agudo breve para que el "tic" corte bien sobre la música
    const ping = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(baseFreq * 2.15, t);
    ping.frequency.exponentialRampToValueAtTime(baseFreq * (direction > 0 ? 2.35 : 1.85), t + 0.018);
    pg.gain.setValueAtTime(0.0005, t);
    pg.gain.linearRampToValueAtTime(direction > 0 ? 0.16 : 0.12, t + 0.0018);
    pg.gain.exponentialRampToValueAtTime(0.0005, t + 0.02);
    ping.connect(pg);
    pg.connect(this.dryBus);
    ping.start(t);
    ping.stop(t + 0.024);
  }

  /** Interruptor progresivo/regresivo sutil para las 6 preferencias visuales */
  public playSwitchToggle(enabled: boolean): void {
    if (this.muted || !this.ctx || !this.dryBus || !this.reverbBus || this.ctx.state !== 'running') return;
    if (!this.canPlay('switch_toggle', 50)) return;
    const t = this.ctx.currentTime;

    // Clic táctil metálico breve
    this.noiseBurst(
      t,
      0.022,
      enabled ? 'highpass' : 'bandpass',
      enabled ? 2600 : 1350,
      enabled ? 1600 : 680,
      1.6,
      enabled ? 0.055 : 0.045,
      false
    );

    // Tono ascendente cálido al activar, descendente sobrio al desactivar
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = enabled ? 'triangle' : 'sine';
    const f1 = enabled ? 392.0 : 440.0;
    const f2 = enabled ? 587.33 : 293.66;
    osc.frequency.setValueAtTime(f1, t);
    osc.frequency.exponentialRampToValueAtTime(f2, t + 0.085);
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(enabled ? 0.078 : 0.06, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.115);
    osc.connect(g);
    g.connect(this.dryBus);
    if (enabled) g.connect(this.reverbBus);
    osc.start(t);
    osc.stop(t + 0.125);
  }

  private noiseBurst(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    q: number,
    volume: number,
    withReverb: boolean
  ): void {
    if (!this.ctx || !this.dryBus || !this.reverbBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, startTime);
    g.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.015, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.dryBus);
    if (withReverb) g.connect(this.reverbBus);

    src.start(startTime, Math.random() * 0.8, duration + 0.02);
  }

  public dispose(): void {
    this.stopMusic();
    this.cancelMenuFade();
    this.cancelBossFade();
    if (this.menuAudio) {
      this.menuAudio.pause();
      this.menuAudio.src = '';
      this.menuAudio = null;
    }
    if (this.bossAudio) {
      this.bossAudio.pause();
      this.bossAudio.src = '';
      this.bossAudio = null;
    }
    if (this.bossVoiceAudio) {
      this.bossVoiceAudio.pause();
      this.bossVoiceAudio.src = '';
      this.bossVoiceAudio = null;
    }
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // ignore
      }
      this.activeVoiceSource = null;
    }
    this.ultVoiceBuffers.clear();
    if (this.musicHowl) {
      this.musicHowl.unload();
      this.musicHowl = null;
    }
    if (this.bossMusicHowl) {
      this.bossMusicHowl.unload();
      this.bossMusicHowl = null;
    }
    this.sfxHowls.forEach((h) => h.unload());
    this.sfxHowls.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.dryBus = null;
      this.reverbBus = null;
      this.noiseBuffer = null;
    }
  }
}
