import type { Filter, Geometry, Mesh, Shader } from "pixi.js";

export type SkyShaderParams = {
  stops: readonly [number, number, number, number];
  lightX: number;
  lightY: number;
  haloColor: number;
  haloStrength: number;
  horizonColor: number;
  horizonStrength: number;
  nightFactor: number;
  time: number;
};

export type AtmosphericSkyHandle = {
  mesh: Mesh<Geometry, Shader>;
  update: (params: SkyShaderParams) => void;
  destroy: () => void;
};

export type TreeLightingParams = {
  lightDir: readonly [number, number, number];
  lightColor: number;
  ambientColor: number;
  rimColor: number;
  nightFactor: number;
  pointColor: number;
  pointStrength: number;
};

export type TreeLightingHandle = {
  filter: Filter;
  update: (params: TreeLightingParams) => void;
  destroy: () => void;
};

function writeRgb(target: Float32Array, hex: number) {
  target[0] = ((hex >> 16) & 255) / 255;
  target[1] = ((hex >> 8) & 255) / 255;
  target[2] = (hex & 255) / 255;
}

const SKY_VERT = `
in vec2 aPosition;
in vec2 aUV;

out vec2 vUV;
out vec2 vWorldPos;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main(void) {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
  vWorldPos = aPosition;
}
`;

const SKY_FRAG = `
in vec2 vUV;
in vec2 vWorldPos;
out vec4 finalColor;

uniform vec3 uSky0;
uniform vec3 uSky1;
uniform vec3 uSky2;
uniform vec3 uSky3;
uniform vec2 uLightPos;
uniform vec3 uHaloColor;
uniform float uHaloStrength;
uniform vec3 uHorizonColor;
uniform float uHorizonStrength;
uniform float uNightFactor;
uniform float uTime;

vec3 sampleSkyRamp(float t) {
  float c = clamp(t, 0.0, 1.0) * 3.0;
  float idx = floor(c);
  float f = smoothstep(0.0, 1.0, c - idx);
  if (idx < 0.5) return mix(uSky0, uSky1, f);
  if (idx < 1.5) return mix(uSky1, uSky2, f);
  return mix(uSky2, uSky3, f);
}

void main(void) {
  // Smooth vertical atmospheric sky ramp across the visible sky zone (-20..210)
  float skyT = clamp((vWorldPos.y + 24.0) / 225.0, 0.0, 1.0);
  vec3 col = sampleSkyRamp(skyT);

  // Subtle diagonal Milky Way stardust veil on deep nights
  float band = exp(-pow((vWorldPos.x * 0.0042 - vWorldPos.y * 0.0065 - 0.35), 2.0) * 5.2);
  float shimmer = 0.5 + 0.5 * sin(vWorldPos.x * 0.032 + vWorldPos.y * 0.025 + uTime * 0.25);
  col += vec3(0.07, 0.09, 0.16) * band * (0.55 + 0.45 * shimmer) * uNightFactor * (1.0 - skyT * 0.65);

  // Atmospheric Rayleigh / Mie celestial bloom around Sun or Moon
  float dist = length((vWorldPos - uLightPos) * vec2(1.0, 1.15));
  float mie = exp(-dist * 0.0135) * 0.55 + exp(-dist * 0.0052) * 0.28;
  col = mix(col, uHaloColor, clamp(mie * uHaloStrength, 0.0, 0.68));

  // Soft warm/misty horizon atmospheric wash
  float horizonMask = smoothstep(0.48, 0.96, skyT);
  col = mix(col, uHorizonColor, horizonMask * clamp(uHorizonStrength, 0.0, 0.45));

  finalColor = vec4(col, 1.0);
}
`;

/** Fullscreen continuous atmospheric sky gradient + Rayleigh celestial scatter + night nebula veil. */
export function createAtmosphericSkyMesh(pixi: {
  Geometry: typeof Geometry;
  Mesh: typeof Mesh;
  Shader: typeof Shader;
}): AtmosphericSkyHandle | null {
  try {
    const geometry = new pixi.Geometry({
      attributes: {
        aPosition: {
          buffer: new Float32Array([-180, -380, 530, -380, 530, 270, -180, 270]),
          format: "float32x2",
        },
        aUV: {
          buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
          format: "float32x2",
        },
      },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });

    const shader = pixi.Shader.from({
      gl: {
        vertex: SKY_VERT,
        fragment: SKY_FRAG,
      },
      resources: {
        skyUniforms: {
          uSky0: { value: new Float32Array([0.1, 0.2, 0.4]), type: "vec3<f32>" },
          uSky1: { value: new Float32Array([0.2, 0.3, 0.5]), type: "vec3<f32>" },
          uSky2: { value: new Float32Array([0.4, 0.5, 0.6]), type: "vec3<f32>" },
          uSky3: { value: new Float32Array([0.6, 0.7, 0.75]), type: "vec3<f32>" },
          uLightPos: { value: new Float32Array([175, 42]), type: "vec2<f32>" },
          uHaloColor: { value: new Float32Array([1, 0.92, 0.75]), type: "vec3<f32>" },
          uHaloStrength: { value: 0.4, type: "f32" },
          uHorizonColor: { value: new Float32Array([0.9, 0.88, 0.82]), type: "vec3<f32>" },
          uHorizonStrength: { value: 0.16, type: "f32" },
          uNightFactor: { value: 0, type: "f32" },
          uTime: { value: 0, type: "f32" },
        },
      },
    });

    const mesh = new pixi.Mesh({ geometry, shader });
    return {
      mesh,
      update(params) {
        const u = shader.resources.skyUniforms.uniforms as {
          uSky0: Float32Array;
          uSky1: Float32Array;
          uSky2: Float32Array;
          uSky3: Float32Array;
          uLightPos: Float32Array;
          uHaloColor: Float32Array;
          uHaloStrength: number;
          uHorizonColor: Float32Array;
          uHorizonStrength: number;
          uNightFactor: number;
          uTime: number;
        };
        writeRgb(u.uSky0, params.stops[0]);
        writeRgb(u.uSky1, params.stops[1]);
        writeRgb(u.uSky2, params.stops[2]);
        writeRgb(u.uSky3, params.stops[3]);
        u.uLightPos[0] = params.lightX;
        u.uLightPos[1] = params.lightY;
        writeRgb(u.uHaloColor, params.haloColor);
        u.uHaloStrength = params.haloStrength;
        writeRgb(u.uHorizonColor, params.horizonColor);
        u.uHorizonStrength = params.horizonStrength;
        u.uNightFactor = params.nightFactor;
        u.uTime = params.time;
      },
      destroy() {
        geometry.destroy();
        mesh.destroy();
      },
    };
  } catch {
    return null;
  }
}

const TREE_LIGHTING_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec2 uTexel;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uAmbientColor;
uniform vec3 uRimColor;
uniform float uNightFactor;
uniform vec3 uPointColor;
uniform float uPointStrength;

float sampleLum(vec2 uv) {
  vec4 c = texture(uTexture, clamp(uv, vec2(0.001), vec2(0.999)));
  vec3 rgb = c.rgb / max(c.a, 0.001);
  return (dot(rgb, vec3(0.299, 0.587, 0.114)) * 0.65 + c.a * 0.35);
}

void main(void) {
  vec2 uv = vTextureCoord;
  vec4 tex = texture(uTexture, uv);
  if (tex.a <= 0.002) {
    finalColor = vec4(0.0);
    return;
  }

  vec3 base = tex.rgb / max(tex.a, 0.001);
  float baseLum = dot(base, vec3(0.299, 0.587, 0.114));

  // 2.5D bump + silhouette normal synthesized from 4-tap neighbor gradient
  vec4 tL = texture(uTexture, clamp(uv - vec2(uTexel.x, 0.0), vec2(0.001), vec2(0.999)));
  vec4 tR = texture(uTexture, clamp(uv + vec2(uTexel.x, 0.0), vec2(0.001), vec2(0.999)));
  vec4 tU = texture(uTexture, clamp(uv - vec2(0.0, uTexel.y), vec2(0.001), vec2(0.999)));
  vec4 tD = texture(uTexture, clamp(uv + vec2(0.0, uTexel.y), vec2(0.001), vec2(0.999)));

  float lumL = sampleLum(uv - vec2(uTexel.x, 0.0));
  float lumR = sampleLum(uv + vec2(uTexel.x, 0.0));
  float lumU = sampleLum(uv - vec2(0.0, uTexel.y));
  float lumD = sampleLum(uv + vec2(0.0, uTexel.y));

  float dx = (lumR - lumL) * 1.15 + (tR.a - tL.a) * 1.3;
  float dy = (lumD - lumU) * 1.15 + (tD.a - tU.a) * 1.3;
  vec3 N = normalize(vec3(-dx, -dy, 1.0));
  vec3 L = normalize(uLightDir);

  // Soft half-Lambert directional shading + cool recessed ambient occlusion
  float ndl = dot(N, L);
  float halfLambert = ndl * 0.5 + 0.5;
  vec3 shade = mix(uAmbientColor, uLightColor, pow(halfLambert, 0.92));
  vec3 lit = mix(base, base * shade, 0.56);

  // Crisp Ghibli rim light along sunlit/moonlit silhouettes
  float edge = clamp((1.0 - min(min(tL.a, tR.a), min(tU.a, tD.a))) * tex.a * 1.45, 0.0, 1.0);
  float rim = edge * pow(max(ndl, 0.0), 1.65);
  lit += uRimColor * rim * (0.28 + 0.14 * (1.0 - uNightFactor));

  // Subsurface scattering warm halo through semi-bright foliage clusters
  float sss = (0.35 + 0.65 * baseLum) * pow(max(1.0 - abs(ndl), 0.0), 1.7) * tex.a * 0.16;
  lit += uLightColor * sss * (1.0 - uNightFactor * 0.62);

  // Subtle warm lantern/firefly ambient fill on dark nights when wonders glow
  float warmBounce = (0.45 + 0.55 * (1.0 - baseLum)) * uPointStrength;
  lit += uPointColor * warmBounce * 0.12;

  finalColor = vec4(clamp(lit, 0.0, 1.0) * tex.a, tex.a);
}
`;

/** 2.5D normal-map relief + directional rim light + subsurface glow filter for hero tree body. */
export function createTreeLightingFilter(
  pixi: {
    Filter: typeof Filter;
    defaultFilterVert: string;
  },
  resolution = 2,
): TreeLightingHandle | null {
  try {
    const safeRes = Math.max(1, Math.min(3, resolution));
    const texelStep = 0.0024 / Math.max(1, safeRes * 0.72);
    const filter = pixi.Filter.from({
      gl: {
        vertex: pixi.defaultFilterVert,
        fragment: TREE_LIGHTING_FRAG,
      },
      padding: 24,
      resolution: "inherit",
      antialias: "inherit",
      resources: {
        lightUniforms: {
          uTexel: { value: new Float32Array([texelStep, texelStep]), type: "vec2<f32>" },
          uLightDir: { value: new Float32Array([0.35, -0.75, 0.56]), type: "vec3<f32>" },
          uLightColor: { value: new Float32Array([1.05, 1.0, 0.92]), type: "vec3<f32>" },
          uAmbientColor: { value: new Float32Array([0.74, 0.78, 0.88]), type: "vec3<f32>" },
          uRimColor: { value: new Float32Array([1.0, 0.94, 0.78]), type: "vec3<f32>" },
          uNightFactor: { value: 0, type: "f32" },
          uPointColor: { value: new Float32Array([1.0, 0.85, 0.45]), type: "vec3<f32>" },
          uPointStrength: { value: 0, type: "f32" },
        },
      },
    });

    return {
      filter,
      update(params) {
        const u = filter.resources.lightUniforms.uniforms as {
          uLightDir: Float32Array;
          uLightColor: Float32Array;
          uAmbientColor: Float32Array;
          uRimColor: Float32Array;
          uNightFactor: number;
          uPointColor: Float32Array;
          uPointStrength: number;
        };
        u.uLightDir[0] = params.lightDir[0];
        u.uLightDir[1] = params.lightDir[1];
        u.uLightDir[2] = params.lightDir[2];
        writeRgb(u.uLightColor, params.lightColor);
        writeRgb(u.uAmbientColor, params.ambientColor);
        writeRgb(u.uRimColor, params.rimColor);
        u.uNightFactor = params.nightFactor;
        writeRgb(u.uPointColor, params.pointColor);
        u.uPointStrength = params.pointStrength;
      },
      destroy() {
        filter.destroy();
      },
    };
  } catch {
    return null;
  }
}
