import { Lifetime } from "../../shared/lifetime";
import atlasUrl from "../assets/source-atlas.bin?url";

export type Compile = (vertex: string, fragment: string) => WebGLProgram;

// Each generation of the context owns its programs, lazy geometry, render
// targets and effect listeners. A failed allocation can stop setup at any point.
export class Resources {
  private readonly lifetime = new Lifetime();
  private readonly listeners = new AbortController();
  readonly signal = this.listeners.signal;
  readonly gl: WebGL2RenderingContext;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
  }

  defer(cleanup: () => void): void {
    this.lifetime.defer(cleanup);
  }

  private own<T>(handle: T | null, release: (handle: T) => void): T {
    if (handle === null) throw new Error("WebGL allocation failed");
    this.defer(() => release(handle));
    return handle;
  }

  program() {
    return this.own(this.gl.createProgram(), program => this.gl.deleteProgram(program));
  }

  texture() {
    return this.own(this.gl.createTexture(), texture => this.gl.deleteTexture(texture));
  }

  framebuffer() {
    return this.own(this.gl.createFramebuffer(), plane => this.gl.deleteFramebuffer(plane));
  }

  renderbuffer() {
    return this.own(this.gl.createRenderbuffer(), depth => this.gl.deleteRenderbuffer(depth));
  }

  vertexArray() {
    return this.own(this.gl.createVertexArray(), array => this.gl.deleteVertexArray(array));
  }

  buffer() {
    return this.own(this.gl.createBuffer(), buffer => this.gl.deleteBuffer(buffer));
  }

  dispose(): void {
    if (this.signal.aborted) return;
    this.listeners.abort();
    // Deleting the current program only marks it for deletion until unbound.
    this.defer(() => this.gl.useProgram(null));
    this.lifetime.dispose();
  }
}

// The upper and lower halves contain the same eleven source excerpts in
// continuous and indented rows. Treat the exact layout as a visual asset.
const columns = 256;
const rows = 704;

export async function loadAtlas(signal: AbortSignal) {
  const response = await fetch(atlasUrl, { signal });
  if (!response.ok) throw new Error(`Source atlas request failed (${response.status})`);
  const atlas = new Uint8Array(await response.arrayBuffer());
  if (atlas.length !== columns * rows) throw new Error("Invalid source atlas size");
  return atlas;
}

function uploadType(resources: Resources, lines: WebGLProgram, atlas: Uint8Array) {
  const { gl } = resources;
  gl.useProgram(lines);
  gl.activeTexture(gl.TEXTURE0);
  const font = document.createElement("canvas");
  font.width = 1024;
  font.height = 384;
  const context = font.getContext("2d");
  if (!context) throw new Error("Glyph canvas unavailable");
  context.font = '46px "Fragment Mono",monospace';
  context.textAlign = "center";
  context.fillStyle = context.strokeStyle = "#fff";
  context.lineWidth = 1.38;
  const sizes = new Float32Array(192);
  for (let i = 0; i < 96; i++) {
    const glyph = String.fromCharCode(i + 32);
    const metrics = context.measureText(glyph);
    const width = 2 * Math.max(Math.abs(metrics.actualBoundingBoxLeft), Math.abs(metrics.actualBoundingBoxRight));
    const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    sizes[2 * i] = (width + 3.99) / 64;
    sizes[2 * i + 1] = (height + 3.99) / 64;
    const x = (i % 16) * 64 + 32;
    const y = (i >> 4) * 64 + 32 + 0.5 * (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent);
    context.strokeText(glyph, x, y);
    context.fillText(glyph, x, y);
  }
  gl.uniform2fv(gl.getUniformLocation(lines, "span[0]"), sizes);
  gl.bindTexture(gl.TEXTURE_2D, resources.texture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, font);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(gl.getUniformLocation(lines, "atlas"), 0);

  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, resources.texture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, columns, rows, 0, gl.RED, gl.UNSIGNED_BYTE, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.uniform1i(gl.getUniformLocation(lines, "source"), 2);
}

export function prepareTextures(resources: Resources, lines: WebGLProgram, hill: WebGLProgram, atlas: Uint8Array) {
  const { gl } = resources;
  uploadType(resources, lines, atlas);
  gl.uniform1i(gl.getUniformLocation(lines, "profile"), 1);
  gl.uniform1i(gl.getUniformLocation(lines, "future"), 3);
  const targets = [gl.TEXTURE1, gl.TEXTURE3].map(channel => {
    gl.activeTexture(channel);
    const map = resources.texture();
    const plane = resources.framebuffer();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, plane);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    return { map, plane, channel };
  });

  const reflection = resources.texture();
  const weave = gl.getUniformLocation(hill, "reflection");
  gl.useProgram(hill);
  gl.uniform1i(weave, 10);
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D, reflection);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { targets, reflection, weave };
}
