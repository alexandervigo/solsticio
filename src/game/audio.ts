/**
 * Motor de audio procedural gótico-alquímico (100% Web Audio API).
 * Incluye reverberación de catedral (ConvolverNode), compresor master,
 * síntesis multicapa (ruido filtrado + armónicos metálicos + subgraves)
 * y variación orgánica de tono para evitar sonidos robóticos.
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
  // MÚSICA AMBIENTAL GÓTICA (Drone oscuro + campanas litúrgicas espaciadas)
  // =========================================================================
  public startMusic(): void {
    if (this.musicTimer !== null || !this.ctx || !this.dryBus || !this.reverbBus) return;

    // Drone grave cálido (Re1 + La1 filtrados)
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

  public stopMusic(): void {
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

  // =========================================================================
  // SFX DE ARMAS Y COMBATE (Multicapa)
  // =========================================================================

  /** Espadazo / Corte de guadaña (puro barrido aerodinámico de aire + filo seco, CERO pitidos) */
  public playSlash(evolved = false): void {
    if (!this.canPlay('slash', 110) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    // 1. Barrido de aire denso (bandpass sweeping 380 -> 1700 -> 280 Hz)
    this.swoosh(t, evolved ? 0.28 : 0.17, this.jitter(360), this.jitter(1750), 260, evolved ? 0.42 : 0.34);
    // 2. Filo seco de acero cortando el viento (highpass corto y limpio)
    this.noiseBurst(t + 0.02, 0.065, 'highpass', 3600, 2200, 0.9, evolved ? 0.2 : 0.14, false);
    // 3. Peso grave del movimiento
    if (evolved) {
      this.swoosh(t + 0.09, 0.24, 420, 1900, 240, 0.32);
      this.synthTone(t, 95, 42, 0.22, 'sine', 0.22, true);
    }
  }

  /** Cuchillos / Agujas (silbido rápido de aire + chasquido metálico breve, cero bips) */
  public playNeedle(evolved = false): void {
    if (!this.canPlay('needle', 75) || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.swoosh(t, 0.08, 1200, 3200, 900, evolved ? 0.22 : 0.16);
    this.noiseBurst(t, 0.03, 'highpass', 4800, 3200, 1.2, 0.12, false);
  }

  /** Relámpago de Runa (estallido seco + trueno grave en catedral, sin sierra chillona) */
  public playLightning(): void {
    if (!this.canPlay('lightning', 140) || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.045, 'highpass', 3200, 1400, 0.7, 0.32, false);
    this.noiseBurst(t + 0.02, 0.48, 'lowpass', 420, 62, 1.0, 0.38, true);
    this.synthTone(t, 120, 38, 0.32, 'sine', 0.26, true);
  }

  /** Frasco Carmesí (cristal rompiéndose en micro-chasquidos + llamarada cálida) */
  public playFlask(): void {
    if (!this.canPlay('flask', 140) || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Vidrio rompiéndose (micro-ráfagas agudas de ruido filtrado, nunca tonos sinusoidales)
    for (let i = 0; i < 4; i++) {
      this.noiseBurst(t + i * 0.014, 0.022, 'bandpass', this.jitter(4200 + i * 600, 0.12), 2400, 4.0, 0.14, true);
    }
    // Llamarada alquímica cálida
    this.swoosh(t + 0.025, 0.36, 240, 980, 180, 0.34);
    this.synthTone(t + 0.02, 110, 44, 0.18, 'sine', 0.18, false);
  }

  /** Onda de Sello (subgrave expansivo + resonancia coral oscura) */
  public playNova(): void {
    if (!this.canPlay('nova', 220) || !this.ctx || !this.dryBus || !this.reverbBus) return;
    const t = this.ctx.currentTime;

    // Capa 1: Impacto subgrave expansivo
    this.synthTone(t, 145, 36, 0.38, 'sine', 0.32, true);
    // Capa 2: Presión de aire grave
    this.noiseBurst(t, 0.32, 'lowpass', 640, 110, 1.5, 0.2, true);
    // Capa 3: Acorde espectral breve (D3 + A3)
    this.synthTone(t, 146.83, 142, 0.42, 'triangle', 0.09, true);
    this.synthTone(t, 220.0, 214, 0.42, 'sine', 0.07, true);
  }

  /** Impacto físico en enemigo (golpe visceral en carne/armadura + acero en crítico) */
  public playHit(isCrit = false): void {
    if (!this.canPlay(isCrit ? 'crit' : 'hit', isCrit ? 65 : 55) || !this.ctx) return;
    const t = this.ctx.currentTime;

    // Golpe sordo visceral
    this.synthTone(t, this.jitter(isCrit ? 195 : 150), 46, 0.075, 'sine', isCrit ? 0.22 : 0.15, false);
    this.noiseBurst(t, 0.055, 'bandpass', isCrit ? 1600 : 920, 320, 1.5, isCrit ? 0.16 : 0.11, false);

    // Crítico: chispazo metálico agudo
    if (isCrit) {
      this.synthTone(t, this.jitter(2250), 1780, 0.12, 'triangle', 0.09, true);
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
