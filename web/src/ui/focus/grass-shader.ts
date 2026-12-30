import type { Geometry, Mesh, Shader } from "pixi.js";

export type GrassClusterSpec = {
  x: number;
  y: number;
  scale: number;
  lean: number;
  bladeCount: number;
  baseColor: number;
  midColor: number;
  tipColor: number;
  rootShadowColor: number;
  alpha?: number;
};

export type GrassMeshData = {
  positions: Float32Array;
  anchors: Float32Array;
  bends: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  bladeCount: number;
};

export type GrassFieldMeshHandle = {
  mesh: Mesh<Geometry, Shader>;
  rebuild: (clusters: readonly GrassClusterSpec[]) => void;
  update: (time: number, strength: number, sheenRgb: readonly [number, number, number]) => void;
  destroy: () => void;
};

const VERTICES_PER_BLADE = 9;
const INDICES_PER_BLADE = 21;

const BLADE_TIERS: readonly { t: number; bend: number; widthRatio: number }[] = [
  { t: 0.0, bend: 0.0, widthRatio: 1.0 },
  { t: 0.25, bend: 0.08, widthRatio: 0.78 },
  { t: 0.55, bend: 0.36, widthRatio: 0.52 },
  { t: 0.80, bend: 0.70, widthRatio: 0.26 },
];

function unpackRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function quadPoint(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  t: number,
): [number, number] {
  const u = 1 - t;
  return [u * u * p0x + 2 * u * t * p1x + t * t * p2x, u * u * p0y + 2 * u * t * p1y + t * t * p2y];
}

function quadTangent(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  t: number,
): [number, number] {
  const tx = 2 * (1 - t) * (p1x - p0x) + 2 * t * (p2x - p1x);
  const ty = 2 * (1 - t) * (p1y - p0y) + 2 * t * (p2y - p1y);
  const len = Math.hypot(tx, ty) || 1;
  return [tx / len, ty / len];
}

/**
 * Build ribbon mesh buffers for curved grass blades whose root vertices always have
 * `bend = 0.0` so only stems and tips flex in the vertex shader.
 */
export function buildGrassFieldGeometryData(clusters: readonly GrassClusterSpec[]): GrassMeshData {
  let bladeCount = 0;
  for (const cl of clusters) {
    bladeCount += Math.max(0, Math.floor(cl.bladeCount));
  }

  if (bladeCount === 0) {
    return {
      positions: new Float32Array([0, 0, 0, 0, 0, 0]),
      anchors: new Float32Array([0, 0, 0, 0, 0, 0]),
      bends: new Float32Array([0, 0, 0]),
      colors: new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      indices: new Uint32Array([0, 1, 2]),
      bladeCount: 0,
    };
  }

  const totalVerts = bladeCount * VERTICES_PER_BLADE;
  const positions = new Float32Array(totalVerts * 2);
  const anchors = new Float32Array(totalVerts * 2);
  const bends = new Float32Array(totalVerts);
  const colors = new Float32Array(totalVerts * 4);
  const indices = new Uint32Array(bladeCount * INDICES_PER_BLADE);

  let vCursor = 0;
  let iCursor = 0;

  for (const cl of clusters) {
    const count = Math.max(0, Math.floor(cl.bladeCount));
    const alpha = cl.alpha ?? 0.94;
    const rootShadowRgb = unpackRgb(cl.rootShadowColor);
    const baseRgb = unpackRgb(cl.baseColor);
    const midRgb = unpackRgb(cl.midColor);
    const tipRgb = unpackRgb(cl.tipColor);
    // A blade comes out of the ground in the color of the ground.
    const rootCol = rootShadowRgb, stemRgb = lerpRgb(rootShadowRgb, baseRgb, 0.55);

    for (let b = 0; b < count; b++) {
      const frac = count > 1 ? b / (count - 1) - 0.5 : 0;
      const bx = cl.x + frac * 7.2 * cl.scale;
      const by = cl.y + 1.1 * cl.scale;
      const h = (8.6 + ((b * 7) % 5) * 1.75 - Math.abs(frac) * 2.4) * cl.scale;
      const halfBase = (0.86 + (b % 2) * 0.24) * cl.scale;
      const curveLean = (cl.lean * 6.8 + frac * 5.6) * cl.scale;

      // Blade color tint variation matching multi-tone meadow depth
      const bladeTipRgb = b === 0 ? lerpRgb(baseRgb, midRgb, 0.65) : b % 2 === 1 ? midRgb : tipRgb;
      const bladeMidRgb = lerpRgb(baseRgb, bladeTipRgb, 0.62);

      const p0x = bx;
      const p0y = by;
      const p1x = bx + curveLean * 0.36;
      const p1y = by - h * 0.56;
      const p2x = bx + curveLean;
      const p2y = by - h;

      const baseVertex = vCursor;

      // 4 paired ribbon tiers (roots at t = 0.0 -> bend = 0.0)
      for (let tierIdx = 0; tierIdx < BLADE_TIERS.length; tierIdx++) {
        const tier = BLADE_TIERS[tierIdx];
        const [cx, cy] = quadPoint(p0x, p0y, p1x, p1y, p2x, p2y, tier.t);
        const [tx, ty] = quadTangent(p0x, p0y, p1x, p1y, p2x, p2y, tier.t);
        // Perpendicular to upward tangent (-ty, tx) gives left/right edges
        const nx = -ty;
        const ny = tx;
        const hw = halfBase * tier.widthRatio;

        const tierRgb =
          tierIdx === 0
            ? rootCol
            : tierIdx === 1
              ? stemRgb
              : tierIdx === 2
                ? lerpRgb(baseRgb, bladeMidRgb, 0.72)
                : lerpRgb(bladeMidRgb, bladeTipRgb, 0.65);

        // Left vertex
        positions[vCursor * 2] = cx - nx * hw;
        positions[vCursor * 2 + 1] = cy - ny * hw;
        anchors[vCursor * 2] = bx;
        anchors[vCursor * 2 + 1] = by;
        bends[vCursor] = tier.bend;
        colors[vCursor * 4] = tierRgb[0];
        colors[vCursor * 4 + 1] = tierRgb[1];
        colors[vCursor * 4 + 2] = tierRgb[2];
        colors[vCursor * 4 + 3] = alpha;
        vCursor++;

        // Right vertex
        positions[vCursor * 2] = cx + nx * hw;
        positions[vCursor * 2 + 1] = cy + ny * hw;
        anchors[vCursor * 2] = bx;
        anchors[vCursor * 2 + 1] = by;
        bends[vCursor] = tier.bend;
        colors[vCursor * 4] = tierRgb[0];
        colors[vCursor * 4 + 1] = tierRgb[1];
        colors[vCursor * 4 + 2] = tierRgb[2];
        colors[vCursor * 4 + 3] = alpha;
        vCursor++;
      }

      // Pointed tip vertex (t = 1.0 -> bend = 1.0)
      positions[vCursor * 2] = p2x;
      positions[vCursor * 2 + 1] = p2y;
      anchors[vCursor * 2] = bx;
      anchors[vCursor * 2 + 1] = by;
      bends[vCursor] = 1.0;
      colors[vCursor * 4] = bladeTipRgb[0];
      colors[vCursor * 4 + 1] = bladeTipRgb[1];
      colors[vCursor * 4 + 2] = bladeTipRgb[2];
      colors[vCursor * 4 + 3] = alpha;
      vCursor++;

      // 3 lower quads (6 tris) + 1 tip triangle = 7 triangles (21 indices)
      for (let q = 0; q < 3; q++) {
        const l0 = baseVertex + q * 2;
        const r0 = l0 + 1;
        const l1 = l0 + 2;
        const r1 = l0 + 3;
        indices[iCursor++] = l0;
        indices[iCursor++] = r0;
        indices[iCursor++] = r1;
        indices[iCursor++] = l0;
        indices[iCursor++] = r1;
        indices[iCursor++] = l1;
      }
      const topL = baseVertex + 6;
      const topR = baseVertex + 7;
      const tip = baseVertex + 8;
      indices[iCursor++] = topL;
      indices[iCursor++] = topR;
      indices[iCursor++] = tip;
    }
  }

  return { positions, anchors, bends, colors, indices, bladeCount };
}

const VERTEX_GLSL = `
in vec2 aPosition;
in vec2 aAnchor;
in float aBend;
in vec4 aColor;

out vec4 vColor;
out float vSheen;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform float uTime;
uniform float uStrength;

void main(void) {
  // Gusts run over the meadow in uneven fronts. Between them the grass only trembles. See gustAt in garden-wind.ts.
  float bow = sin(aAnchor.y * 0.031 + uTime * 0.23) * 0.9 + sin(aAnchor.y * 0.083 - uTime * 0.17) * 0.35;
  float front = sin(aAnchor.x * 0.0215 - uTime * 1.25 + bow) * 0.62 + sin(aAnchor.x * 0.0093 - uTime * 0.61 + bow * 0.6 + 1.7) * 0.38;
  float gust = smoothstep(0.05, 0.95, front);
  float flutter = sin(uTime * 5.1 + aAnchor.x * 0.31 + aAnchor.y * 0.17) * (0.12 + gust * 0.2) + sin(uTime * 1.9 + aAnchor.x * 0.09 + aAnchor.y * 0.05) * 0.3;
  float wave = (gust * 1.9 - 0.25 + flutter) * (1.7 + uStrength * 2.9);

  // Root stays 100% fixed (aBend == 0.0); stem & tip bend smoothly along an elastic arc
  float dx = wave * aBend;
  float dy = abs(dx) * 0.22 * aBend;
  vec2 pos = aPosition + vec2(dx, dy);

  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(pos, 1.0)).xy, 0.0, 1.0);

  vColor = aColor;
  // Bent blades turn their light side up.
  vSheen = gust * aBend * clamp(0.1 + uStrength * 0.2, 0.0, 0.42);
}
`;

const FRAGMENT_GLSL = `
in vec4 vColor;
in float vSheen;
out vec4 finalColor;

uniform vec3 uSheenColor;

void main(void) {
  vec3 lit = mix(vColor.rgb, uSheenColor, vSheen);
  finalColor = vec4(lit * vColor.a, vColor.a);
}
`;

function createPixiGeometry(GeometryCtor: typeof Geometry, data: GrassMeshData): Geometry {
  return new GeometryCtor({
    attributes: {
      aPosition: { buffer: data.positions, format: "float32x2" },
      aAnchor: { buffer: data.anchors, format: "float32x2" },
      aBend: { buffer: data.bends, format: "float32" },
      aColor: { buffer: data.colors, format: "float32x4" },
    },
    indexBuffer: data.indices,
  });
}

/** Create a PixiJS v8 vertex-bent GPU Grass Mesh where roots stay locked at `aBend = 0`. */
export function createGrassFieldMesh(pixi: {
  Geometry: typeof Geometry;
  Mesh: typeof Mesh;
  Shader: typeof Shader;
}): GrassFieldMeshHandle | null {
  try {
    const shader = pixi.Shader.from({
      gl: {
        vertex: VERTEX_GLSL,
        fragment: FRAGMENT_GLSL,
      },
      resources: {
        grassUniforms: {
          uTime: { value: 0, type: "f32" },
          uStrength: { value: 0.7, type: "f32" },
          uSheenColor: { value: new Float32Array([0.96, 0.94, 0.78]), type: "vec3<f32>" },
        },
      },
    });
    const initialGeom = createPixiGeometry(pixi.Geometry, buildGrassFieldGeometryData([]));
    const mesh = new pixi.Mesh({ geometry: initialGeom, shader });
    mesh.visible = false;

    return {
      mesh,
      rebuild(clusters) {
        const data = buildGrassFieldGeometryData(clusters);
        const prevGeom = mesh.geometry;
        mesh.geometry = createPixiGeometry(pixi.Geometry, data);
        prevGeom.destroy();
        mesh.visible = data.bladeCount > 0;
      },
      update(time, strength, sheenRgb) {
        const uniforms = shader.resources.grassUniforms.uniforms as {
          uTime: number;
          uStrength: number;
          uSheenColor: Float32Array;
        };
        uniforms.uTime = time;
        uniforms.uStrength = strength;
        uniforms.uSheenColor[0] = sheenRgb[0];
        uniforms.uSheenColor[1] = sheenRgb[1];
        uniforms.uSheenColor[2] = sheenRgb[2];
      },
      destroy() {
        mesh.geometry.destroy();
        mesh.destroy();
      },
    };
  } catch {
    return null;
  }
}
