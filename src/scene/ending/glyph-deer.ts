import {
  DoubleSide,
  Group,
  Matrix4,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clamp, smooth } from "../scalar-math";
import { ATLAS_FONT_LOAD, createGlyphAtlas } from "./glyph-deer/atlas";
import {
  buildGlyphs,
  createTargetTexture,
  sampleSurface,
  type StrandTargets,
} from "./glyph-deer/mesh";
import { fragmentShader, vertexShader } from "./glyph-deer/shader";
import {
  assignWolfTargets,
  END_CLASS_DELETION,
  sampleWolfTargets,
  WOLF_MODEL_URL,
} from "./glyph-deer/wolf-targets";
import { completeCleanup, constructWithRollback } from "../construction";

export type GlyphBlockDeerState = {
  time: number;
  intro: number;
  storm: number;
  stormOn: number;
  pulse: number;
  edgeRadius: Vector2;
  scatter: number;
  morph: number;
  morphOn: number;
  morphMatrix: Matrix4;
  morphFade: number;
  reassemble: number;
  paper: number;
  prism: number;
  splitX: number;
};

export type GlyphBlockDeer = {
  readonly root: Group;
  readonly wolfAssetState: WolfAssetState;
  update(state: GlyphBlockDeerState): void;
  setWolfMorph(progress: number): void;
  dispose(): void;
};

export type WolfAssetState = "pending" | "ready" | "failed";

type GlyphDeerAssetOptions = {
  readonly onWolfAssetStateChange: (state: "ready" | "failed") => void;
};

export function endingPoseSettle(approach: number): number {
  return smooth(clamp(approach / 0.38));
}

export function endingReassemble(approach: number, mobile: boolean): number {
  return mobile
    ? smooth(clamp((approach - 0.32) / 0.68))
    : smooth(clamp(approach));
}

type GlyphUniforms = {
  uAtlas: { value: import("three").CanvasTexture };
  uCell: { value: number };
  uTime: { value: number };
  uIntro: { value: number };
  uStorm: { value: number };
  uStormOn: { value: number };
  uEdgeRadius: { value: Vector2 };
  uPulse: { value: number };
  uScatter: { value: number };
  uMorph: { value: number };
  uMorphOn: { value: number };
  uMorphTargets: { value: import("three").DataTexture };
  uReassembleTargets: { value: import("three").DataTexture };
  uMorphGrid: { value: Vector2 };
  uMorphMatrix: { value: Matrix4 };
  uMorphFade: { value: number };
  uReassemble: { value: number };
  uPaper: { value: number };
  uPrism: { value: number };
  uSplitX: { value: number };
  uWolfMorph: { value: number };
  uWolfCenter: { value: Vector3 };
  uEndPulse: { value: number };
};

export function createGlyphBlockDeer(
  source: Group,
  targets: StrandTargets,
  reassemblyTargets: StrandTargets,
  options: GlyphDeerAssetOptions,
): GlyphBlockDeer {
  return constructWithRollback((scope) => {
    const atlas = scope.acquire(createGlyphAtlas, (owned) => owned.texture.dispose());
    const targetTexture = scope.acquire(
      () => createTargetTexture(targets),
      (owned) => owned.dispose(),
    );
    const reassemblyTexture = scope.acquire(
      () => createTargetTexture(reassemblyTargets),
      (owned) => owned.dispose(),
    );
    const uniforms: GlyphUniforms = {
      uAtlas: { value: atlas.texture },
      uCell: { value: 1 / 8 },
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uStorm: { value: 0 },
      uStormOn: { value: 0 },
      uEdgeRadius: { value: new Vector2(1.6, 1.2) },
      uPulse: { value: 0 },
      uScatter: { value: 0 },
      uMorph: { value: 0 },
      uMorphOn: { value: 0 },
      uMorphTargets: { value: targetTexture },
      uReassembleTargets: { value: reassemblyTexture },
      uMorphGrid: { value: new Vector2(targets.samples, targets.strands) },
      uMorphMatrix: { value: new Matrix4() },
      uMorphFade: { value: 0 },
      uReassemble: { value: 0 },
      uPaper: { value: 0 },
      uPrism: { value: 0 },
      uSplitX: { value: 0 },
      uWolfMorph: { value: 0 },
      uWolfCenter: { value: new Vector3() },
      uEndPulse: { value: 0 },
    };
    const material = scope.acquire(() => new ShaderMaterial({
      name: "GlyphBlockDeer",
      uniforms,
      vertexShader,
      fragmentShader,
      side: DoubleSide,
    }), (owned) => owned.dispose());

    const samples = sampleSurface(source);
    const { mesh: glyphs, endClasses, wolfTargets, wolfTargetAttr } = buildGlyphs(material, samples);
    scope.defer(() => glyphs.geometry.dispose());
    const root = new Group();
    root.name = "glyph-block-deer";
    root.add(glyphs);

    let disposed = false;
    let wolfAssetState: WolfAssetState = "pending";
    document.fonts
      .load(ATLAS_FONT_LOAD)
      .then(() => {
        if (!disposed) atlas.redraw();
      })
      .catch(() => {});

    new GLTFLoader()
      .loadAsync(`${import.meta.env.BASE_URL}${WOLF_MODEL_URL}`)
      .then((gltf) => {
        if (disposed) return;
        let wolfNeeded = 0;
        for (let i = 0; i < endClasses.length; i += 1) {
          if (endClasses[i] !== END_CLASS_DELETION) wolfNeeded += 1;
        }
        const wolfPoints = sampleWolfTargets(gltf.scene, wolfNeeded);
        const centroid = assignWolfTargets(
          wolfTargets,
          wolfTargetAttr,
          samples.positions,
          endClasses,
          wolfPoints,
        );
        uniforms.uWolfCenter.value.copy(centroid);
        wolfAssetState = "ready";
        options.onWolfAssetStateChange("ready");
      })
      .catch(() => {
        if (disposed || wolfAssetState !== "pending") return;
        wolfAssetState = "failed";
        options.onWolfAssetStateChange("failed");
      });

    return {
      root,
      get wolfAssetState() {
        return wolfAssetState;
      },
      update(state) {
        uniforms.uTime.value = state.time;
        uniforms.uIntro.value = state.intro;
        uniforms.uStorm.value = state.storm;
        uniforms.uStormOn.value = state.stormOn;
        uniforms.uEdgeRadius.value.copy(state.edgeRadius);
        uniforms.uPulse.value = state.pulse;
        uniforms.uScatter.value = state.scatter;
        uniforms.uMorph.value = state.morph;
        uniforms.uMorphOn.value = state.morphOn;
        uniforms.uMorphMatrix.value.copy(state.morphMatrix);
        uniforms.uMorphFade.value = state.morphFade;
        uniforms.uReassemble.value = state.reassemble;
        uniforms.uPaper.value = state.paper;
        uniforms.uPrism.value = state.prism;
        uniforms.uSplitX.value = state.splitX;
      },
      setWolfMorph(progress) {
        if (wolfAssetState !== "ready") return;
        const p = Math.min(1, Math.max(0, progress));
        uniforms.uWolfMorph.value = p;
        const t = (p - 0.82) / 0.045;
        uniforms.uEndPulse.value = Math.exp(-(t * t)) * 0.85;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        completeCleanup([
          () => root.remove(glyphs),
          () => glyphs.geometry.dispose(),
          () => material.dispose(),
          () => atlas.texture.dispose(),
          () => targetTexture.dispose(),
          () => reassemblyTexture.dispose(),
        ]);
      },
    };
  });
}
