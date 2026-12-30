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
  /** How much of the disc of the sun shows, 0 to 1. The moon is drawn apart. */
  sun: number;
  /** The color of the thin high clouds, and how many there are. */
  cirrusColor: number;
  cirrus: number;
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
uniform float uSun;
uniform vec3 uCirrusColor;
uniform float uCirrus;
uniform float uTime;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float cloudy(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.13 + 7.1) * 0.29 + noise(p * 4.31 + 3.7) * 0.16;
}

// One star in some of the cells of a grid. Each twinkles in its own time.
float stars(vec2 p, float size, float few) {
  vec2 cell = floor(p / size), at = fract(p / size);
  float roll = hash(cell + 11.0);
  if (roll < few) return 0.0;
  vec2 middle = 0.2 + 0.6 * vec2(hash(cell + 3.0), hash(cell + 5.0));
  float bright = (roll - few) / (1.0 - few);
  float far = length(at - middle) * size;
  float twinkle = 0.62 + 0.38 * sin(uTime * (0.7 + bright * 1.9) + roll * 90.0);
  return (exp(-far * far * (5.5 - bright * 2.5)) + exp(-far * 1.7) * 0.16 * bright) * (0.25 + 0.75 * bright) * twinkle;
}

void main(void) {
  vec2 p = vWorldPos;
  // From the top of a tall screen to the horizon behind the hills. The steps overlap, so that no band shows.
  float t = clamp((p.y + 190.0) / 335.0, 0.0, 1.0);
  vec3 col = mix(uSky0, uSky1, smoothstep(0.0, 0.52, t));
  col = mix(col, uSky2, smoothstep(0.4, 0.84, t));
  col = mix(col, uSky3, smoothstep(0.72, 1.0, t));

  if (uNightFactor > 0.02) {
    float across = p.x * 0.55 - p.y * 0.83 + 12.0;
    float band = exp(-across * across * 0.00026);
    float dust = cloudy(p * 0.024 + 4.0), veil = cloudy(p * vec2(0.05, 0.043) + 20.0);
    float high = uNightFactor * (1.0 - smoothstep(0.5, 0.98, t));
    col += (vec3(0.2, 0.23, 0.42) * dust + vec3(0.24, 0.13, 0.27) * veil * veil) * band * high * 0.85 * smoothstep(0.2, 0.75, veil + 0.18);
    float light = stars(p, 11.0, 0.55) + stars(p + 40.0, 5.5, 0.8 - band * 0.28) * 0.6;
    col += vec3(0.93, 0.95, 1.0) * light * high;
  }

  // Thin high clouds, drawn out by the wind.
  if (uCirrus > 0.01) {
    vec2 q = vec2(p.x * 0.0085 - uTime * 0.0045, p.y * 0.034 + p.x * 0.004);
    float bend = noise(q * 1.7 + 2.0);
    float wisp = cloudy(q + vec2(bend * 1.3, bend * 0.8)) * 0.78 + noise(vec2(p.x * 0.03 - uTime * 0.012, p.y * 0.21 + bend * 5.0)) * 0.22;
    float thick = smoothstep(0.46, 0.86, wisp) * (1.0 - smoothstep(0.62, 0.98, t));
    col = mix(col, uCirrusColor, thick * uCirrus);
  }

  // The horizon lies in haze.
  col = mix(col, uHorizonColor, smoothstep(0.7, 1.0, t) * clamp(uHorizonStrength, 0.0, 0.6));

  // The sun or the moon lights the air around it, a little more on the hazy side below.
  vec2 away = (p - uLightPos) * vec2(1.0, 1.08);
  float dist = length(away);
  float glow = exp(-dist * 0.062) * 0.6 + exp(-dist * 0.02) * 0.4 + exp(-dist * 0.0075) * 0.3;
  vec3 shine = uHaloColor * clamp(glow * uHaloStrength, 0.0, 1.0);
  col = 1.0 - (1.0 - col) * (1.0 - shine);
  float disc = smoothstep(14.0, 10.0, dist);
  col = mix(col, mix(vec3(1.0, 0.99, 0.95), uHaloColor, 0.1 + 0.14 * smoothstep(4.0, 13.0, dist)), disc * uSun);

  // A little grain hides the steps between two colors.
  finalColor = vec4(col + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
}
`;

/** The whole sky on one surface: its colors, the sun and its glow, high clouds, stars and the Milky Way. */
export function createAtmosphericSkyMesh(pixi: {
  Geometry: typeof Geometry;
  Mesh: typeof Mesh;
  Shader: typeof Shader;
}): AtmosphericSkyHandle | null {
  try {
    const geometry = new pixi.Geometry({
      attributes: {
        aPosition: {
          buffer: new Float32Array([-420, -480, 770, -480, 770, 300, -420, 300]),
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
          uSun: { value: 0, type: "f32" },
          uCirrusColor: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" },
          uCirrus: { value: 0, type: "f32" },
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
          uSun: number;
          uCirrusColor: Float32Array;
          uCirrus: number;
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
        u.uSun = params.sun;
        writeRgb(u.uCirrusColor, params.cirrusColor);
        u.uCirrus = params.cirrus;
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
