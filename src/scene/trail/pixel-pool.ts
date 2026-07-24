import {
  FloatType,
  Uniform,
  Vector2,
  type Texture,
  type WebGLRenderer,
} from "three";
import { GPUComputationRenderer, type Variable } from "three/addons/misc/GPUComputationRenderer.js";
import { simulationShader } from "./pixel-material";

export const GRID_SIZE = 27;
export const LIGHT_GRID_SIZE = 44;
export const RELAXATION = 0.965;
export const MOUSE_FADE = 0.95;
export const POINTER_STRENGTH = 80;
export const INFLUENCE_DISTANCE = 6;
export const ENERGY_EPSILON = 0.004;
export type GridSize = typeof GRID_SIZE | typeof LIGHT_GRID_SIZE;

export const LIGHT_PROFILE = {
  relaxation: 0.96,
  mouseFade: 0.945,
  pointerStrength: 76,
  influenceDistance: 5.2,
  displacementScale: 0.0075,
  shiftScale: 0.0024,
  chromaStrength: 1.6,
} as const;

type SimulationUniforms = {
  readonly uMouse: Uniform<Vector2>;
  readonly uDeltaMouse: Uniform<Vector2>;
  readonly uMouseMove: Uniform<number>;
  readonly uRelaxation: Uniform<number>;
  readonly uGridSize: Uniform<number>;
  readonly uDistance: Uniform<number>;
};

export type FlowSimulation = {
  readonly renderer: GPUComputationRenderer;
  readonly variable: Variable;
  readonly uniforms: SimulationUniforms;
  readonly initialTexture: Texture;
  readonly initialData: Float32Array;
  readonly gridSize: GridSize;
};

export function profileValue(dark: number, light: number, tone: number): number {
  return dark + (light - dark) * tone;
}

export function createFlowSimulation(
  renderer: WebGLRenderer,
  gridSize: GridSize,
  tone: number,
): FlowSimulation | null {
  const gpu = new GPUComputationRenderer(gridSize, gridSize, renderer);
  gpu.setDataType(FloatType);
  const initialTexture = gpu.createTexture();
  const initialData = initialTexture.image.data as Float32Array;
  initialData.fill(0);
  initialTexture.needsUpdate = true;
  const variable = gpu.addVariable("uGrid", simulationShader, initialTexture);
  const uniforms = {
    uMouse: new Uniform(new Vector2()),
    uDeltaMouse: new Uniform(new Vector2()),
    uMouseMove: new Uniform(0),
    uRelaxation: new Uniform(RELAXATION),
    uGridSize: new Uniform(gridSize),
    uDistance: new Uniform(profileValue(
      INFLUENCE_DISTANCE,
      LIGHT_PROFILE.influenceDistance,
      tone,
    )),
  } satisfies SimulationUniforms;
  Object.assign(variable.material.uniforms, uniforms);
  gpu.setVariableDependencies(variable, [variable]);

  const error = gpu.init();
  if (error !== null) {
    gpu.dispose();
    console.warn(`Grid displacement disabled: ${error}`);
    return null;
  }

  return { renderer: gpu, variable, uniforms, initialTexture, initialData, gridSize };
}

export function resetFlowSimulation(simulation: FlowSimulation): void {
  simulation.uniforms.uMouseMove.value = 0;
  simulation.uniforms.uDeltaMouse.value.set(0, 0);
  simulation.initialData.fill(0);
  simulation.initialTexture.needsUpdate = true;
  for (const target of simulation.variable.renderTargets) {
    simulation.renderer.renderTexture(simulation.initialTexture, target);
  }
}
