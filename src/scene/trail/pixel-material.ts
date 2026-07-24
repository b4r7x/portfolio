export const vertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const simulationShader = /* glsl */ `
  uniform vec2 uMouse;
  uniform vec2 uDeltaMouse;
  uniform float uMouseMove;
  uniform float uRelaxation;
  uniform float uGridSize;
  uniform float uDistance;

  void main() {
    vec2 uv = gl_FragCoord.xy / resolution.xy;
    vec4 color = texture2D(uGrid, uv);
    float distanceFromMouse = distance(uv, uMouse);
    float influence = 1.0 - smoothstep(
      0.0,
      uDistance / uGridSize,
      distanceFromMouse
    );

    color.rg += uDeltaMouse * influence * uMouseMove;
    color.rg *= mix(0.88, uRelaxation, uMouseMove);
    gl_FragColor = color;
  }
`;

export const displacementShader = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D uGrid;
  uniform vec2 uViewportSize;
  uniform float uDisplacementScale;
  uniform float uShiftScale;
  uniform float uChromaStrength;
  uniform float uTone;
  uniform float uGridResolution;
  uniform float uGridSmoothing;
  varying vec2 vUv;

  vec2 safeUv(vec2 uv) {
    return clamp(uv, vec2(0.001), vec2(0.999));
  }

  vec2 squareUvs(vec2 uv) {
    float viewportAspect = uViewportSize.x / uViewportSize.y;
    vec2 ratio = vec2(
      min(viewportAspect, 1.0),
      min(1.0 / viewportAspect, 1.0)
    );
    return uv * ratio + (1.0 - ratio) * 0.5;
  }

  vec4 sampleDisplacement(vec2 uv) {
    if (uGridSmoothing < 0.5) return texture2D(uGrid, uv);
    vec2 size = vec2(uGridResolution);
    vec2 position = uv * size - 0.5;
    vec2 base = floor(position);
    vec2 blend = fract(position);
    vec2 uv00 = safeUv((base + vec2(0.5, 0.5)) / size);
    vec2 uv10 = safeUv((base + vec2(1.5, 0.5)) / size);
    vec2 uv01 = safeUv((base + vec2(0.5, 1.5)) / size);
    vec2 uv11 = safeUv((base + vec2(1.5, 1.5)) / size);
    vec4 low = mix(texture2D(uGrid, uv00), texture2D(uGrid, uv10), blend.x);
    vec4 high = mix(texture2D(uGrid, uv01), texture2D(uGrid, uv11), blend.x);
    return mix(low, high, blend.y);
  }

  void main() {
    vec4 displacement = sampleDisplacement(squareUvs(vUv));
    vec2 combinedDisplacement = displacement.rg;
    float displacementStrength = clamp(
      length(combinedDisplacement),
      0.0,
      2.0
    );
    vec2 finalUvs = safeUv(
      vUv - combinedDisplacement * uDisplacementScale * 1.65
    );
    vec2 flowShift = combinedDisplacement * uShiftScale * 2.4;
    vec4 spatial = texture2D(tDiffuse, finalUvs);
    vec4 cyanSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 0.25)
    );
    vec4 magentaSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 1.5)
    );
    vec4 yellowSample = texture2D(
      tDiffuse,
      safeUv(finalUvs + flowShift * 2.0)
    );

    float channelHigh = max(
      cyanSample.a,
      max(magentaSample.a, yellowSample.a)
    );
    float channelLow = min(
      cyanSample.a,
      min(magentaSample.a, yellowSample.a)
    );
    float fringe = smoothstep(0.015, 0.18, channelHigh - channelLow)
      * smoothstep(0.08, 0.6, displacementStrength);
    vec3 exclusiveCoverage = max(
      vec3(cyanSample.a, magentaSample.a, yellowSample.a) - channelLow,
      vec3(0.0)
    );
    float coverageTotal = max(
      exclusiveCoverage.r + exclusiveCoverage.g + exclusiveCoverage.b,
      0.0001
    );
    float paperMix = smoothstep(0.45, 0.55, uTone);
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
    float chromaMix = pow(strongFringe, 2.8) * 0.95 * uChromaStrength;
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
    ) * uChromaStrength;
    vec3 prismStraight = prismCenter + chromaDirection * prismScale;
    vec3 outputColor = mix(
      neutralStraight,
      prismStraight,
      chromaMix
    ) * outputAlpha;
    outputColor = clamp(outputColor, vec3(0.0), vec3(outputAlpha));

    gl_FragColor = vec4(outputColor, outputAlpha);
  }
`;
