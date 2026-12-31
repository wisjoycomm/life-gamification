import { renderSound, SOUND_RATE, type LoopId, type SoundJob, type Stereo } from "./sound-render";
import type { SoundId, SoundLevels } from "./weather";

export type GardenAudio = {
  /** What is to be heard, from now on. `flashes`: the garden shows the lightning and calls `thunder` itself. */
  set: (on: boolean, levels: SoundLevels, flashes: boolean) => void;
  /** Browsers allow sound only from a tap or a key. Call it in one. */
  wake: () => void;
  /** `far` from 0, right here, to 1, behind the hills. */
  thunder: (far: number) => void;
  destroy: () => void;
};

type Channel = { gain: GainNode; source?: AudioBufferSourceNode; stopping?: ReturnType<typeof setTimeout> };

const FADE = 1.6;
/** Thunder is made before it is needed: from close by to behind the hills. */
const ROLLS = [0.05, 0.35, 0.65, 0.95] as const;
/** The speed of sound, made ten times faster than it is: nobody waits half a minute for the thunder. */
const thunderDelay = (far: number) => 0.15 + far * 3.2;

export function createGardenAudio(): GardenAudio {
  let ctx: AudioContext | null = null, master: GainNode | null = null, worker: Worker | null = null;
  let on = false, levels: SoundLevels = {}, flashes = false, destroyed = false;
  let nextRoll: ReturnType<typeof setTimeout> | undefined;
  const channels = new Map<LoopId, Channel>(), made = new Map<SoundJob, AudioBuffer | "making">();

  function buffer(sound: Stereo) {
    const filled = ctx!.createBuffer(2, sound[0].length, SOUND_RATE);
    sound.forEach((side, i) => filled.copyToChannel(side as Float32Array<ArrayBuffer>, i));
    return filled;
  }

  function ready(job: SoundJob, sound: Stereo) {
    if (destroyed || !ctx) return;
    made.set(job, buffer(sound));
    apply();
  }

  function make(job: SoundJob) {
    made.set(job, "making");
    const here = () => { if (!destroyed && made.get(job) === "making") ready(job, renderSound(job)); };
    try {
      if (!worker) {
        worker = new Worker(new URL("./sound-worker.ts", import.meta.url));
        worker.onmessage = ({ data }: MessageEvent<{ job: SoundJob; sound: Stereo }>) => ready(data.job, data.sound);
      }
      worker.addEventListener("error", here, { once: true });
      worker.postMessage(job);
    } catch {
      here();
    }
  }

  function apply() {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(on ? 1 : 0, now, on ? 0.5 : 0.15);
    for (const id of ["rain", "stream", "falls", "waves", "wind"] as const) {
      const wanted = on ? levels[id] ?? 0 : 0, loop = made.get(id);
      let channel = channels.get(id);
      if (wanted > 0 && !loop) { make(id); continue; }
      if (wanted > 0 && loop !== "making" && loop) {
        if (!channel) {
          channel = { gain: ctx.createGain() };
          channel.gain.gain.value = 0;
          channel.gain.connect(master);
          channels.set(id, channel);
        }
        clearTimeout(channel.stopping);
        channel.stopping = undefined;
        if (!channel.source) {
          channel.source = ctx.createBufferSource();
          channel.source.buffer = loop;
          channel.source.loop = true;
          channel.source.connect(channel.gain);
          channel.source.start(0, Math.random() * loop.duration);
        }
      }
      if (!channel) continue;
      channel.gain.gain.setTargetAtTime(wanted, now, FADE / 3);
      if (wanted === 0 && channel.source && !channel.stopping) {
        const quiet = channel;
        quiet.stopping = setTimeout(() => { quiet.source?.stop(); quiet.source?.disconnect(); quiet.source = undefined; quiet.stopping = undefined; }, FADE * 2000);
      }
    }
    if (on && levels.thunder) for (const roll of ROLLS) if (!made.has(roll)) make(roll);
    if (on && levels.thunder && !flashes) { if (nextRoll === undefined) plan(4 + Math.random() * 6); }
    else { clearTimeout(nextRoll); nextRoll = undefined; }
  }

  /** Thunder without a storm in the picture: it comes by itself, mostly from far away. */
  function plan(seconds: number) {
    nextRoll = setTimeout(() => {
      thunder(0.3 + Math.random() * 0.7);
      plan(14 + Math.random() * 26);
    }, seconds * 1000);
  }

  function thunder(far: number) {
    const loud = levels.thunder ?? 0, roll = made.get(ROLLS.reduce((best, next) => (Math.abs(next - far) < Math.abs(best - far) ? next : best)));
    if (!ctx || !master || !on || !loud || !roll || roll === "making" || ctx.state !== "running") return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = roll;
    source.playbackRate.value = 0.86 + Math.random() * 0.26;
    gain.gain.value = loud * (1 - far * 0.35);
    source.connect(gain).connect(master);
    source.onended = () => gain.disconnect();
    source.start(ctx.currentTime + thunderDelay(far));
  }

  function wake() {
    if (destroyed) return;
    try {
      if (!ctx) {
        const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Context) return;
        ctx = new Context();
        // Several sounds together must not crackle.
        const limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -12;
        limit.ratio.value = 8;
        limit.attack.value = 0.004;
        limit.release.value = 0.3;
        master = ctx.createGain();
        master.gain.value = 0;
        master.connect(limit).connect(ctx.destination);
        apply();
      }
      if (ctx.state !== "running") void ctx.resume().catch(() => {});
    } catch { /* No sound on this device. */ }
  }

  return {
    set(nextOn, nextLevels, nextFlashes) {
      on = nextOn; levels = nextLevels; flashes = nextFlashes;
      apply();
    },
    wake,
    thunder,
    destroy() {
      destroyed = true;
      clearTimeout(nextRoll);
      for (const { stopping } of channels.values()) clearTimeout(stopping);
      worker?.terminate();
      void ctx?.close().catch(() => {});
      ctx = null;
    },
  };
}
