export const plane = /* glsl */ `#version 300 es
precision highp float;
out vec2 vUv;
void main(){
  vUv=vec2(float(gl_VertexID%2)*2.,float(gl_VertexID/2)*2.);
  gl_Position=vec4(2.*vUv-1.,0.,1.);
}
`;

export const flow = /* glsl */ `#version 300 es
precision highp float;
out vec4 result;
uniform highp sampler2D uGrid;
uniform vec2 resolution;

uniform vec2 uMouse;
uniform vec2 uDeltaMouse;
uniform float uMouseMove;
uniform float uRelaxation;
uniform float uGridSize;
uniform float uDistance;

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec4 color = texture(uGrid, uv);
  float distanceFromMouse = distance(uv, uMouse);
  float influence = 1.0 - smoothstep(
    0.0,
    uDistance / uGridSize,
    distanceFromMouse
  );

  color.rg += uDeltaMouse * influence * uMouseMove;
  color.rg *= mix(0.88, uRelaxation, uMouseMove);
  result = color;
}
`;

export const separation = /* glsl */ `#version 300 es
precision highp float;
out vec4 result;

uniform vec2 uReach;
uniform vec3 uInkCol;
uniform vec3 uBase;
float chromaMix;

uniform sampler2D tDiffuse;
uniform sampler2D uGrid;
// The viewport's width and height over the grid's square.
uniform vec2 uGridScale;
// uv per grid unit, from px over the viewport's width and height.
uniform vec2 uDisplacementScale;
uniform vec2 uShiftScale;
// Ink coverage and paper colour each depend on the theme.
uniform float uChroma;
in vec2 vUv;

vec2 safeUv(vec2 uv) {
  return clamp(uv, vec2(0.001), vec2(0.999));
}

// The grid's square is laid from the viewport's top-left corner, so a
// viewport that changes height (a phone's URL bar) moves no tile.
vec2 gridUvs(vec2 uv) {
  return vec2(uv.x, 1.0 - uv.y) * uGridScale;
}

// Limit the split to changes in coverage near an edge. On a solid face
// sampling across multiple planes would otherwise tint the whole surface.
float edge(vec2 uv, float here) {
  vec4 stepped = abs(vec4(
    texture(tDiffuse, uv + vec2(uReach.x, 0.0)).a,
    texture(tDiffuse, uv - vec2(uReach.x, 0.0)).a,
    texture(tDiffuse, uv + vec2(0.0, uReach.y)).a,
    texture(tDiffuse, uv - vec2(0.0, uReach.y)).a
  ) - here);
  return max(max(stepped.x, stepped.y), max(stepped.z, stepped.w));
}

void split() {
  // The grid is nearest-filtered: every cell moves as one hard tile.
  vec2 combinedDisplacement = texture(uGrid, gridUvs(vUv)).rg;
  float displacementStrength = clamp(
    length(combinedDisplacement),
    0.0,
    2.0
  );
  vec2 finalUvs = safeUv(vUv - combinedDisplacement * uDisplacementScale);
  vec2 flowShift = combinedDisplacement * uShiftScale;
  vec4 spatial = texture(tDiffuse, finalUvs);
  vec4 cyanSample = texture(tDiffuse, safeUv(finalUvs + flowShift * 0.25));
  vec4 magentaSample = texture(tDiffuse, safeUv(finalUvs + flowShift * 1.5));
  vec4 yellowSample = texture(tDiffuse, safeUv(finalUvs + flowShift * 2.0));

  float channelHigh = max(
    cyanSample.a,
    max(magentaSample.a, yellowSample.a)
  );
  float channelLow = min(
    cyanSample.a,
    min(magentaSample.a, yellowSample.a)
  );
  float fringe = smoothstep(0.015, 0.18,
    min(channelHigh - channelLow, displacementStrength > 1.05 ? edge(finalUvs, spatial.a) : 0.0))
    * smoothstep(0.08, 0.6, displacementStrength);
  vec3 exclusiveCoverage = max(
    vec3(cyanSample.a, magentaSample.a, yellowSample.a) - channelLow,
    vec3(0.0)
  );
  float coverageTotal = max(
    exclusiveCoverage.r + exclusiveCoverage.g + exclusiveCoverage.b,
    0.0001
  );
  vec3 cyanInk = vec3(0.0, 0.78, 0.86);
  vec3 magentaInk = vec3(0.94, 0.0, 0.58);
  vec3 yellowInk = vec3(1.0, 0.78, 0.0);
  vec3 spectralStraight = (
    cyanInk * exclusiveCoverage.r
    + magentaInk * exclusiveCoverage.g
    + yellowInk * exclusiveCoverage.b
  ) / coverageTotal;
  float strongFringe = fringe * smoothstep(
    1.05,
    1.55,
    displacementStrength
  );
  chromaMix = pow(strongFringe, 2.8) * 0.95 * uChroma;
  float outputAlpha = spatial.a;
  vec3 neutralStraight = clamp(
    spatial.rgb / max(outputAlpha, 0.0001),
    vec3(0.0),
    vec3(1.0)
  );
  float neutralLuminance = dot(
    neutralStraight,
    vec3(0.2126, 0.7152, 0.0722)
  );
  float spectralLuminance = dot(
    spectralStraight,
    vec3(0.2126, 0.7152, 0.0722)
  );
  vec3 spectralChroma = spectralStraight - vec3(spectralLuminance);
  float chromaMagnitude = max(
    abs(spectralChroma.r),
    max(abs(spectralChroma.g), abs(spectralChroma.b))
  );
  vec3 chromaDirection = spectralChroma / max(chromaMagnitude, 0.0001);
  vec3 prismCenter = vec3(min(neutralLuminance, 0.9));
  vec3 positiveRoom = (1.0 - prismCenter) / max(chromaDirection, vec3(0.0001));
  vec3 negativeRoom = prismCenter / max(-chromaDirection, vec3(0.0001));
  vec3 channelRoom = mix(
    negativeRoom,
    positiveRoom,
    step(vec3(0.0), chromaDirection)
  );
  float prismScale = max(
    0.0,
    min(0.28, min(channelRoom.r, min(channelRoom.g, channelRoom.b)))
  ) * uChroma;
  vec3 prismStraight = prismCenter + chromaDirection * prismScale;
  vec3 outputColor = mix(
    neutralStraight,
    prismStraight,
    chromaMix
  ) * outputAlpha;
  outputColor = clamp(outputColor, vec3(0.0), vec3(outputAlpha));

  result = vec4(outputColor, outputAlpha);
}

void main() {
  split();
  // Composite only the coloured fringe against the paper. Keep the
  // untouched premultiplied samples at their original precision.
  vec3 m = result.rgb / max(uInkCol, vec3(0.02));
  vec3 col = mix(uBase, uInkCol, m);
  vec3 over = max((uBase - col) / max(uBase, vec3(0.001)), (col - uBase) / max(1.0 - uBase, vec3(0.001)));
  float alpha = clamp(max(over.r, max(over.g, over.b)), 0.0, 1.0);
  result = mix(result, vec4(clamp(col - uBase * (1.0 - alpha), 0.0, alpha), alpha), smoothstep(0.0, 0.08, chromaMix));
}
`;
