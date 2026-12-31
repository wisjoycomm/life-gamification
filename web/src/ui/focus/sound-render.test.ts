import { expect, test } from "vitest";
import { renderSound, SOUND_RATE, type SoundJob } from "./sound-render";

const loops: SoundJob[] = ["rain", "stream", "falls", "waves", "wind"];
const rms = (x: Float32Array, from = 0, to = x.length) => { let sum = 0; for (let i = from; i < to; i++) sum += x[i] * x[i]; return Math.sqrt(sum / (to - from)); };

test.each([...loops, 0.05, 0.95])("%s is a clean sound in both ears", (job) => {
  for (const side of renderSound(job)) {
    let peak = 0;
    for (const v of side) peak = Math.max(peak, Math.abs(v)); // NaN stays out of Math.max only when it never comes.
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThan(0.95);
    expect(rms(side)).toBeGreaterThan(0.03);
  }
});

test.each(loops)("%s runs on without a click where the loop begins again", (job) => {
  const [side] = renderSound(job);
  let step = 0;
  for (let i = 1; i < side.length; i++) step = Math.max(step, Math.abs(side[i] - side[i - 1]));
  expect(Math.abs(side[0] - side[side.length - 1])).toBeLessThanOrEqual(step);
  const part = SOUND_RATE / 4, before = rms(side, side.length - part), after = rms(side, 0, part);
  expect(before / after).toBeGreaterThan(0.6);
  expect(before / after).toBeLessThan(1.7);
});

test("thunder dies away, and from far away it has no sharp crack", () => {
  const [near] = renderSound(0.05), [far] = renderSound(0.95);
  for (const side of [near, far]) expect(rms(side, side.length - SOUND_RATE / 10)).toBeLessThan(0.002);
  expect(rms(near, 0, SOUND_RATE / 10)).toBeGreaterThan(rms(far, 0, SOUND_RATE / 10) * 3);
});
