import { prism } from "../effects/prism";
import { createTear } from "../effects/tear";
import type { Cut, Vec } from "../frame";
import { Scene } from "../geometry/coordinates";
import type { Stage } from "../geometry/world";
import { geometry } from "./geometry";
import { linkPrograms, validate } from "./programs";
import { prepareTextures, type Resources } from "./resources";

type Uniforms = Record<string, Vec> &
  Record<"front" | "passage" | "viewport" | "dial" | "material" | "shade" | "wind" | "ink" | "paper", Vec>;
export type Draw = (worlds: Stage, cut: Cut, uniforms: Uniforms, currentSites: Float32Array) => void;

export function studio(
  resources: Resources,
  atlas: Uint8Array,
  reduced: boolean,
  programs = linkPrograms(resources, reduced),
): Draw {
  const { gl } = resources;
  validate(gl, programs.all);
  const { lines, hill, depth, air } = programs;
  const lettering = createTear(resources, programs.tear);
  const colour = prism(resources, programs.prism);
  const sites = gl.getUniformLocation(lines, "uSites[0]");
  const { targets, reflection, weave } = prepareTextures(resources, lines, hill, atlas);
  const { fill, plate, seats } = geometry(resources);

  let current = -1;
  let previous: WebGLVertexArrayObject | null = null;
  let count = 0;

  // Two buffers suffice even if a link is picked in the middle of a move.
  // The GPU must never read from the buffer it is writing.
  function retain(amount = count) {
    if (!previous) return;
    const index = current === 0 ? 1 : 0;
    gl.useProgram(lines);
    gl.bindVertexArray(previous);
    const destination = plate(index, count);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, destination);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    try {
      gl.drawArrays(gl.POINTS, 0, amount);
    } finally {
      gl.endTransformFeedback();
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    }
    current = index;
  }

  const bindings = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  function send(program: WebGLProgram, data: Uniforms) {
    gl.useProgram(program);
    let list = bindings.get(program);
    if (!list) {
      list = new Map(Object.keys(data).map(key => [key, gl.getUniformLocation(program, key)]));
      bindings.set(program, list);
    }
    for (const [key, location] of list) {
      if (location) gl.uniform4fv(location, data[key]);
    }
  }

  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  let width = 0;
  let height = 0;
  let mirrorWidth = 0;
  let mirrorHeight = 0;
  let prepare = !reduced;

  return (worlds, cut, u, currentSites) => {
    // Capture the last image before changing uniforms or either depth texture.
    u.lake = [0, 0, 0, 0];
    if (u.passage[1] > 0) retain();
    if (current < 0) u.passage[0] = 1;
    if (u.passage[0] >= 1) current = -1;

    const model = fill(worlds, cut.a);
    const next = fill(worlds, cut.b);
    const [w, h] = u.viewport;
    const rw = Math.max(480, Math.min(1920, Math.ceil(w * 1.12)));
    const rh = Math.ceil(rw * h / w);
    if (width !== rw || height !== rh) {
      width = rw;
      height = rh;
      for (const { map, channel } of targets) {
        gl.activeTexture(channel);
        gl.bindTexture(gl.TEXTURE_2D, map);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      }
    }
    u["origin[0]"] = model.pin;
    u["origin[1]"] = next.pin;
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, width, height);
    gl.enable(gl.DEPTH_TEST);

    // The first reflected draw can stall on Metal even after linking.
    // Warm one triangle under the loader before either depth plane is occupied.
    const reflecting = cut.a === Scene.Form && model === next && u.material[1] > 0;
    if (reflecting || prepare) {
      u.dial[3] = 0;
      // Borrow the second depth plane for the mirror camera. Detach the
      // colour plane before sampling the image on the near lake.
      if (mirrorWidth !== width || mirrorHeight !== height) {
        gl.activeTexture(gl.TEXTURE10);
        gl.bindTexture(gl.TEXTURE_2D, reflection);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        mirrorWidth = width;
        mirrorHeight = height;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[1].plane);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, reflection, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      u.lake[0] = 1;
      send(hill, u);
      gl.uniform1i(weave, 0);
      gl.bindVertexArray(model.vertices ? model.mesh : fill(worlds, Scene.Form).mesh);
      gl.drawArrays(gl.TRIANGLES, 0, reflecting ? model.vertices : 3);
      gl.drawBuffers([gl.NONE]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      gl.uniform1i(weave, 10);
      u.lake[0] = 0;
      u.lake[1] = Number(reflecting);
    }
    for (let i = 0; i < (model === next ? 1 : 2); i++) {
      const object = i ? next : model;
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[i].plane);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      if (object.vertices) {
        u.dial[3] = i;
        send(depth, u);
        gl.bindVertexArray(object.mesh);
        gl.drawArrays(gl.TRIANGLES, 0, object.vertices);
      }
    }

    if (colour) colour.begin(u.dial[0]);
    else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    u.dial[3] = cut.u;

    send(air, u);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.drawArrays(gl.POINTS, 0, Math.floor(Math.max(1740, Math.min(12600, w * h / 179))));
    gl.enable(gl.DEPTH_TEST);
    if (u.material[1] > 0 && model.vertices) {
      gl.disable(gl.BLEND);
      send(hill, u);
      gl.bindVertexArray(model.mesh);
      gl.drawArrays(gl.TRIANGLES, 0, model.vertices);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    send(lines, u);
    if (u.wind[1] > 0.0001) gl.uniform4fv(sites, currentSites);
    previous = seats(cut.a * 128 + cut.b, model.marks, next.marks, current);
    count = model.count;
    gl.bindVertexArray(previous);
    gl.drawArrays(gl.POINTS, 0, count);
    if (prepare) {
      // Exercise transform feedback while the loader is still visible.
      // Metal otherwise compiles the discard path on first hover.
      prepare = false;
      retain(1);
      current = -1;
    }
    colour?.finish(u.ink, u.paper, u.shade[0] > 0.5);
    lettering?.(u.dial[0]);
  };
}
