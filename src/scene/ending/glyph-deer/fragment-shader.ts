export const fragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uCell;
  uniform float uPaper;
  uniform float uPrism;
  uniform float uPulse;
  uniform float uStormOn;
  uniform float uSplitX;
  uniform float uEndPulse;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFringe;
  varying float vFade;
  varying float vLock;
  varying float vEndBright;
  varying float vEndBurst;

  void main() {
    // The press impression: a glyph flares bright as the print-head locks it
    // (vLock, a ridge travelling across the specimen) and the whole specimen
    // flares once at the registration pulse. Both storm-gated (vLock carries
    // uStormOn; uPulse gets it here), so mobile/reduced motion never see it.
    float impression = max(vLock, uPulse * uStormOn);
    // Registration split while a glyph is airborne during the disintegration,
    // across the whole deer at the registration pulse, or as wet CMY misregister
    // riding the lock wavefront and snapping to mono. uPrism gates the whole
    // effect off outside interactive mode: no CMY/RGB interaction on mobile,
    // coarse pointer, or reduced motion.
    // The ending's CMY snap rides the arriving travelers only (vEndBurst), a
    // restrained bell in time (uEndPulse). Folded in before the uPrism gate so
    // mobile / coarse pointer / reduced motion never see the chroma.
    float fringe = max(max(vFringe, uPulse), max(vLock * 0.7, uEndPulse * vEndBurst)) * uPrism;

    vec2 guv = (vCell + vUv) * uCell;
    // The center tap is always needed: it drives the glyph discard threshold.
    float gm = texture2D(uAtlas, guv).r;
    float gc = gm;
    float gy = gm;
    float glyph = gm;
    // Chroma misregister only exists in interactive mode (uPrism > 0). Outside
    // it fringe is 0, so the offset taps collapse onto the center texel and the
    // CMY plate blends at zero weight — skip both offset reads and the plate.
    if (uPrism > 0.0) {
      vec2 off = vec2(uCell * 0.05 * fringe, 0.0);
      gc = texture2D(uAtlas, guv - off).r;
      gy = texture2D(uAtlas, guv + off).r;
      glyph = max(gm, max(gc, gy) * fringe);
    }

    // Only pixels inside the character survive — the quad body never shows.
    // A falling glyph erodes by raising the threshold before it shrinks out.
    if (glyph < mix(0.32, 0.9, vFade)) discard;

    // The hero split line: every fragment left of uSplitX (framebuffer px)
    // sits over the paper panel and must set in dark ink, whatever the global
    // section tone says. uSplitX = 0 disables the split outside the hero.
    float paper = max(uPaper, 1.0 - step(uSplitX, gl_FragCoord.x));

    // Dark scene: light type. Paper scene: dark ink. The per-glyph lambert
    // baked into aShade keeps the flat cloud reading as a volume.
    vec3 ink = mix(vec3(0.55 + 0.45 * vShade), vec3(0.26 - 0.15 * vShade), paper);

    if (uPrism > 0.0) {
      // Three colour-separated plates: neutral where the taps agree, tinted
      // with the production CMY inks where they disagree at glyph edges. The
      // dark theme lifts plate luminance so the inks still read on black.
      float lift = mix(1.4, 1.0, paper);
      vec3 cyanInk = vec3(0.0, 0.498, 0.549) * lift;
      vec3 magentaInk = vec3(0.663, 0.0, 0.345) * lift;
      vec3 yellowInk = vec3(0.561, 0.424, 0.0) * lift;
      float low = min(gc, min(gm, gy));
      float high = max(gc, max(gm, gy));
      vec3 exclusive = max(vec3(gc, gm, gy) - low, 0.0);
      float total = max(exclusive.r + exclusive.g + exclusive.b, 1e-4);
      vec3 plate =
        (cyanInk * exclusive.r + magentaInk * exclusive.g + yellowInk * exclusive.b)
        / total;
      float split = clamp(fringe * 0.65, 0.0, 1.0) * (high - low);
      ink = mix(ink, plate, split);
    }

    // Press impression: the locking wavefront pushes ink to its saturated
    // extreme (hot white on the dark stage, dense black on paper) then releases,
    // so the specimen reads as struck by the plate, not merely faded in.
    ink = mix(ink, mix(vec3(1.0), vec3(0.04), paper), clamp(impression, 0.0, 1.0) * 0.5);

    // Ending diff: additions ignite brighter, deletions dim as they are struck
    // out. vEndBright is exactly 1.0 until the wolf morph engages, so the
    // resting deer is untouched.
    ink *= vEndBright;

    gl_FragColor = vec4(ink, 1.0);
  }
`;
