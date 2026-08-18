import { LANE_MIN, LANE_SPAN, RETURN_MAX, RETURN_SPAN } from "../machines/wire-scales";

const ATLAS_COLUMNS = 8;
const ATLAS_ROWS = 8;

const shaderHelpers = /* glsl */ `
  uniform highp sampler2DArray uTargets;
  uniform int uFromLayer;
  uniform int uToLayer;
  uniform float uMorph;
  uniform float uFlow;

  vec3 hashDirection(vec2 lookup) {
    vec3 value = vec3(
      sin(dot(lookup, vec2(127.1, 311.7))),
      sin(dot(lookup, vec2(269.5, 183.3))),
      sin(dot(lookup, vec2(419.2, 371.9)))
    );
    return normalize(value + vec3(0.001));
  }

  float delayedMorph(float delay) {
    float value = clamp((uMorph - delay * 0.14) / 0.86, 0.0, 1.0);
    return value * value * (3.0 - 2.0 * value);
  }

  // w channel: flow * 1000 + shadeNinths * 100 + sizeTwentieths.
  vec3 decodeAux(float packed) {
    float flowMode = floor(packed / 1000.0);
    float rest = packed - flowMode * 1000.0;
    float shadeQ = floor(rest / 100.0);
    return vec3(flowMode, shadeQ / 9.0, (rest - shadeQ * 100.0) * 0.05);
  }

  // Machine drift: lane tokens stream, rejected tokens ride the return
  // rail backwards, aperture rings swirl toward the core. Applied per
  // layer so the flags never blend across states.
  vec3 applyMachineFlow(vec3 position, float flowMode) {
    if (flowMode < 0.5) return position;
    if (flowMode < 1.5) {
      position.x = mod(
        position.x - ${LANE_MIN.toFixed(2)} + uFlow * 0.62,
        ${LANE_SPAN.toFixed(2)}
      ) + ${LANE_MIN.toFixed(2)};
      return position;
    }
    if (flowMode < 2.5) {
      position.x = ${RETURN_MAX.toFixed(2)} - mod(
        ${RETURN_MAX.toFixed(2)} - position.x + uFlow * 0.5,
        ${RETURN_SPAN.toFixed(2)}
      );
      return position;
    }
    float radius = max(length(position.xy), 0.45);
    float angle = uFlow * 0.16 / radius;
    float ca = cos(angle);
    float sa = sin(angle);
    position.xy = mat2(ca, -sa, sa, ca) * position.xy;
    return position;
  }

  vec3 morphPosition(int sampleIndex, int rowIndex, float delay, out vec2 aux) {
    vec4 fromData = texelFetch(uTargets, ivec3(sampleIndex, rowIndex, uFromLayer), 0);
    vec4 toData = texelFetch(uTargets, ivec3(sampleIndex, rowIndex, uToLayer), 0);
    vec3 fromAux = decodeAux(fromData.w);
    vec3 toAux = decodeAux(toData.w);
    vec3 fromPosition = applyMachineFlow(fromData.xyz, fromAux.x);
    vec3 toPosition = applyMachineFlow(toData.xyz, toAux.x);
    float mixValue = delayedMorph(delay);
    vec3 position = mix(fromPosition, toPosition, mixValue);
    float travel = min(distance(fromPosition, toPosition), 2.4);
    float strandIndex = floor(float(rowIndex) * 0.5);
    position += hashDirection(vec2(strandIndex, 17.0))
      * sin(mixValue * 3.14159265)
      * travel
      * 0.045;
    aux = mix(fromAux.yz, toAux.yz, mixValue);
    return position;
  }

`;

const fragmentMaterialHelpers = /* glsl */ `
  uniform float uMaterialOpacity;
`;

const legacyRibbonVertexShader = /* glsl */ `
  precision highp float;
  precision highp sampler2DArray;

  in float aSample;
  in float aRow;
  in float aDelay;
  in float aRank;
  out vec3 vViewPosition;
  out float vRank;
  out vec2 vThreadUv;
  ${shaderHelpers}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int rowIndex = int(aRow + 0.5);
    vec2 machineAux;
    vec3 objectPosition = morphPosition(sampleIndex, rowIndex, aDelay, machineAux);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = clipPosition;
    vViewPosition = viewPosition.xyz;
    vRank = aRank;
    vThreadUv = vec2(aSample * 0.03125, aRow * 0.071);
  }
`;

// A line between two mid-travel or hash-scattered samples reads as viewport
// scribble, not structure. Each wire vertex knows both segment ends (partner
// attributes), fades the line as its screen length grows, and collapses it to
// an off-screen degenerate past the cap — legit ribbon segments stay well
// under 0.07 NDC, travel scrambles run to 2.0.
const legacyWireVertexShader = /* glsl */ `
  precision highp float;
  precision highp sampler2DArray;

  in float aSample;
  in float aRow;
  in float aDelay;
  in float aRank;
  in float aPartnerSample;
  in float aPartnerRow;
  in float aPartnerDelay;
  out float vRank;
  out float vSegFade;
  ${shaderHelpers}

  void main() {
    vec2 selfAux;
    vec2 partnerAux;
    vec3 selfPosition = morphPosition(int(aSample + 0.5), int(aRow + 0.5), aDelay, selfAux);
    vec3 partnerPosition = morphPosition(
      int(aPartnerSample + 0.5),
      int(aPartnerRow + 0.5),
      aPartnerDelay,
      partnerAux
    );
    vec4 selfClip = projectionMatrix * (modelViewMatrix * vec4(selfPosition, 1.0));
    vec4 partnerClip = projectionMatrix * (modelViewMatrix * vec4(partnerPosition, 1.0));
    vec2 selfNdc = selfClip.xy / max(abs(selfClip.w), 0.0001);
    vec2 partnerNdc = partnerClip.xy / max(abs(partnerClip.w), 0.0001);
    float screenLength = distance(selfNdc, partnerNdc);
    vSegFade = 1.0 - smoothstep(0.07, 0.12, screenLength);
    gl_Position = screenLength > 0.12 ? vec4(2.0, 2.0, 2.0, 1.0) : selfClip;
    vRank = aRank;
  }
`;

const legacySurfaceFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uSurface;
  uniform float uForeground;
  uniform float uDissolve;
  in vec3 vViewPosition;
  in float vRank;
  in vec2 vThreadUv;
  out vec4 outputColor;
  ${fragmentMaterialHelpers}

  void main() {
    if (vRank > uSurface || vRank < uDissolve) discard;
    vec3 normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    if (!gl_FrontFacing) normal *= -1.0;
    float diffuse = 0.34 + abs(dot(normal, normalize(vec3(0.38, 0.72, 0.58)))) * 0.66;
    float ribs = 0.86 + sin(vThreadUv.x * 2.2 + vThreadUv.y) * 0.14;
    outputColor = vec4(vec3(uForeground), diffuse * ribs * uMaterialOpacity);
  }
`;

const legacyWireFragmentShader = /* glsl */ `
  precision highp float;
  uniform float uWire;
  uniform float uForeground;
  uniform float uDissolve;
  in float vRank;
  in float vSegFade;
  out vec4 outputColor;
  ${fragmentMaterialHelpers}

  void main() {
    if (vRank > uWire || vRank < uDissolve || vSegFade < 0.03) discard;
    outputColor = vec4(vec3(uForeground), 0.78 * vSegFade * uMaterialOpacity);
  }
`;

const legacyPointVertexShader = /* glsl */ `
  precision highp float;
  precision highp sampler2DArray;

  uniform float uPointSize;
  uniform float uPointScatter;
  uniform highp sampler2DArray uGlyphTargets;
  in float aSample;
  in float aStrand;
  in float aDelay;
  in float aRank;
  in float aScale;
  out float vRank;
  out float vShade;
  out float vGlyphFrom;
  out float vGlyphTo;
  out float vGlyphMix;
  ${shaderHelpers}

  void main() {
    int sampleIndex = int(aSample + 0.5);
    int strandIndex = int(aStrand + 0.5);
    vec2 machineAux;
    vec2 edgeAux;
    vec3 left = morphPosition(sampleIndex, strandIndex * 2, aDelay, machineAux);
    vec3 right = morphPosition(sampleIndex, strandIndex * 2 + 1, aDelay, edgeAux);
    vec3 objectPosition = (left + right) * 0.5;
    objectPosition += hashDirection(vec2(float(strandIndex), 29.0))
      * uPointScatter
      * (0.72 + sin(float(sampleIndex) * 0.19) * 0.28);
    vec4 viewPosition = modelViewMatrix * vec4(objectPosition, 1.0);
    vec4 clipPosition = projectionMatrix * viewPosition;
    gl_Position = clipPosition;
    gl_PointSize = uPointSize
      * aScale
      * machineAux.y
      * clamp(8.2 / max(-viewPosition.z, 0.1), 0.6, 1.7);
    vRank = aRank;
    vShade = machineAux.x;
    vGlyphFrom = texelFetch(
      uGlyphTargets,
      ivec3(sampleIndex, strandIndex, uFromLayer),
      0
    ).r * 255.0;
    vGlyphTo = texelFetch(
      uGlyphTargets,
      ivec3(sampleIndex, strandIndex, uToLayer),
      0
    ).r * 255.0;
    // Sharpened reveal: past 0.65 the glyph IS its final character. The plain
    // morph value left labels as a double-exposed mush of both alphabets all
    // the way to rest ("HANDO F-READINESS&" in the jury frames) — snapping the
    // character while the position finishes travelling keeps strings clean.
    vGlyphMix = smoothstep(0.35, 0.65, delayedMorph(aDelay));
  }
`;

const legacyPointFragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas;
  uniform float uPoints;
  uniform float uGlyphs;
  uniform float uCircleSpread;
  uniform float uForeground;
  uniform float uDissolve;
  in float vRank;
  in float vShade;
  in float vGlyphFrom;
  in float vGlyphTo;
  in float vGlyphMix;
  out vec4 outputColor;
  ${fragmentMaterialHelpers}

  float glyphAlpha(float index, vec2 pointUv) {
    float column = mod(index, ${ATLAS_COLUMNS.toFixed(1)});
    float row = floor(index / ${ATLAS_COLUMNS.toFixed(1)});
    vec2 atlasUv = (vec2(column, row) + pointUv) / vec2(
      ${ATLAS_COLUMNS.toFixed(1)},
      ${ATLAS_ROWS.toFixed(1)}
    );
    return texture(uAtlas, atlasUv).a;
  }

  void main() {
    if (vRank > uPoints || vRank < uDissolve) discard;
    vec2 pointUv = vec2(gl_PointCoord.x, gl_PointCoord.y);
    // The MARK is sized inside the sprite, never by gl_PointSize (2026-08-17):
    // a glyph sprite has to stay large enough to read its character, while the
    // circle sprite only has to read as one dot among many. Scaling the sprite
    // would move both together; scaling the disc's radii moves only the dot,
    // so the two marks can carry different sizes off one point cloud.
    // uCircleSpread is 1 everywhere the object is drawn at full footprint.
    float circle = 1.0 - smoothstep(
      0.28 * uCircleSpread,
      0.5 * uCircleSpread,
      length(pointUv - 0.5)
    );
    float glyph = mix(
      glyphAlpha(vGlyphFrom, pointUv),
      glyphAlpha(vGlyphTo, pointUv),
      vGlyphMix
    );
    float alpha = mix(circle, glyph, uGlyphs) * vShade;
    if (alpha < 0.06) discard;
    outputColor = vec4(vec3(uForeground), alpha * 0.96 * uMaterialOpacity);
  }
`;


export const THREAD_SHADER_SOURCES: Readonly<{
  ribbonVertex: string;
  wireVertex: string;
  surfaceFragment: string;
  wireFragment: string;
  pointVertex: string;
  pointFragment: string;
}> = {
  ribbonVertex: legacyRibbonVertexShader,
  wireVertex: legacyWireVertexShader,
  surfaceFragment: legacySurfaceFragmentShader,
  wireFragment: legacyWireFragmentShader,
  pointVertex: legacyPointVertexShader,
  pointFragment: legacyPointFragmentShader,
};
