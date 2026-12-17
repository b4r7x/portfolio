import { motes } from "../effects/particles";
import { linkPrism } from "../effects/prism";
import { linkTear } from "../effects/tear";
import { coat, fragment, points, slopes } from "../shaders/typeset";
import type { Resources } from "./resources";

function link(resources: Resources, vertex: string, pixel: string, feedback = false) {
  const { gl } = resources;
  const program = resources.program();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("WebGL shader allocation failed");
    try {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    } finally {
      // Once attached the shader remains available for link diagnostics
      // until the owning program is deleted.
      gl.deleteShader(shader);
    }
  }
  if (feedback) gl.transformFeedbackVaryings(program, ["placeOut", "faceOut"], gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(program);
  return program;
}

export function validate(gl: WebGL2RenderingContext, programs: WebGLProgram[]) {
  for (const program of programs) {
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) continue;
    const errors = (gl.getAttachedShaders(program) ?? []).map(shader => gl.getShaderInfoLog(shader));
    errors.push(gl.getProgramInfoLog(program));
    throw new Error(errors.filter(Boolean).join("\n") || "WebGL program failed to link");
  }
}

export function linkPrograms(resources: Resources, reduced: boolean) {
  const all: WebGLProgram[] = [];
  function compile(vertex: string, pixel: string, feedback = false) {
    const program = link(resources, vertex, pixel, feedback);
    all.push(program);
    return program;
  }
  return {
    all,
    lines: compile(points, fragment, true),
    hill: compile(slopes, coat),
    depth: compile(slopes, "#version 300 es\nprecision highp float;\nvoid main(){}"),
    air: compile(motes, fragment),
    tear: linkTear(resources.gl, compile, reduced),
    prism: linkPrism(resources.gl, compile, reduced),
  };
}

// LINK_STATUS can block even after a long compile. Submit the effects with
// the scene and let the visible-tab startup watchdog cancel a stalled batch.
export async function preparePrograms(resources: Resources, reduced: boolean, nextFrame: () => Promise<void>) {
  const { gl, signal } = resources;
  if (gl.isContextLost()) return;
  const status = gl.getExtension("KHR_parallel_shader_compile")?.COMPLETION_STATUS_KHR;
  let batch: ReturnType<typeof linkPrograms>;
  try {
    batch = linkPrograms(resources, reduced);
  } catch (error) {
    // The device can disappear during a synchronous link, before the
    // browser delivers webglcontextlost. The next generation can recover.
    if (gl.isContextLost()) return;
    throw error;
  }
  if (status) {
    let next = 0;
    while (next < batch.all.length) {
      await nextFrame();
      if (signal.aborted || gl.isContextLost()) return;
      while (next < batch.all.length && gl.getProgramParameter(batch.all[next], status)) next++;
    }
  }
  return batch;
}
