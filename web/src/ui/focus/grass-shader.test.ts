import { expect, test } from "vitest";
import { buildGrassFieldGeometryData, type GrassClusterSpec } from "./grass-shader";

const SAMPLE_CLUSTERS: GrassClusterSpec[] = [
  {
    x: 120,
    y: 190,
    scale: 1,
    lean: 0.15,
    bladeCount: 4,
    baseColor: 0x3b6e4c,
    midColor: 0x52915c,
    tipColor: 0x7cb86e,
    rootShadowColor: 0x264432,
    alpha: 0.92,
  },
  {
    x: 240,
    y: 260,
    scale: 1.35,
    lean: -0.1,
    bladeCount: 5,
    baseColor: 0x3b6e4c,
    midColor: 0x52915c,
    tipColor: 0x7cb86e,
    rootShadowColor: 0x264432,
  },
];

test("grass blades lock root vertices at bend === 0 and increase bend smoothly to 1.0 at tips", () => {
  const data = buildGrassFieldGeometryData(SAMPLE_CLUSTERS);
  const expectedBlades = 9;
  const vertsPerBlade = 9;

  expect(data.bladeCount).toBe(expectedBlades);
  expect(data.positions.length).toBe(expectedBlades * vertsPerBlade * 2);
  expect(data.anchors.length).toBe(expectedBlades * vertsPerBlade * 2);
  expect(data.bends.length).toBe(expectedBlades * vertsPerBlade);
  expect(data.colors.length).toBe(expectedBlades * vertsPerBlade * 4);
  expect(data.indices.length).toBe(expectedBlades * 21);

  for (let b = 0; b < data.bladeCount; b++) {
    const baseV = b * vertsPerBlade;
    // Root pair strictly locked at 0
    expect(data.bends[baseV]).toBe(0);
    expect(data.bends[baseV + 1]).toBe(0);

    // Stem tiers strictly monotonically increasing between 0 and 1
    const tier1 = data.bends[baseV + 2];
    const tier2 = data.bends[baseV + 4];
    const tier3 = data.bends[baseV + 6];
    const tip = data.bends[baseV + 8];
    expect(tier1).toBeGreaterThan(0);
    expect(tier2).toBeGreaterThan(tier1);
    expect(tier3).toBeGreaterThan(tier2);
    expect(tip).toBe(1);
    expect(data.bends[baseV + 3]).toBe(tier1);
    expect(data.bends[baseV + 5]).toBe(tier2);
    expect(data.bends[baseV + 7]).toBe(tier3);
  }

  for (const val of data.positions) expect(Number.isFinite(val)).toBe(true);
  for (const val of data.anchors) expect(Number.isFinite(val)).toBe(true);
  for (const val of data.colors) expect(Number.isFinite(val)).toBe(true);
  const vertexCount = data.bends.length;
  for (const idx of data.indices) expect(idx).toBeLessThan(vertexCount);
});

test("empty cluster list produces safe minimal buffers", () => {
  const data = buildGrassFieldGeometryData([]);
  expect(data.bladeCount).toBe(0);
  expect(data.positions.length).toBe(6);
  expect(data.indices.length).toBe(3);
  expect(data.bends).toEqual(new Float32Array([0, 0, 0]));
});
