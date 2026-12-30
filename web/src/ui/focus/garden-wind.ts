import { ease } from "./tree-crown";

/**
 * How strong the gust is at a place of the scene, 0 to 1. The grass shader does the same sum, so that a gust that
 * bends the grass bends the crown over it at the same moment.
 */
export function gustAt(x: number, y: number, time: number) {
  const bow = Math.sin(y * 0.031 + time * 0.23) * 0.9 + Math.sin(y * 0.083 - time * 0.17) * 0.35;
  return ease(0.05, 0.95, Math.sin(x * 0.0215 - time * 1.25 + bow) * 0.62 + Math.sin(x * 0.0093 - time * 0.61 + bow * 0.6 + 1.7) * 0.38);
}
