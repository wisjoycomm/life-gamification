/**
 * The sounds of the garden, made from numbers: no files to load, nothing that needs a licence. Each function gives a
 * left and a right channel. Rain, water and wind are loops without a seam; thunder plays once. Pure.
 */
import { mulberry32 } from "./garden-pcg";
import type { SoundId } from "./weather";

export const SOUND_RATE = 32_000;
export type Stereo = [Float32Array, Float32Array];
type Rng = () => number;

const TAU = Math.PI * 2;
/** Noise is made this much longer than the loop. The end fades into the start, so no seam is heard. */
const OVERLAP = SOUND_RATE;

function white(length: number, rng: Rng) {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = rng() * 2 - 1;
  return out;
}

/** A filter of the second order. `at` gives the corner in Hz, and may change over time. It works in place. */
function filter(x: Float32Array, kind: "low" | "high" | "band", at: number | ((i: number) => number), q = 0.707) {
  let low = 0, band = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
  const k = 1 / q, corner = (hz: number) => {
    g = Math.tan(Math.PI * Math.min(0.48, hz / SOUND_RATE));
    a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
  };
  if (typeof at === "number") corner(at);
  for (let i = 0; i < x.length; i++) {
    if (typeof at === "function" && i % 32 === 0) corner(at(i));
    const v3 = x[i] - low, v1 = a1 * band + a2 * v3, v2 = low + a2 * band + a3 * v3;
    band = 2 * v1 - band;
    low = 2 * v2 - low;
    x[i] = kind === "low" ? v2 : kind === "band" ? v1 * k : x[i] - k * v1 - v2;
  }
  return x;
}

/** Fades the part after `length` into the start. */
function loop(x: Float32Array, length: number) {
  const out = x.slice(0, length);
  for (let i = 0; i < x.length - length; i++) {
    const t = (i / (x.length - length)) * Math.PI / 2;
    out[i] = x[i] * Math.sin(t) + x[length + i] * Math.cos(t);
  }
  return out;
}

function add(to: Float32Array, from: Float32Array, gain: number | ((i: number) => number)) {
  if (typeof gain === "number") for (let i = 0; i < to.length; i++) to[i] += from[i] * gain;
  else for (let i = 0; i < to.length; i++) to[i] += from[i] * gain(i);
}

/** A slow, uneven line from 0 to 1 that ends where it starts: `turns` are how often its waves go round in the loop. */
function wander(length: number, turns: readonly number[], rng: Rng) {
  const parts = turns.map((turn) => [turn * TAU / length, rng() * TAU] as const);
  const line = new Float32Array(Math.ceil(length / 64) + 1);
  for (let k = 0; k < line.length; k++) line[k] = 0.5 + parts.reduce((sum, [speed, phase]) => sum + Math.sin(k * 64 * speed + phase), 0) / parts.length / 1.6;
  return (i: number) => { const at = (i % length) / 64, k = Math.floor(at); return Math.max(0, Math.min(1, line[k] + ((line[k + 1] ?? line[0]) - line[k]) * (at - k))); };
}

/** A tone that dies away, such as a drop or a bubble. `rise` is how much its pitch goes up in a second. It wraps around the end. */
function ping([left, right]: Stereo, start: number, hz: number, fall: number, gain: number, pan: number, rise = 0, attack = 0.0008) {
  const length = Math.min(left.length, Math.ceil((attack + fall * 6) * SOUND_RATE)), fade = Math.exp(-1 / (fall * SOUND_RATE)), up = attack * SOUND_RATE;
  const gl = gain * Math.cos(pan * Math.PI / 2), gr = gain * Math.sin(pan * Math.PI / 2);
  let phase = 0, level = 1, step = TAU * hz / SOUND_RATE;
  const bend = step * rise / SOUND_RATE;
  for (let i = 0; i < length; i++) {
    const v = Math.sin(phase) * level * (i < up ? i / up : 1), at = (start + i) % left.length;
    left[at] += v * gl;
    right[at] += v * gr;
    phase += step;
    step += bend;
    if (i > up) level *= fade;
  }
}

const between = (rng: Rng, from: number, to: number) => from + rng() * (to - from);
/** Evenly spread for the ear, which hears pitch in steps that multiply. */
const pitch = (rng: Rng, from: number, to: number) => from * (to / from) ** rng();

/** Brings a sound to the same loudness as the others and rounds off its peaks. */
function level(sound: Stereo, loud: number): Stereo {
  let sum = 0;
  for (const x of sound) for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  const gain = loud / Math.sqrt(sum / (sound[0].length * 2) || 1);
  for (const x of sound) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * gain * 1.1) / 1.1;
  return sound;
}

const both = (make: (side: number) => Float32Array): Stereo => [make(0), make(1)];

function rain(rng: Rng): Stereo {
  const length = 13 * SOUND_RATE;
  // The many drops too far away to tell apart.
  const sound = both(() => {
    const far = filter(filter(white(length + OVERLAP, rng), "high", 650), "low", 5200, 0.6), out = loop(far, length), swell = wander(length, [2, 5, 11], rng);
    for (let i = 0; i < length; i++) out[i] *= 0.36 + 0.12 * swell(i);
    add(out, loop(filter(filter(white(length + OVERLAP, rng), "low", 420), "high", 90), length), 0.5);
    return out;
  });
  // Near ones tick on leaves, and now and then a heavy one falls from a twig.
  for (let n = 0; n < 13 * 260; n++) ping(sound, Math.floor(rng() * length), pitch(rng, 1500, 6200), between(rng, 0.0008, 0.0032), Math.min(1.4, 0.1 / (rng() + 0.05) ** 0.75), rng(), 0, 0.0003);
  for (let n = 0; n < 13 * 16; n++) ping(sound, Math.floor(rng() * length), pitch(rng, 420, 1300), between(rng, 0.004, 0.011), between(rng, 0.15, 0.55), rng(), 4, 0.0008);
  return level(sound, 0.05);
}

/** Bubbles that close under water. A small one sounds high and short, a large one low and long. */
function bubbles(sound: Stereo, rng: Rng, count: number, low: number, high: number, gain: number, busy: (i: number) => number) {
  const length = sound[0].length;
  for (let n = 0; n < count; n++) {
    const start = Math.floor(rng() * length);
    if (rng() > 0.25 + busy(start)) continue;
    const hz = pitch(rng, low, high), r = 3 / hz, damping = 0.13 / r + 0.0072 * r ** -1.5;
    ping(sound, start, hz, 1 / damping, gain * (low / hz) ** 0.45 * between(rng, 0.15, 1) ** 2, 0.5 + (rng() - 0.5) * 0.85, rng() < 0.6 ? between(rng, 0.5, 9) : 0, 0.0025);
  }
}

function stream(rng: Rng): Stereo {
  const length = 15 * SOUND_RATE;
  const sound = both(() => {
    const out = loop(filter(filter(white(length + OVERLAP, rng), "band", 900, 0.5), "low", 2600), length), swell = wander(length, [3, 7, 16, 31], rng);
    for (let i = 0; i < length; i++) out[i] *= 0.12 + 0.12 * swell(i);
    return out;
  });
  bubbles(sound, rng, 15 * 210, 420, 2600, 0.5, wander(length, [4, 9, 23, 41], rng));
  // Deeper gurgles where it runs under a stone.
  bubbles(sound, rng, 15 * 26, 190, 480, 0.55, wander(length, [5, 13, 29], rng));
  return level(sound, 0.065);
}

function falls(rng: Rng): Stereo {
  const length = 12 * SOUND_RATE;
  const sound = both(() => {
    const body = loop(filter(filter(white(length + OVERLAP, rng), "low", 620, 0.6), "high", 70), length), out = new Float32Array(length);
    const spray = loop(filter(filter(white(length + OVERLAP, rng), "high", 1100, 0.6), "low", 4200, 0.6), length);
    const slow = wander(length, [2, 5, 9], rng), quick = wander(length, [37, 61, 103], rng);
    add(out, body, (i) => 1.1 + 0.4 * slow(i) + 0.25 * quick(i));
    add(out, spray, (i) => 0.2 + 0.1 * slow(i) + 0.08 * quick(i));
    return out;
  });
  bubbles(sound, rng, 12 * 240, 160, 900, 0.5, () => 0.6);
  return level(sound, 0.068);
}

function waves(rng: Rng): Stereo {
  const length = 40 * SOUND_RATE, count = 5;
  // When each wave breaks, how high it is and where along the beach.
  const breaks = Array.from({ length: count }, (_, i) => ({ at: ((i + 0.5 + (rng() - 0.5) * 0.36) / count) * 40, high: between(rng, 0.6, 1), roll: between(rng, 2.4, 3.4), pan: between(rng, -0.35, 0.35) }));
  /** The sum over all waves of a line in the seconds before and after each one breaks. */
  const line = (of: (t: number, wave: (typeof breaks)[number]) => number) => {
    const points = new Float32Array(40 * 100 + 1);
    for (let k = 0; k < points.length; k++) for (const wave of breaks) points[k] += of(((k / 100 - wave.at + 60) % 40) - 20, wave) * wave.high;
    return (i: number) => { const at = ((i % length) / SOUND_RATE) * 100, k = Math.floor(at); return points[k] + (points[k + 1] - points[k]) * (at - k); };
  };
  const swell = line((t, { roll }) => (t < 0 ? Math.exp(-((t / roll) ** 2) * 1.6) : Math.exp(-t / 1.9)));
  const crash = line((t) => (t < -0.5 ? 0 : t < 0.25 ? ((t + 0.5) / 0.75) ** 2 : Math.exp(-(t - 0.25) / 1.15)));
  return level(both((side) => {
    const out = new Float32Array(length), noise = () => white(length + OVERLAP, rng);
    // Foam that runs up the sand and drains away, a little higher each second.
    const foam = line((t, { pan }) => (t < 0 ? 0 : (1 - Math.exp(-t / 0.5)) * Math.exp(-t / 2.3)) * (1 + (side ? pan : -pan)));
    const deep = loop(filter(filter(noise(), "low", (i) => 170 + 380 * swell(i)), "high", 45), length);
    const surf = loop(filter(filter(noise(), "low", (i) => 380 + 2500 * Math.min(1, crash(i))), "high", 160), length);
    const fizz = loop(filter(filter(noise(), "high", 1900), "low", 6400), length), sparkle = wander(length, [211, 347, 503], rng);
    add(out, deep, (i) => 0.5 + 2.3 * swell(i));
    add(out, surf, (i) => 0.08 + 1.25 * crash(i));
    add(out, fizz, (i) => 0.015 + 0.55 * foam(i) * (0.65 + 0.5 * sparkle(i)));
    return out;
  }), 0.082);
}

function wind(rng: Rng): Stereo {
  const length = 29 * SOUND_RATE;
  const gust = wander(length, [2, 3, 5, 8], rng), flutter = wander(length, [17, 29, 43], rng), leaves = wander(length, [131, 227, 311], rng);
  return level(both((side) => {
    const later = side * Math.floor(SOUND_RATE * 0.35), force = (i: number) => gust(i + later), out = new Float32Array(length), noise = () => white(length + OVERLAP, rng);
    const low = loop(filter(noise(), "band", (i) => 190 + 330 * force(i) + 60 * flutter(i), 0.9), length);
    const air = loop(filter(noise(), "band", (i) => 520 + 760 * force(i) + 150 * flutter(i), 1.3), length);
    const rustle = loop(filter(filter(noise(), "high", 2300), "low", 5200), length);
    add(out, low, (i) => 0.45 + 1.5 * force(i));
    add(out, air, (i) => 0.05 + 0.75 * force(i) ** 2 * (0.7 + 0.5 * flutter(i)));
    add(out, rustle, (i) => 0.012 + 0.2 * force(i) ** 3 * (0.35 + leaves(i)));
    return out;
  }), 0.06);
}

/** One roll of thunder. `far` goes from 0, right here, to 1, behind the hills. */
function renderThunder(far: number, seed: number): Stereo {
  const rng = mulberry32(seed), seconds = 7 + far * 2.5, length = Math.floor(seconds * SOUND_RATE);
  // The sound of a long bolt does not come all at once: it rolls.
  const rolls = Array.from({ length: 9 }, (_, i) => ({ at: i ? between(rng, 0.15, seconds * 0.62) : 0.02, wide: between(rng, 0.12, 0.5), high: i ? between(rng, 0.35, 1) : 1 }));
  const env = new Float32Array(Math.ceil(seconds * 200) + 2);
  for (let k = 0; k < env.length; k++) {
    const t = k / 200;
    for (const { at, wide, high } of rolls) if (t > at) env[k] += high * Math.exp(-at / 2.6) * (1 - Math.exp(-(t - at) / (0.02 + far * 0.22))) * Math.exp(-(t - at) / (wide * 2.4));
    env[k] *= Math.max(0, Math.min(1, (seconds - 0.1 - t) / 1.5));
  }
  const shape = (i: number) => { const at = (i / SOUND_RATE) * 200, k = Math.floor(at); return env[k] + (env[k + 1] - env[k]) * (at - k); };
  const claps = far < 0.5 ? Array.from({ length: 7 }, (_, i) => ({ at: Math.floor(i * between(rng, 0.02, 0.07) * SOUND_RATE), fall: between(rng, 0.012, 0.06), high: between(rng, 0.4, 1) })) : [];
  return level(both(() => {
    const out = new Float32Array(length);
    const rumble = filter(filter(white(length, rng), "low", (i) => (520 - far * 330) * (0.35 + 0.65 * Math.exp(-i / SOUND_RATE / 1.6)), 0.8), "high", 38);
    const growl = filter(white(length, rng), "band", 330 - far * 130, 0.8);
    add(out, rumble, (i) => 3.4 * shape(i));
    add(out, growl, (i) => 0.55 * shape(i));
    const crack = filter(filter(white(SOUND_RATE, rng), "high", 500), "low", 4600);
    for (const { at, fall, high } of claps) for (let i = 0; i < fall * 7 * SOUND_RATE && at + i < length; i++) out[at + i] += crack[(at * 3 + i) % crack.length] * high * (1 - far * 2) * 1.5 * Math.min(1, i / 24) * Math.exp(-i / SOUND_RATE / fall);
    return out;
  }), 0.15 - far * 0.05);
}

const LOOPS = { rain, stream, falls, waves, wind } satisfies Record<Exclude<SoundId, "thunder">, (rng: Rng) => Stereo>;
export type LoopId = keyof typeof LOOPS;
/** A loop, or as a number a roll of thunder from so far away. */
export type SoundJob = LoopId | number;
export const renderSound = (job: SoundJob, seed = 7): Stereo => (typeof job === "number" ? renderThunder(job, seed + Math.round(job * 100)) : LOOPS[job](mulberry32(seed)));
