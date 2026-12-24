import { Howl, Howler } from 'howler';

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
  private lastPlayed = new Map<string, number>();
  private gemStep = 0;

  // Howler.js: soundtrack externo (exploración + jefe con crossfade) y banco de SFX reales
  private musicHowl: Howl | null = null;
  private bossMusicHowl: Howl | null = null;
  private musicProbeDone = false;
  private bossProbeDone = false;
  private customMusicUrl: string | null = null;
  private customBossUrl: string | null = null;
  private bossMusicActive = false;
  private sfxHowls = new Map<string, Howl>();
  private sfxPreloaded = false;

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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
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
      this.masterGain.gain.value = this.muted ? 0 : 0.42;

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
    if (!this.sfxPreloaded) {
      this.sfxPreloaded = true;
      void this.preloadCustomSfx();
    }
  }

  private async preloadCustomSfx(): Promise<void> {
    const keys = ['slash', 'needle', 'energy', 'lightning', 'flask', 'nova', 'hit', 'crit', 'levelup', 'boss_horn'];
    const exts = ['mp3', 'ogg', 'wav'];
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
  }

  private playCustomSfx(key: string, volume = 0.55, pitchJitter = 0.08, _withReverb = true): boolean {
    const howl = this.sfxHowls.get(key);
    if (!howl || howl.state() !== 'loaded') return false;
    const id = howl.play();
    howl.volume(volume, id);
    howl.rate(this.jitter(1.0, pitchJitter), id);
    return true;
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

  private async probeBossMusic(): Promise<string | null> {
    if (this.bossProbeDone) return this.customBossUrl;
    this.bossProbeDone = true;
    for (const ext of ['mp3', 'ogg', 'wav']) {
      const url = `/audio/music/boss.${ext}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const ct = res.headers.get('content-type') ?? '';
        if (res.ok && !ct.includes('text/html')) {
          this.customBossUrl = url;
          return url;
        }
      } catch {
        // ignore
      }
    }
    return null;
  }

  /** Crossfade suave entre música de exploración y pista de Jefe (/audio/music/boss.*) */
  public setBossMusic(active: boolean): void {
    if (this.bossMusicActive === active) return;
    this.bossMusicActive = active;
    if (active) {
      void this.probeBossMusic().then((url) => {
        if (!url || !this.bossMusicActive) return;
        if (this.musicHowl && this.musicHowl.playing()) {
          this.musicHowl.fade(this.musicHowl.volume(), 0, 900);
        }
        if (!this.bossMusicHowl) {
          this.bossMusicHowl = new Howl({
            src: [url],
            loop: true,
            html5: true,
            volume: 0,
          });
        }
        if (!this.bossMusicHowl.playing()) {
          const id = this.bossMusicHowl.play();
          this.bossMusicHowl.fade(0, 0.5, 1100, id);
        }
      });
    } else {
      if (this.bossMusicHowl && this.bossMusicHowl.playing()) {
        this.bossMusicHowl.fade(this.bossMusicHowl.volume(), 0, 900);
        window.setTimeout(() => {
          if (!this.bossMusicActive && this.bossMusicHowl) this.bossMusicHowl.stop();
        }, 950);
      }
      if (this.musicHowl) {
        if (!this.musicHowl.playing()) {
          const id = this.musicHowl.play();
          this.musicHowl.fade(0, 0.45, 1000, id);
        } else {
          this.musicHowl.fade(this.musicHowl.volume(), 0.45, 1000);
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
    if (this.musicHowl) {
      if (!this.musicHowl.playing()) {
        const id = this.musicHowl.play();
        this.musicHowl.fade(0, 0.45, 1200, id);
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
        howl.fade(0, 0.45, 1400, id);
      }
    });

    // Drone grave cálido (Re1 + La1 filtrados) mientras no haya soundtrack externo
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.0001, now);
    this.droneGain.gain.linearRampToValueAtTime(0.075, now + 1.8);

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
    if (this.musicHowl) {
      this.musicHowl.stop();
    }
    if (this.bossMusicHowl) {
      this.bossMusicHowl.stop();
    }
  }

  // =========================================================================
  // SFX DE ARMAS Y COMBATE (Multicapa)
  // =========================================================================

  /** Espadazo / Corte de guadaña (acero pesado + aire denso + subgrave) */
  public playSlash(evolved = false): void {
    if (!this.canPlay('slash', 110) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    if (this.playCustomSfx('slash', evolved ? 0.65 : 0.5, 0.08, true)) return;
    const t = this.ctx.currentTime;

    // 1. Barrido de aire denso con peso
    this.swoosh(t, evolved ? 0.3 : 0.19, this.jitter(290), this.jitter(1950), 210, evolved ? 0.48 : 0.38);
    // 2. Filo metálico cortante (resonancia breve de acero)
    this.noiseBurst(t + 0.015, 0.085, 'bandpass', this.jitter(3400), 1400, 3.2, evolved ? 0.24 : 0.17, true);
    // 3. Golpe de peso subgrave
    this.synthTone(t, evolved ? 120 : 105, 38, evolved ? 0.24 : 0.14, 'sine', evolved ? 0.28 : 0.18, true);
    if (evolved) {
      this.swoosh(t + 0.09, 0.24, 380, 2100, 220, 0.34);
    }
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

  /** Relámpago de Runa (chasquido de alto voltaje + trueno retumbante en catedral) */
  public playLightning(): void {
    if (!this.canPlay('lightning', 140) || !this.ctx) return;
    if (this.playCustomSfx('lightning', 0.68, 0.07, true)) return;
    const t = this.ctx.currentTime;
    // 1. Chasquido eléctrico inicial (doble impacto agudo)
    this.noiseBurst(t, 0.038, 'highpass', 3800, 1600, 0.8, 0.42, false);
    this.noiseBurst(t + 0.045, 0.055, 'bandpass', 2600, 900, 1.4, 0.34, true);
    // 2. Golpe de presión subgrave
    this.synthTone(t, 135, 34, 0.42, 'sine', 0.36, true);
    // 3. Trueno retumbante prolongado con eco de catedral
    this.noiseBurst(t + 0.03, 0.78, 'lowpass', 380, 48, 0.9, 0.46, true);
    this.noiseBurst(t + 0.18, 0.65, 'lowpass', 240, 42, 0.7, 0.28, true);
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

  /** Impacto físico en enemigo (golpe visceral en carne/armadura + acero en crítico) */
  public playHit(isCrit = false): void {
    if (!this.canPlay(isCrit ? 'crit' : 'hit', isCrit ? 65 : 55) || !this.ctx) return;
    if (this.playCustomSfx(isCrit ? 'crit' : 'hit', isCrit ? 0.52 : 0.38, 0.12, false)) return;
    const t = this.ctx.currentTime;

    this.synthTone(t, this.jitter(isCrit ? 210 : 155), 42, 0.085, 'sine', isCrit ? 0.26 : 0.18, false);
    this.noiseBurst(t, 0.06, 'bandpass', isCrit ? 1750 : 960, 300, 1.6, isCrit ? 0.2 : 0.14, false);

    if (isCrit) {
      this.synthTone(t, this.jitter(2250), 1780, 0.12, 'triangle', 0.1, true);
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

  /** Daño recibido por el jugador (golpe pesado + disonancia tensa) */
  public playPlayerHurt(): void {
    if (!this.canPlay('hurt', 200) || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.synthTone(t, 130, 38, 0.24, 'sawtooth', 0.24, false);
    this.noiseBurst(t, 0.16, 'lowpass', 950, 180, 1.2, 0.25, true);
    this.synthTone(t, 233.08, 220.0, 0.18, 'triangle', 0.1, true);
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
