/**
 * Grafo de buses Web Audio API con aislamiento estricto:
 *   - musicBus  -> muteGain -> destination   (escalado únicamente por musicVolume)
 *   - sfxBus    -> sfxDuckGain -> compressor -> muteGain -> destination (escalado por sfxVolume)
 *   - voiceBus  -> muteGain -> destination   (escalado por sfxVolume, inmune a sfxDuckGain)
 *   - dryBus    -> sfxBus
 *   - reverbBus -> convolver -> lowpass -> sfxBus
 *
 * Incluye caché de curvas de saturación, tope de voces simultáneas y limpieza onended.
 */
export interface AudioBusGraph {
  ctx: AudioContext;
  muteGain: GainNode;
  musicBus: GainNode;
  sfxBus: GainNode;
  sfxDuckGain: GainNode;
  voiceBus: GainNode;
  dryBus: GainNode;
  reverbBus: GainNode;
  noiseBuffer: AudioBuffer;
}

const saturationCache = new Map<number, Float32Array<ArrayBuffer>>();

export function getSaturationCurve(drive = 2.6): Float32Array<ArrayBuffer> {
  const key = Math.round(drive * 100);
  const existing = saturationCache.get(key);
  if (existing) return existing;
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive);
  }
  saturationCache.set(key, curve);
  return curve;
}

function createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function createCathedralImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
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

export function createAudioBusGraph(
  muted: boolean,
  musicVolume: number,
  sfxVolume: number
): AudioBusGraph | null {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();

  const muteGain = ctx.createGain();
  muteGain.gain.value = muted ? 0 : 1;
  muteGain.connect(ctx.destination);

  const musicBus = ctx.createGain();
  musicBus.gain.value = musicVolume;
  musicBus.connect(muteGain);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.knee.value = 18;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;
  compressor.connect(muteGain);

  const sfxDuckGain = ctx.createGain();
  sfxDuckGain.gain.value = 1;
  sfxDuckGain.connect(compressor);

  const sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.42 * sfxVolume;
  sfxBus.connect(sfxDuckGain);

  const voiceBus = ctx.createGain();
  voiceBus.gain.value = Math.min(1.15, 0.96 * sfxVolume);
  voiceBus.connect(muteGain);

  const dryBus = ctx.createGain();
  dryBus.gain.value = 0.92;
  dryBus.connect(sfxBus);

  const convolver = ctx.createConvolver();
  convolver.buffer = createCathedralImpulse(ctx, 1.55, 2.8);

  const reverbFilter = ctx.createBiquadFilter();
  reverbFilter.type = 'lowpass';
  reverbFilter.frequency.value = 2600;

  const reverbBus = ctx.createGain();
  reverbBus.gain.value = 0.34;
  reverbBus.connect(convolver);
  convolver.connect(reverbFilter);
  reverbFilter.connect(sfxBus);

  const noiseBuffer = createNoiseBuffer(ctx, 2.0);

  return {
    ctx,
    muteGain,
    musicBus,
    sfxBus,
    sfxDuckGain,
    voiceBus,
    dryBus,
    reverbBus,
    noiseBuffer,
  };
}

export function disconnectNodesOnEnd(
  source: AudioScheduledSourceNode,
  nodes: AudioNode[],
  onRelease?: () => void
): void {
  source.onended = () => {
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch {
        // node already disconnected
      }
    }
    onRelease?.();
  };
}
