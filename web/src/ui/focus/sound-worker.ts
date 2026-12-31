import { renderSound, type SoundJob } from "./sound-render";

// Making a loop takes a good part of a second on a phone. Here it does not stop the picture.
self.addEventListener("message", ({ data: job }: MessageEvent<SoundJob>) => {
  const sound = renderSound(job);
  (self as unknown as Worker).postMessage({ job, sound }, sound.map(({ buffer }) => buffer as ArrayBuffer));
});
