import type { Filter } from "pixi.js";

export type GrassWindShaderHandle = {
  filter: Filter;
  update: (
    time: number,
    strength: number,
    sheenRgb: readonly [number, number, number],
    invWidth: number,
    invHeight: number,
  ) => void;
};

const FRAGMENT_GLSL = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uTime;
uniform float uStrength;
uniform vec2 uInvSize;
uniform vec3 uSheenColor;

void main(void) {
  vec2 px = gl_FragCoord.xy;

  float gust1 = sin(px.x * 0.018 - uTime * 2.15 + px.y * 0.012);
  float gust2 = sin(px.x * 0.045 - uTime * 3.10 - px.y * 0.022) * 0.48;
  float flutter = sin(px.x * 0.11 + uTime * 4.8) * 0.20;
  float wave = gust1 + gust2 + flutter;

  float swayPx = wave * (2.2 + uStrength * 2.8);
  vec2 sampleUv = vTextureCoord + vec2(swayPx, -abs(wave) * 0.30 * uStrength) * uInvSize;
  sampleUv = clamp(sampleUv, vec2(0.0005), vec2(0.9995));

  vec4 tex = texture(uTexture, sampleUv);
  if (tex.a <= 0.001) {
    finalColor = vec4(0.0);
    return;
  }

  float crest = clamp(gust1 * 0.55 + gust2 * 0.45, 0.0, 1.0);
  float sheen = pow(crest, 2.0) * (0.06 + uStrength * 0.10);
  vec3 unpremul = tex.rgb / max(tex.a, 0.0001);
  vec3 lit = mix(unpremul, uSheenColor, sheen);

  finalColor = vec4(lit * tex.a, tex.a);
}
`;

/** Create a PixiJS v8 GLSL wind-wave Filter for grass & meadow foliage. */
export function createGrassWindFilter(pixi: {
  Filter: typeof Filter;
  defaultFilterVert: string;
}): GrassWindShaderHandle | null {
  try {
    const filter = pixi.Filter.from({
      gl: {
        vertex: pixi.defaultFilterVert,
        fragment: FRAGMENT_GLSL,
      },
      padding: 22,
      resources: {
        grassUniforms: {
          uTime: { value: 0, type: "f32" },
          uStrength: { value: 0.6, type: "f32" },
          uInvSize: { value: new Float32Array([1 / 800, 1 / 600]), type: "vec2<f32>" },
          uSheenColor: { value: new Float32Array([0.96, 0.94, 0.78]), type: "vec3<f32>" },
        },
      },
    });
    return {
      filter,
      update(time, strength, sheenRgb, invWidth, invHeight) {
        const uniforms = filter.resources.grassUniforms.uniforms as {
          uTime: number;
          uStrength: number;
          uInvSize: Float32Array;
          uSheenColor: Float32Array;
        };
        uniforms.uTime = time;
        uniforms.uStrength = strength;
        uniforms.uInvSize[0] = invWidth;
        uniforms.uInvSize[1] = invHeight;
        uniforms.uSheenColor[0] = sheenRgb[0];
        uniforms.uSheenColor[1] = sheenRgb[1];
        uniforms.uSheenColor[2] = sheenRgb[2];
      },
    };
  } catch {
    return null;
  }
}
