import {
  Box3,
  CanvasTexture,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  NoColorSpace,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  type BufferGeometry,
} from "three";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

const ATLAS_GRID = 8;
const ATLAS_CELL = 96;
const ATLAS_CHARS = "+-=/|\\:;#<>[]{}~^*·×01";
const ATLAS_FONT_LOAD = '700 72px "Fragment Mono"';

// The deer is typeset: a few thousand flat character quads sampled over the
// GLB surface, normalized to height 1.0. Three size classes give the texture
// typographic rhythm — sparse large anchors over a body of small glyphs.
const GLYPH_COUNT = 3000;

export type GlyphBlockDeerState = {
  time: number;
  intro: number;
  scatter: number;
  morph: number;
  morphOn: number;
  morphMatrix: Matrix4;
  morphFade: number;
  paper: number;
  prism: number;
  splitX: number;
};

// The organism's strand centerlines for the state the metamorphosis lands
// on, in organism-local space (ThreadOrganism.strandCenters). RGBA float,
// laid out samples × strands.
export type StrandTargets = {
  readonly data: Float32Array;
  readonly strands: number;
  readonly samples: number;
};

export type GlyphBlockDeer = {
  readonly root: Group;
  update(state: GlyphBlockDeerState): void;
  dispose(): void;
};

// Deterministic PRNG so the glyph cloud (fly-in directions, seeds, cells,
// shades, sizes, release order) is identical on every load.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const vertexShader = /* glsl */ `
  attribute vec2 aCell;
  attribute float aShade;
  attribute vec3 aDir;
  attribute float aSeed;
  attribute float aFall;

  uniform float uTime;
  uniform float uIntro;
  uniform float uScatter;
  uniform float uMorph;
  uniform float uMorphOn;
  uniform sampler2D uMorphTargets;
  uniform vec2 uMorphGrid;
  uniform mat4 uMorphMatrix;
  uniform float uMorphFade;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFringe;
  varying float vFade;

  void main() {
    vUv = uv;
    vShade = aShade;

    // Staggered assembly: each glyph flies in from a scattered cloud, delayed
    // by its own seed.
    float k = smoothstep(aSeed * 0.55, aSeed * 0.55 + 0.42, uIntro);

    // Scroll release: low glyphs let go first, so the deer erodes from the
    // legs upward and the antler contour is the last thing holding shape.
    // Everything below is a pure function of the uniforms, so scrubbing back
    // reassembles exactly.
    float r = smoothstep(aFall * 0.55, aFall * 0.55 + 0.3, uScatter);

    // Metamorphosis progress: the thread organism materializes slightly
    // ahead of uMorph, so a released glyph leaves the fall and streams
    // toward strands that are already visibly rising. The release gate
    // keeps a fresh detachment tumbling before the current catches it;
    // uMorphOn = 0 keeps the plain fall on mobile and reduced motion.
    float m = uMorph * smoothstep(0.1, 0.85, r) * uMorphOn;
    // A glyph joining the organism settles: flicker, spin and swirl die down
    // and it re-solidifies as one thread of the ribbon before dissolving.
    float settle = smoothstep(0.45, 0.8, m);
    // Survivors: a small fraction of the deer stays woven into the ribbon
    // past the handoff, riding its strands, and only fades once the scroll
    // moves on (uMorphFade) — the two systems share the same characters.
    float survivor = step(fract(aSeed * 7.77), 0.08);

    // Decode flicker: a glyph that has not landed, or has detached, cycles
    // through atlas cells; a settled one shows its final character.
    float unsettled = max(1.0 - step(0.97, k), step(0.02, r) * (1.0 - settle));
    float idx = floor(uTime * (7.0 + aSeed * 9.0) + aSeed * 64.0);
    vec2 noiseCell = vec2(
      mod(idx, ${ATLAS_GRID}.0),
      mod(floor(idx / ${ATLAS_GRID}.0), ${ATLAS_GRID}.0)
    );
    vCell = mix(aCell, noiseCell, unsettled);

    // Spin on the way in and while falling.
    float angle = (1.0 - k) * (aSeed - 0.5) * 6.0
      + r * (aSeed - 0.5) * 14.0 * (1.0 - 0.85 * settle);
    float ca = cos(angle);
    float sa = sin(angle);
    vec3 p = position;
    p.xy = mat2(ca, -sa, sa, ca) * p.xy;

    // Without the morph a glyph shrinks out late in its fall; with it the
    // glyph survives the whole transit, condenses toward thread-dash scale
    // as it settles, and shrinks out only at the very end of the segment
    // (keyed on uScatter, not m, so landed characters rest on the ribbon
    // instead of vanishing the moment they arrive). Survivors skip that and
    // shrink with their own late fade.
    float shrink = mix(
      1.0 - smoothstep(0.55, 1.0, r),
      (1.0 - 0.4 * settle)
        * (1.0 - smoothstep(0.86, 0.99, uScatter) * (1.0 - survivor))
        * (1.0 - uMorphFade * survivor),
      uMorphOn
    );
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 corner = (instanceMatrix * vec4(p * k * shrink, 1.0)).xyz - center;
    vec3 pos = center + aDir * (1.0 - k) * (0.5 + aSeed * 0.9);

    // Fall: gravity pull plus one shared wind direction with a light sway, so
    // the collapse reads as rain, not an explosion. The morph path saturates
    // the drop above the viewport floor and leans the wind toward the
    // organism, so shed characters drift in-frame until the current takes
    // them instead of raining out of the page.
    float drop = r * r;
    float budget = max(center.y + 0.88, 0.0);
    pos.y -= mix(
      drop * (0.9 + aSeed * 0.9),
      budget * (0.78 + 0.2 * aSeed) * (1.0 - exp(-2.6 * drop)),
      uMorphOn
    );
    pos.x += mix(drop * (0.2 + 0.28 * aSeed), -drop * (0.1 + 0.2 * aSeed), uMorphOn)
      + sin(r * 5.5 + aSeed * 37.0) * 0.05 * r;
    pos.z += sin(aSeed * 51.0 + r * 3.0) * 0.1 * r;

    // True targets: every glyph owns a slot on one of the organism's REAL
    // strands. uMorphTargets holds the about-state centerlines in organism
    // space and uMorphMatrix re-expresses them in deer space every frame,
    // so arrivals lie exactly on the ribbon's path as it materializes.
    // Survivors keep sliding gently along their strand after landing.
    float strandRow = floor(fract(aSeed * 17.3) * uMorphGrid.y);
    float slide = survivor * settle * sin(uTime * 0.4 + aSeed * 47.0) * 0.03;
    float tSlot = clamp(fract(aSeed * 61.7) + slide, 0.0, 1.0);
    float tScaled = tSlot * (uMorphGrid.x - 1.0);
    float tBase = floor(tScaled);
    float rowV = (strandRow + 0.5) / uMorphGrid.y;
    vec3 pA = texture2D(uMorphTargets, vec2((tBase + 0.5) / uMorphGrid.x, rowV)).xyz;
    vec3 pB = texture2D(
      uMorphTargets,
      vec2((min(tBase + 1.0, uMorphGrid.x - 1.0) + 0.5) / uMorphGrid.x, rowV)
    ).xyz;
    vec3 loom = (uMorphMatrix * vec4(mix(pA, pB, tScaled - tBase), 1.0)).xyz;
    // Ease into the attractor with a swirling arc that peaks mid-transit and
    // dies as the glyph settles, so the stream reads as a current that lays
    // the characters down on their strands instead of smearing them.
    float seek = m * m * (3.0 - 2.0 * m);
    float transit = m * (1.0 - m) * 4.0 * (1.0 - settle);
    pos = mix(pos, loom, seek);
    pos.x += sin(m * 6.28 + aSeed * 40.0) * 0.08 * transit;
    pos.y += cos(m * 5.19 + aSeed * 29.0) * 0.06 * transit + 0.12 * transit;

    // Idle float.
    pos.x += sin(uTime * 0.8 + aSeed * 41.0) * 0.004;
    pos.y += cos(uTime * 0.66 + aSeed * 33.0) * 0.004;

    // Fall mode erodes a glyph away mid-air; morph mode tatters it in
    // transit, restores it as it settles on the ribbon, and lets it REST
    // there: the dissolve is keyed on uScatter (not m), staggered through
    // the last fifth of the segment, so landed characters stay lying on the
    // strands while the organism densifies around them — a handover of
    // density, not an empty fade. Survivors ignore it and fade only with
    // uMorphFade once the scroll moves past the handoff.
    vFade = mix(
      smoothstep(0.5, 0.95, r),
      max(
        mix(
          smoothstep(0.8 + 0.16 * fract(aSeed * 29.3), 0.985, uScatter),
          uMorphFade,
          survivor
        ),
        0.35 * smoothstep(0.25, 0.7, r) * (1.0 - settle)
      ),
      uMorphOn
    );
    // The prism is a detachment pulse: chroma flares as a glyph lets go and
    // dies mid-fall, so the long transit stays monochrome. At rest the deer
    // is pure monochrome too.
    vFringe = smoothstep(0.04, 0.25, r) * (1.0 - smoothstep(0.45, 0.8, r));
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos + corner, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uCell;
  uniform float uPaper;
  uniform float uPrism;
  uniform float uSplitX;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFringe;
  varying float vFade;

  void main() {
    // Registration split while a glyph is airborne during the disintegration.
    // uPrism gates the whole effect off outside interactive mode: no CMY/RGB
    // interaction on mobile, coarse pointer, or reduced motion.
    float fringe = vFringe * uPrism;

    vec2 guv = (vCell + vUv) * uCell;
    vec2 off = vec2(uCell * 0.05 * fringe, 0.0);
    float gc = texture2D(uAtlas, guv - off).r;
    float gm = texture2D(uAtlas, guv).r;
    float gy = texture2D(uAtlas, guv + off).r;
    float glyph = max(gm, max(gc, gy) * fringe);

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

    gl_FragColor = vec4(ink, 1.0);
  }
`;

type GlyphUniforms = {
  uAtlas: { value: CanvasTexture };
  uCell: { value: number };
  uTime: { value: number };
  uIntro: { value: number };
  uScatter: { value: number };
  uMorph: { value: number };
  uMorphOn: { value: number };
  uMorphTargets: { value: DataTexture };
  uMorphGrid: { value: Vector2 };
  uMorphMatrix: { value: Matrix4 };
  uMorphFade: { value: number };
  uPaper: { value: number };
  uPrism: { value: number };
  uSplitX: { value: number };
};

function createTargetTexture(targets: StrandTargets): DataTexture {
  const texture = new DataTexture(
    targets.data,
    targets.samples,
    targets.strands,
    RGBAFormat,
    FloatType,
  );
  texture.colorSpace = NoColorSpace;
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

type GlyphAtlas = {
  readonly texture: CanvasTexture;
  redraw(): void;
};

function drawAtlas(context: CanvasRenderingContext2D): void {
  const size = ATLAS_CELL * ATLAS_GRID;
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#fff";
  context.font = `700 ${Math.round(ATLAS_CELL * 0.74)}px "Fragment Mono", monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (let i = 0; i < ATLAS_GRID * ATLAS_GRID; i += 1) {
    const glyph = ATLAS_CHARS[i % ATLAS_CHARS.length] ?? "+";
    const x = ((i % ATLAS_GRID) + 0.5) * ATLAS_CELL;
    const y = (Math.floor(i / ATLAS_GRID) + 0.52) * ATLAS_CELL;
    context.fillText(glyph, x, y);
  }
}

function createGlyphAtlas(): GlyphAtlas {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_CELL * ATLAS_GRID;
  canvas.height = ATLAS_CELL * ATLAS_GRID;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Could not create the glyph-block atlas.");
  drawAtlas(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return {
    texture,
    redraw() {
      drawAtlas(context);
      texture.needsUpdate = true;
    },
  };
}

function triangleCount(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  if (index !== null) return index.count / 3;
  const position = geometry.getAttribute("position");
  return position === undefined ? 0 : position.count / 3;
}

// Clone every mesh cell into the source's own frame with its world matrix
// baked in, so the fractured deer is reassembled as one point set.
function collectDeerGeometries(source: Group): BufferGeometry[] {
  source.updateMatrixWorld(true);
  const geometries: BufferGeometry[] = [];
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    geometries.push(geometry);
  });
  return geometries;
}

type SurfaceSamples = {
  readonly positions: readonly Vector3[];
  readonly normals: readonly Vector3[];
};

function sampleSurface(source: Group): SurfaceSamples {
  const faced = collectDeerGeometries(source).filter((geometry) => triangleCount(geometry) > 0);
  const totalTriangles = faced.reduce((sum, geometry) => sum + triangleCount(geometry), 0);
  if (totalTriangles === 0) throw new Error("Deer source has no sampleable faces.");

  // Union bounding box across the cells, then normalize to height 1.0 centered
  // at the origin. Uniform scale + translation keeps the sampled normals valid.
  const bounds = new Box3();
  for (const geometry of faced) {
    geometry.computeBoundingBox();
    if (geometry.boundingBox !== null) bounds.union(geometry.boundingBox);
  }
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const scale = size.y > 0 ? 1 / size.y : 1;

  const positions: Vector3[] = [];
  const normals: Vector3[] = [];
  const point = new Vector3();
  const normal = new Vector3();
  for (const geometry of faced) {
    const count = Math.max(4, Math.round((GLYPH_COUNT * triangleCount(geometry)) / totalTriangles));
    const sampler = new MeshSurfaceSampler(new Mesh(geometry)).build();
    for (let i = 0; i < count; i += 1) {
      sampler.sample(point, normal);
      positions.push(point.clone().sub(center).multiplyScalar(scale));
      normals.push(normal.clone().normalize());
    }
    geometry.dispose();
  }
  return { positions, normals };
}

function buildGlyphs(
  material: ShaderMaterial,
  { positions, normals }: SurfaceSamples,
): InstancedMesh {
  const count = positions.length;
  const geometry = new PlaneGeometry(1, 1);
  const mesh = new InstancedMesh(geometry, material, count);
  // Glyphs fly beyond the source bounds during intro and fall.
  mesh.frustumCulled = false;

  const cells = new Float32Array(count * 2);
  const shades = new Float32Array(count);
  const falls = new Float32Array(count);
  const random = mulberry32(23);
  const matrix = new Matrix4();
  const orientation = new Quaternion();
  const tilt = new Quaternion();
  const roll = new Quaternion();
  const scale = new Vector3();
  const axisZ = new Vector3(0, 0, 1);
  const light = new Vector3(0.35, 0.55, 1).normalize();
  for (let i = 0; i < count; i += 1) {
    // Camera-facing type with a subtle tilt toward the surface normal, plus a
    // small roll so the field does not read as a rigid grid.
    tilt.setFromUnitVectors(axisZ, normals[i]);
    orientation.identity().slerp(tilt, 0.22);
    const sizeRoll = random();
    const anchor = sizeRoll < 0.05;
    const base = anchor ? 0.062 : sizeRoll < 0.3 ? 0.038 : 0.023;
    roll.setFromAxisAngle(axisZ, (random() * 2 - 1) * (anchor ? 0.12 : 0.3));
    orientation.multiply(roll);
    const edge = base * (0.85 + random() * 0.3);
    scale.set(edge, edge, 1);
    matrix.compose(positions[i], orientation, scale);
    mesh.setMatrixAt(i, matrix);
    cells[i * 2] = Math.floor(random() * ATLAS_GRID);
    cells[i * 2 + 1] = Math.floor(random() * ATLAS_GRID);
    const lambert = Math.max(0, normals[i].dot(light));
    shades[i] = Math.min(1, (0.45 + 0.55 * lambert) * (0.85 + random() * 0.3));
    // Release order for the fall: mostly height, softened by chance.
    const altitude = Math.min(1, Math.max(0, positions[i].y + 0.5));
    falls[i] = Math.min(1, 0.62 * altitude + 0.38 * random());
  }

  const directions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const dirRandom = mulberry32(137);
  const direction = new Vector3();
  for (let i = 0; i < count; i += 1) {
    direction.set(dirRandom() * 2 - 1, dirRandom() * 2 - 1, dirRandom() * 2 - 1).normalize();
    directions[i * 3] = direction.x;
    directions[i * 3 + 1] = direction.y;
    directions[i * 3 + 2] = direction.z;
    seeds[i] = dirRandom();
  }

  geometry.setAttribute("aCell", new InstancedBufferAttribute(cells, 2));
  geometry.setAttribute("aShade", new InstancedBufferAttribute(shades, 1));
  geometry.setAttribute("aFall", new InstancedBufferAttribute(falls, 1));
  geometry.setAttribute("aDir", new InstancedBufferAttribute(directions, 3));
  geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 1));
  return mesh;
}

export function createGlyphBlockDeer(source: Group, targets: StrandTargets): GlyphBlockDeer {
  const atlas = createGlyphAtlas();
  const targetTexture = createTargetTexture(targets);
  const uniforms: GlyphUniforms = {
    uAtlas: { value: atlas.texture },
    uCell: { value: 1 / ATLAS_GRID },
    uTime: { value: 0 },
    uIntro: { value: 0 },
    uScatter: { value: 0 },
    uMorph: { value: 0 },
    uMorphOn: { value: 0 },
    uMorphTargets: { value: targetTexture },
    uMorphGrid: { value: new Vector2(targets.samples, targets.strands) },
    uMorphMatrix: { value: new Matrix4() },
    uMorphFade: { value: 0 },
    uPaper: { value: 0 },
    uPrism: { value: 0 },
    uSplitX: { value: 0 },
  };
  const material = new ShaderMaterial({
    name: "GlyphBlockDeer",
    uniforms,
    vertexShader,
    fragmentShader,
    side: DoubleSide,
  });

  const glyphs = buildGlyphs(material, sampleSurface(source));
  const root = new Group();
  root.name = "glyph-block-deer";
  root.add(glyphs);

  let disposed = false;
  // The bootstrap normally loads Fragment Mono before the GLB arrives, but the
  // atlas is drawn synchronously so the deer never waits on the font. Re-draw
  // once the face is guaranteed present to avoid a fallback-metrics first frame.
  document.fonts
    .load(ATLAS_FONT_LOAD)
    .then(() => {
      if (!disposed) atlas.redraw();
    })
    .catch(() => {});

  return {
    root,
    update(state) {
      uniforms.uTime.value = state.time;
      uniforms.uIntro.value = state.intro;
      uniforms.uScatter.value = state.scatter;
      uniforms.uMorph.value = state.morph;
      uniforms.uMorphOn.value = state.morphOn;
      uniforms.uMorphMatrix.value.copy(state.morphMatrix);
      uniforms.uMorphFade.value = state.morphFade;
      uniforms.uPaper.value = state.paper;
      uniforms.uPrism.value = state.prism;
      uniforms.uSplitX.value = state.splitX;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.remove(glyphs);
      glyphs.geometry.dispose();
      material.dispose();
      atlas.texture.dispose();
      targetTexture.dispose();
    },
  };
}
