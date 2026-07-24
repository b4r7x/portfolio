import type { GlyphContourDebugMode } from "../../shared/portfolio-diagnostics";

export const CONTOUR_RADIUS_CSS_PX = 4;
export const CHANNEL_SHIFT_CSS_PX = 1.75;
export const DARK_BASE_STRENGTH = 0.18;
export const DARK_SCROLL_BOOST = 0.28;
export const PAPER_STRENGTH_FACTOR = 1.45;

export const DEBUG_MODE_VALUES = {
  composite: 0,
  bypass: 1,
  mask: 2,
  contour: 3,
} as const satisfies Readonly<Record<GlyphContourDebugMode, number>>;

export const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D uGlyphMask;
  uniform vec2 uTexelSize;
  uniform float uContourRadiusPx;
  uniform float uChannelShiftPx;
  uniform float uStrength;
  uniform float uTone;
  uniform float uEnergy;
  uniform float uDirection;
  uniform float uDebugMode;

  varying vec2 vUv;

  const float MASK_EPSILON = 0.00392156862745;

  vec2 safeUv(vec2 uv) {
    return clamp(uv, vec2(0.001), vec2(0.999));
  }

  float glyphAlpha(vec2 uv) {
    return texture2D(uGlyphMask, safeUv(uv)).a;
  }

  vec4 geometrySample(vec2 uv) {
    return texture2D(tDiffuse, safeUv(uv));
  }

  vec3 straightColor(vec4 sampleColor) {
    return clamp(
      sampleColor.rgb / max(sampleColor.a, MASK_EPSILON),
      vec3(0.0),
      vec3(1.0)
    );
  }

  void trackMask(
    vec2 offset,
    inout float sampledAlpha,
    inout vec2 winningOffset
  ) {
    float alpha = glyphAlpha(vUv + offset * uTexelSize);
    if (alpha > sampledAlpha) {
      sampledAlpha = alpha;
      winningOffset = offset;
    }
  }

  void main() {
    vec4 source = texture2D(tDiffuse, vUv);
    float centerAlpha = glyphAlpha(vUv);
    float sampledAlpha = centerAlpha;
    vec2 winningOffset = vec2(0.0);
    float paperMix = smoothstep(0.45, 0.55, uTone);
    float contourRadius = uContourRadiusPx * mix(1.0, 1.25, paperMix);
    float halfRadius = contourRadius * 0.5;
    float fullRadius = contourRadius;

    trackMask(vec2(1.0, 0.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, 0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, 1.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, 0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-1.0, 0.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, -0.70710678) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, -1.0) * halfRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, -0.70710678) * halfRadius, sampledAlpha, winningOffset);

    trackMask(vec2(1.0, 0.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.92387953, 0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, 0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.38268343, 0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, 1.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.38268343, 0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, 0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.92387953, 0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-1.0, 0.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.92387953, -0.38268343) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.70710678, -0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(-0.38268343, -0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.0, -1.0) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.38268343, -0.92387953) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.70710678, -0.70710678) * fullRadius, sampledAlpha, winningOffset);
    trackMask(vec2(0.92387953, -0.38268343) * fullRadius, sampledAlpha, winningOffset);

    float glyphCoreCoverage = smoothstep(MASK_EPSILON, 0.26, centerAlpha);
    float dilatedCoverage = smoothstep(MASK_EPSILON, 0.26, sampledAlpha);
    float contour = dilatedCoverage * (1.0 - glyphCoreCoverage);
    float support = step(MASK_EPSILON, contour);

    if (uDebugMode > 1.5 && uDebugMode < 2.5) {
      gl_FragColor = vec4(vec3(centerAlpha), centerAlpha);
      return;
    }
    if (uDebugMode > 2.5) {
      gl_FragColor = vec4(vec3(support), support);
      return;
    }
    if (uDebugMode > 0.5 || support < 0.5 || source.a <= MASK_EPSILON) {
      gl_FragColor = source;
      return;
    }

    vec2 normal = normalize(winningOffset + vec2(0.0001));
    float direction = uDirection == 0.0 ? 1.0 : uDirection;
    vec2 tangent = vec2(-normal.y, normal.x) * direction;
    float energy = clamp(uEnergy, 0.0, 1.0);
    float energyFocus = smoothstep(0.012, 0.1, energy);
    vec2 shift = uTexelSize
      * uChannelShiftPx
      * mix(0.8, 2.35, energyFocus);
    vec2 cyanDirection = normal;
    vec2 magentaDirection = -normal * 0.5 + tangent * 0.8660254;
    vec2 yellowDirection = -normal * 0.5 - tangent * 0.8660254;
    vec4 cyanSample = geometrySample(vUv + cyanDirection * shift);
    vec4 magentaSample = geometrySample(vUv + magentaDirection * shift);
    vec4 yellowSample = geometrySample(vUv + yellowDirection * shift);
    float cyanAlpha = cyanSample.a;
    float magentaAlpha = magentaSample.a;
    float yellowAlpha = yellowSample.a;
    float channelLow = min(cyanAlpha, min(magentaAlpha, yellowAlpha));
    float channelHigh = max(cyanAlpha, max(magentaAlpha, yellowAlpha));
    vec3 exclusiveCoverage = max(
      vec3(cyanAlpha, magentaAlpha, yellowAlpha) - channelLow,
      vec3(0.0)
    );
    float coverageTotal = max(
      exclusiveCoverage.r + exclusiveCoverage.g + exclusiveCoverage.b,
      0.0001
    );
    vec3 cyanInk = mix(
      vec3(0.0, 0.78, 0.86),
      vec3(0.0, 0.498, 0.549),
      paperMix
    );
    vec3 magentaInk = mix(
      vec3(0.94, 0.0, 0.58),
      vec3(0.663, 0.0, 0.345),
      paperMix
    );
    vec3 yellowInk = mix(
      vec3(1.0, 0.78, 0.0),
      vec3(0.561, 0.424, 0.0),
      paperMix
    );
    vec3 refractedStraight = (
      mix(straightColor(cyanSample), cyanInk, 0.96)
        * exclusiveCoverage.r
      + mix(straightColor(magentaSample), magentaInk, 0.96)
        * exclusiveCoverage.g
      + mix(straightColor(yellowSample), yellowInk, 0.96)
        * exclusiveCoverage.b
    ) / coverageTotal;
    vec3 sourceStraight = clamp(source.rgb / source.a, 0.0, 1.0);
    float geometryFringe = smoothstep(0.008, 0.18, channelHigh - channelLow);
    float contourPeak = smoothstep(0.06, 0.6, contour);
    float concentratedPeak = pow(geometryFringe * contourPeak, 0.9);
    float energyCompensation = mix(
      4.3,
      2.17,
      smoothstep(0.08, 1.0, energy)
    );
    float chromaMix = clamp(
      concentratedPeak
        * uStrength
        * mix(0.36, energyCompensation, energyFocus),
      0.0,
      1.0
    );
    vec3 outputStraight = mix(sourceStraight, refractedStraight, chromaMix);
    gl_FragColor = vec4(outputStraight * source.a, source.a);
  }
`;
