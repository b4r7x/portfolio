import { BAYER_8, DENSITY_GLYPHS, FRAG, type MediaTheme, THEME_INK, VERT, type Uniforms } from "./shaders";

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (sh === null) throw new Error("media-develop: shader alloc failed");
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(`media-develop: shader compile: ${gl.getShaderInfoLog(sh) ?? ""}`);
  }
  return sh;
}

export function createProgram(gl: WebGL2RenderingContext): {
  readonly program: WebGLProgram;
  readonly uniforms: Uniforms;
  readonly quad: WebGLBuffer;
} {
  const program = gl.createProgram();
  if (program === null) throw new Error("media-develop: program alloc failed");
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`media-develop: link: ${gl.getProgramInfoLog(program) ?? ""}`);
  }
  gl.useProgram(program);

  const uniforms: Uniforms = {
    uSource: gl.getUniformLocation(program, "uSource"),
    uAtlas: gl.getUniformLocation(program, "uAtlas"),
    uResolution: gl.getUniformLocation(program, "uResolution"),
    uCell: gl.getUniformLocation(program, "uCell"),
    uGlyphCount: gl.getUniformLocation(program, "uGlyphCount"),
    uProgress: gl.getUniformLocation(program, "uProgress"),
    uLens: gl.getUniformLocation(program, "uLens"),
    uLensMode: gl.getUniformLocation(program, "uLensMode"),
    uThemeBlack: gl.getUniformLocation(program, "uThemeBlack"),
    uFg: gl.getUniformLocation(program, "uFg"),
    uBg: gl.getUniformLocation(program, "uBg"),
    uCmy: gl.getUniformLocation(program, "uCmy"),
    uBayer: gl.getUniformLocation(program, "uBayer"),
  };

  const quad = gl.createBuffer();
  if (quad === null) throw new Error("media-develop: buffer alloc failed");
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(uniforms.uSource, 0);
  gl.uniform1i(uniforms.uAtlas, 1);
  gl.uniform1fv(uniforms.uBayer, BAYER_8);
  gl.uniform1f(uniforms.uGlyphCount, DENSITY_GLYPHS.length);

  return { program, uniforms, quad };
}

export function applyThemeUniforms(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  uniforms: Uniforms,
  theme: MediaTheme,
): void {
  const ink = THEME_INK[theme];
  gl.useProgram(program);
  gl.uniform3f(uniforms.uFg, ink.fg[0], ink.fg[1], ink.fg[2]);
  gl.uniform3f(uniforms.uBg, ink.bg[0], ink.bg[1], ink.bg[2]);
  gl.uniform1f(uniforms.uThemeBlack, ink.black);
}
