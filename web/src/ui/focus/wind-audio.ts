/** Procedural gentle pink-noise breeze synthesizer for Focus Garden. */
export type GentleWindAudio = {
  start: () => Promise<boolean>;
  stop: () => void;
  destroy: () => void;
};

export function createGentleWindAudio(): GentleWindAudio {
  let ctx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  let masterGain: GainNode | null = null;
  let lfo: OscillatorNode | null = null;
  let destroyed = false;

  function ensureNodes(): AudioContext | null {
    if (destroyed || typeof window === "undefined") return null;
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    const durationSec = 3;
    const sampleCount = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet's warm pink-noise filter so the wind sounds soft and airy, never harsh white hiss
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.28;
      b6 = white * 0.115926;
    }

    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 980;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 420;
    bandpass.Q.value = 0.65;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    // Slow ~8.5s breathing wave modulating the breeze filter center (240..600 Hz)
    lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(bandpass.frequency);

    source.connect(lowpass);
    lowpass.connect(bandpass);
    bandpass.connect(masterGain);
    masterGain.connect(ctx.destination);

    source.start();
    lfo.start();
    return ctx;
  }

  async function start(): Promise<boolean> {
    if (destroyed) return false;
    try {
      const audio = ensureNodes();
      if (!audio || !masterGain) return false;
      if (audio.state === "suspended") {
        await audio.resume();
      }
      if (destroyed || audio.state !== "running") return false;
      const now = audio.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(0.36, now + 1.0);
      return true;
    } catch {
      return false;
    }
  }

  function stop(): void {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    try {
      stop();
      source?.stop();
      lfo?.stop();
      void ctx?.close();
    } catch {}
    source = null;
    lfo = null;
    masterGain = null;
    ctx = null;
  }

  return { start, stop, destroy };
}
