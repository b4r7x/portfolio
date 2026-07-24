import type { Uniforms } from "./shaders";

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function bell(x: number, c: number, h: number): number {
  const d = (x - c) / h;
  return Math.exp(-d * d);
}

type DevelopState = {
  theme: import("./shaders").MediaTheme;
  reduced: boolean;
  progress: number;
  lensX: number;
  lensY: number;
  lensRadius: number;
  lensTarget: number;
  developing: boolean;
  developStart: number;
  raf: number;
};

export function createDevelopState(
  theme: import("./shaders").MediaTheme,
  reduced: boolean,
): DevelopState {
  return {
    theme,
    reduced,
    progress: 0,
    lensX: 0,
    lensY: 0,
    lensRadius: 0,
    lensTarget: 0,
    developing: false,
    developStart: 0,
    raf: 0,
  };
}

export function drawFrame(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  uniforms: Uniforms,
  state: DevelopState,
  lensMode: number,
  cmy: number,
): void {
  gl.useProgram(program);
  gl.uniform1f(uniforms.uProgress, state.progress);
  gl.uniform1f(uniforms.uLensMode, lensMode);
  gl.uniform1f(uniforms.uCmy, cmy);
  gl.uniform4f(uniforms.uLens, state.lensX, state.lensY, state.lensRadius, state.lensRadius * 0.32);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

export function loopActive(state: DevelopState): boolean {
  return state.developing || state.lensRadius > 0.5 || state.lensTarget > 0.5;
}
