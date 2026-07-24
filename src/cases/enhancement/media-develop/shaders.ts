export const DENSITY_GLYPHS = " .:-=+*#%@";

export type MediaTheme = "black" | "paper";

export const THEME_INK: Record<MediaTheme, { fg: [number, number, number]; bg: [number, number, number]; black: number }> = {
  black: { fg: [0.92, 0.92, 0.92], bg: [0.02, 0.02, 0.02], black: 1 },
  paper: { fg: [0.14, 0.14, 0.14], bg: [0.945, 0.941, 0.922], black: 0 },
};

export const BAYER_8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);

export const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 1.0 - (aPos.y * 0.5 + 0.5));
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCell;
uniform float uGlyphCount;
uniform float uProgress;
uniform vec4 uLens;
uniform float uLensMode;
uniform float uThemeBlack;
uniform vec3 uFg;
uniform vec3 uBg;
uniform float uCmy;
uniform float uBayer[64];
in vec2 vUv;
out vec4 frag;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float coverage(float L) { return mix(1.0 - L, L, uThemeBlack); }

vec3 asciiColor(vec2 fragPx) {
  vec2 cell = floor(fragPx / uCell);
  vec2 centrePx = (cell + 0.5) * uCell;
  float L = luma(texture(uSource, centrePx / uResolution).rgb);
  float cov = coverage(L);
  float idx = floor(cov * (uGlyphCount - 0.001));
  vec2 local = fract(fragPx / uCell);
  vec2 atlasUv = vec2((idx + local.x) / uGlyphCount, local.y);
  float a = texture(uAtlas, atlasUv).a;
  return mix(uBg, uFg, a);
}

vec3 ditherColor(vec2 fragPx) {
  float L = luma(texture(uSource, fragPx / uResolution).rgb);
  float cov = coverage(L);
  ivec2 p = ivec2(mod(floor(fragPx / 2.0), 8.0));
  float thr = uBayer[p.y * 8 + p.x];
  return mix(uBg, uFg, step(thr, cov));
}

vec3 cleanColor(vec2 uv) {
  if (uCmy > 0.001) {
    float o = uCmy * 0.006;
    return vec3(
      texture(uSource, uv + vec2(o, 0.0)).r,
      texture(uSource, uv).g,
      texture(uSource, uv - vec2(o, 0.0)).b
    );
  }
  return texture(uSource, uv).rgb;
}

void main() {
  vec2 fragPx = vUv * uResolution;
  if (uLensMode > 0.5) {
    float d = distance(fragPx, uLens.xy);
    float lf = 1.0 - smoothstep(uLens.z - uLens.w, uLens.z, d);
    if (lf <= 0.001) { frag = vec4(0.0); return; }
    frag = vec4(asciiColor(fragPx), lf);
    return;
  }
  vec3 col = asciiColor(fragPx);
  col = mix(col, ditherColor(fragPx), smoothstep(0.18, 0.46, uProgress));
  col = mix(col, cleanColor(vUv), smoothstep(0.60, 0.92, uProgress));
  frag = vec4(col, 1.0);
}`;

export interface Uniforms {
  uSource: WebGLUniformLocation | null;
  uAtlas: WebGLUniformLocation | null;
  uResolution: WebGLUniformLocation | null;
  uCell: WebGLUniformLocation | null;
  uGlyphCount: WebGLUniformLocation | null;
  uProgress: WebGLUniformLocation | null;
  uLens: WebGLUniformLocation | null;
  uLensMode: WebGLUniformLocation | null;
  uThemeBlack: WebGLUniformLocation | null;
  uFg: WebGLUniformLocation | null;
  uBg: WebGLUniformLocation | null;
  uCmy: WebGLUniformLocation | null;
  uBayer: WebGLUniformLocation | null;
}
