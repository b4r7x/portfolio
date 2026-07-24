import {
  CanvasTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  NoColorSpace,
  PlaneGeometry,
  ShaderMaterial,
  type PerspectiveCamera,
} from "three";
import { completeCleanup, constructWithRollback } from "./construction";
import { createSeededRandom } from "../shared/deterministic-random";

const ATLAS_GRID = 4;
const ATLAS_CELL = 96;
// The quiet end of the site vocabulary — spacing material, not the deer's
// loud brackets, so the atmosphere never competes with the specimen.
const ATLAS_CHARS = "+-/:.·=<>*~|";
const ATLAS_FONT_LOAD = '700 72px "Fragment Mono"';

// The hero's air: loose sorts from the same type case as the deer, drifting
// across the whole viewport in a depth band behind it. Both halves are one
// system — the CSS difference panel resolves the same glyphs to dust marks on
// paper, and after the blend swap the uSplitX ink contract takes over.
const FIELD_COUNT = 240;

export type HeroAmbientFieldState = {
  time: number;
  intro: number;
  fade: number;
  land: number;
  paper: number;
  splitX: number;
};

export type HeroAmbientField = {
  readonly root: Group;
  update(state: HeroAmbientFieldState): void;
  dispose(): void;
};

const vertexShader = /* glsl */ `
  attribute vec2 aBase;
  attribute float aDepth;
  attribute vec2 aCell;
  attribute float aSize;
  attribute float aSeed;
  attribute float aShade;

  uniform float uTime;
  uniform float uIntro;
  uniform float uFade;
  uniform float uTanHalfFov;
  uniform float uAspect;
  uniform float uCameraZ;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFade;

  void main() {
    vUv = uv;
    vCell = aCell;
    vShade = aShade;

    // Wrap extents at this instance's own plane, padded so re-entry happens
    // outside the frustum. Everything is a pure function of the uniforms, so
    // a frozen clock is a frozen field.
    vec2 extent = vec2(uAspect, 1.0) * uTanHalfFov * (uCameraZ - aDepth) * 1.12;
    float span = 2.0 * extent.y;
    float y = mod(aBase.y * span - uTime * (0.028 + aSeed * 0.05), span) - extent.y;
    float x = (aBase.x * 2.0 - 1.0) * extent.x
      + sin(uTime * (0.05 + 0.11 * aSeed) + aSeed * 39.0) * 0.05;

    // Staggered settle on intro; the exit fade shrinks the sort slightly as
    // the erosion in the fragment shader eats it away.
    float k = smoothstep(aSeed * 0.6, aSeed * 0.6 + 0.4, uIntro);
    vFade = 1.0 - k * uFade;

    float angle = (fract(aSeed * 13.7) - 0.5) * 0.5;
    float ca = cos(angle);
    float sa = sin(angle);
    vec2 corner = mat2(ca, -sa, sa, ca) * position.xy * aSize * (0.75 + 0.25 * k);

    vec3 pos = vec3(x, y, aDepth) + vec3(corner, 0.0);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uCell;
  uniform float uPaper;
  uniform float uLand;
  uniform float uSplitX;

  varying vec2 vUv;
  varying vec2 vCell;
  varying float vShade;
  varying float vFade;

  void main() {
    float glyph = texture2D(uAtlas, (vCell + vUv) * uCell).r;
    if (glyph < mix(0.34, 0.92, vFade)) discard;

    // Same split-ink contract as the deer: fragments left of uSplitX sit over
    // the paper panel and set as quiet gray ink; uSplitX = 0 leaves the field
    // light for the difference-blend phase and the dark sections. Strictly
    // monochrome — chroma only ever arrives through the gated passes.
    float paper = max(uPaper, 1.0 - step(uSplitX, gl_FragCoord.x));
    vec3 ink = mix(vec3(0.16 + 0.16 * vShade), vec3(0.58 - 0.08 * vShade), paper);
    // Sheet-landing swell: the dust briefly catches the light as the press
    // slaps the sheet down (uLand, a short kick on the dark stage only).
    ink += clamp(uLand, 0.0, 1.0) * 0.22 * (0.5 + 0.5 * vShade) * (1.0 - paper);
    gl_FragColor = vec4(ink, 1.0);
  }
`;

type FieldUniforms = {
  uAtlas: { value: CanvasTexture };
  uCell: { value: number };
  uTime: { value: number };
  uIntro: { value: number };
  uFade: { value: number };
  uTanHalfFov: { value: number };
  uAspect: { value: number };
  uCameraZ: { value: number };
  uPaper: { value: number };
  uLand: { value: number };
  uSplitX: { value: number };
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

function buildField(material: ShaderMaterial): InstancedMesh {
  return constructWithRollback((scope) => {
    const geometry = scope.acquire(
      () => new PlaneGeometry(1, 1),
      (owned) => owned.dispose(),
    );
    const mesh = new InstancedMesh(geometry, material, FIELD_COUNT);
    // Positions live entirely in the vertex shader; the identity instance
    // matrices would cull everything to the origin.
    mesh.frustumCulled = false;

    const bases = new Float32Array(FIELD_COUNT * 2);
    const depths = new Float32Array(FIELD_COUNT);
    const cells = new Float32Array(FIELD_COUNT * 2);
    const sizes = new Float32Array(FIELD_COUNT);
    const seeds = new Float32Array(FIELD_COUNT);
    const shades = new Float32Array(FIELD_COUNT);
    const random = createSeededRandom(41);
    for (let i = 0; i < FIELD_COUNT; i += 1) {
      bases[i * 2] = random();
      bases[i * 2 + 1] = random();
      depths[i] = -1.2 - random() * 1.4;
      cells[i * 2] = Math.floor(random() * ATLAS_GRID);
      cells[i * 2 + 1] = Math.floor(random() * ATLAS_GRID);
      const sizeRoll = random();
      const base = sizeRoll < 0.08 ? 0.16 : sizeRoll < 0.4 ? 0.105 : 0.07;
      sizes[i] = base * (0.85 + random() * 0.3);
      seeds[i] = random();
      shades[i] = random();
    }
    geometry.setAttribute("aBase", new InstancedBufferAttribute(bases, 2));
    geometry.setAttribute("aDepth", new InstancedBufferAttribute(depths, 1));
    geometry.setAttribute("aCell", new InstancedBufferAttribute(cells, 2));
    geometry.setAttribute("aSize", new InstancedBufferAttribute(sizes, 1));
    geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 1));
    geometry.setAttribute("aShade", new InstancedBufferAttribute(shades, 1));
    return mesh;
  });
}

export function createHeroAmbientField(camera: PerspectiveCamera): HeroAmbientField {
  return constructWithRollback((scope) => {
    const canvas = document.createElement("canvas");
    canvas.width = ATLAS_CELL * ATLAS_GRID;
    canvas.height = ATLAS_CELL * ATLAS_GRID;
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("Could not create the ambient field atlas.");
    drawAtlas(context);
    const atlas = scope.acquire(() => new CanvasTexture(canvas), (owned) => owned.dispose());
    atlas.colorSpace = NoColorSpace;
    atlas.generateMipmaps = true;
    atlas.minFilter = LinearMipmapLinearFilter;
    atlas.anisotropy = 8;
    atlas.needsUpdate = true;

    const uniforms: FieldUniforms = {
      uAtlas: { value: atlas },
      uCell: { value: 1 / ATLAS_GRID },
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uFade: { value: 1 },
      uTanHalfFov: { value: Math.tan((camera.fov * Math.PI) / 360) },
      uAspect: { value: camera.aspect },
      uCameraZ: { value: camera.position.z },
      uPaper: { value: 0 },
      uLand: { value: 0 },
      uSplitX: { value: 0 },
    };
    const material = scope.acquire(() => new ShaderMaterial({
      name: "HeroAmbientField",
      uniforms,
      vertexShader,
      fragmentShader,
      side: DoubleSide,
    }), (owned) => owned.dispose());

    const field = buildField(material);
    scope.defer(() => field.geometry.dispose());
    const root = new Group();
    root.name = "hero-ambient-field";
    root.add(field);

    let disposed = false;
    document.fonts
      .load(ATLAS_FONT_LOAD)
      .then(() => {
        if (disposed) return;
        drawAtlas(context);
        atlas.needsUpdate = true;
      })
      .catch(() => {});

    return {
      root,
      update(state) {
        uniforms.uTime.value = state.time;
        uniforms.uIntro.value = state.intro;
        uniforms.uFade.value = state.fade;
        uniforms.uTanHalfFov.value = Math.tan((camera.fov * Math.PI) / 360);
        uniforms.uAspect.value = camera.aspect;
        uniforms.uCameraZ.value = camera.position.z;
        uniforms.uPaper.value = state.paper;
        uniforms.uLand.value = state.land;
        uniforms.uSplitX.value = state.splitX;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        completeCleanup([
          () => root.remove(field),
          () => field.geometry.dispose(),
          () => material.dispose(),
          () => atlas.dispose(),
        ]);
      },
    };
  });
}
