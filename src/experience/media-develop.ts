// media-develop — reusable case-file media instrument effect.
//
// "Develop once → real": on first reveal a demo frame resolves through
//   glyph-quantized ASCII  →  Bayer-dithered halftone  →  clean pixels
// in ~900ms, then the real <video> plays natively (watchable, browser-composited,
// zero JS cost). A fine-pointer HOVER LENS locally re-asciifies the playing video
// (prism language) and decays on leave. Reduced motion / coarse pointer get real
// pixels immediately with no effect.
//
// One WebGL2 fragment pass does ascii + dither + clean + lens + a restrained CMY
// snap. The canvas only samples the source during the develop window or while the
// lens is active; the rest of the time it is hidden and the native element plays.
// All GL resources are created once in attach(); render() allocates nothing.
//
// Reference: Codrops OGL ASCII shader (uMix) + real-time Bayer dither shader.
// Production entry point: attach(container, sourceEl, opts) -> MediaDevelopHandle.

export type MediaTheme = "black" | "paper";
export type MediaSource = HTMLVideoElement | HTMLImageElement;

export interface MediaDevelopOptions {
  theme?: MediaTheme;
  reducedMotion?: boolean;
  developMs?: number;
  cell?: [number, number];
  onDevelopEnd?: () => void;
}

export interface MediaDevelopHandle {
  develop(): void;
  replay(): void;
  setProgress(p: number): void;
  setLens(xCss: number, yCss: number): void;
  clearLens(): void;
  setTheme(theme: MediaTheme): void;
  setReduced(value: boolean): void;
  destroy(): void;
  readonly stats: () => MediaDevelopStats;
}

export interface MediaDevelopStats {
  createdTextures: number;
  createdBuffers: number;
  createdPrograms: number;
  developRuns: number;
  renderedFrames: number;
  developing: boolean;
  lensActive: boolean;
}

const DENSITY_GLYPHS = " .:-=+*#%@";
const THEME_INK: Record<MediaTheme, { fg: [number, number, number]; bg: [number, number, number]; black: number }> = {
  black: { fg: [0.92, 0.92, 0.92], bg: [0.02, 0.02, 0.02], black: 1 },
  paper: { fg: [0.14, 0.14, 0.14], bg: [0.945, 0.941, 0.922], black: 0 },
};

// 8x8 ordered Bayer matrix, normalized to (0,1).
const BAYER_8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 1.0 - (aPos.y * 0.5 + 0.5));
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCell;
uniform float uGlyphCount;
uniform float uProgress;
uniform vec4 uLens;      // xy centre (css px, y-down), z radius, w feather
uniform float uLensMode; // 0 develop, 1 lens
uniform float uThemeBlack;
uniform vec3 uFg;
uniform vec3 uBg;
uniform float uCmy;
uniform float uBayer[64];
in vec2 vUv;
out vec4 frag;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float coverage(float L) { return mix(1.0 - L, L, uThemeBlack); }

vec3 asciiColor(vec2 fragPx) {
  vec2 cell = floor(fragPx / uCell);
  vec2 centrePx = (cell + 0.5) * uCell;
  float L = luma(texture(uSource, centrePx / uResolution).rgb);
  float cov = coverage(L);
  float idx = floor(cov * (uGlyphCount - 0.001));
  vec2 local = fract(fragPx / uCell);
  vec2 atlasUv = vec2((idx + local.x) / uGlyphCount, local.y);
  float a = texture(uAtlas, atlasUv).a;
  return mix(uBg, uFg, a);
}

vec3 ditherColor(vec2 fragPx) {
  float L = luma(texture(uSource, fragPx / uResolution).rgb);
  float cov = coverage(L);
  ivec2 p = ivec2(mod(floor(fragPx / 2.0), 8.0));
  float thr = uBayer[p.y * 8 + p.x];
  return mix(uBg, uFg, step(thr, cov));
}

vec3 cleanColor(vec2 uv) {
  if (uCmy > 0.001) {
    float o = uCmy * 0.006;
    return vec3(
      texture(uSource, uv + vec2(o, 0.0)).r,
      texture(uSource, uv).g,
      texture(uSource, uv - vec2(o, 0.0)).b
    );
  }
  return texture(uSource, uv).rgb;
}

void main() {
  vec2 fragPx = vUv * uResolution;
  if (uLensMode > 0.5) {
    float d = distance(fragPx, uLens.xy);
    float lf = 1.0 - smoothstep(uLens.z - uLens.w, uLens.z, d);
    if (lf <= 0.001) { frag = vec4(0.0); return; }
    frag = vec4(asciiColor(fragPx), lf);
    return;
  }
  vec3 col = asciiColor(fragPx);
  col = mix(col, ditherColor(fragPx), smoothstep(0.18, 0.46, uProgress));
  col = mix(col, cleanColor(vUv), smoothstep(0.60, 0.92, uProgress));
  frag = vec4(col, 1.0);
}`;

interface Uniforms {
  uSource: WebGLUniformLocation | null;
  uAtlas: WebGLUniformLocation | null;
  uResolution: WebGLUniformLocation | null;
  uCell: WebGLUniformLocation | null;
  uGlyphCount: WebGLUniformLocation | null;
  uProgress: WebGLUniformLocation | null;
  uLens: WebGLUniformLocation | null;
  uLensMode: WebGLUniformLocation | null;
  uThemeBlack: WebGLUniformLocation | null;
  uFg: WebGLUniformLocation | null;
  uBg: WebGLUniformLocation | null;
  uCmy: WebGLUniformLocation | null;
  uBayer: WebGLUniformLocation | null;
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function bell(x: number, c: number, h: number): number {
  const d = (x - c) / h;
  return Math.exp(-d * d);
}

export function attach(
  container: HTMLElement,
  source: MediaSource,
  opts: MediaDevelopOptions = {},
): MediaDevelopHandle {
  const developMs = opts.developMs ?? 900;
  const cell: [number, number] = opts.cell ?? [8, 12];

  const canvas = document.createElement("canvas");
  canvas.className = "media-develop__canvas";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    display: "none",
    pointerEvents: "none",
  } satisfies Partial<CSSStyleDeclaration>);
  container.appendChild(canvas);

  // preserveDrawingBuffer keeps a single (scrubbed) draw on screen; during the
  // develop/lens loops the buffer is redrawn every frame regardless.
  const context = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });
  if (context === null) throw new Error("media-develop: WebGL2 unavailable");
  const gl = context;

  const stats: MediaDevelopStats = {
    createdTextures: 0,
    createdBuffers: 0,
    createdPrograms: 0,
    developRuns: 0,
    renderedFrames: 0,
    developing: false,
    lensActive: false,
  };
  const newTexture = (): WebGLTexture => {
    const t = gl.createTexture();
    if (t === null) throw new Error("media-develop: texture alloc failed");
    stats.createdTextures += 1;
    return t;
  };

  // --- program ---
  const compile = (type: number, src: string): WebGLShader => {
    const sh = gl.createShader(type);
    if (sh === null) throw new Error("media-develop: shader alloc failed");
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(`media-develop: shader compile: ${gl.getShaderInfoLog(sh) ?? ""}`);
    }
    return sh;
  };
  const program = gl.createProgram();
  if (program === null) throw new Error("media-develop: program alloc failed");
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`media-develop: link: ${gl.getProgramInfoLog(program) ?? ""}`);
  }
  stats.createdPrograms += 1;
  gl.useProgram(program);

  const u: Uniforms = {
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

  // --- fullscreen quad ---
  const quad = gl.createBuffer();
  if (quad === null) throw new Error("media-develop: buffer alloc failed");
  stats.createdBuffers += 1;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(u.uSource, 0);
  gl.uniform1i(u.uAtlas, 1);
  gl.uniform1fv(u.uBayer, BAYER_8);
  gl.uniform2f(u.uCell, cell[0], cell[1]);

  // --- glyph atlas (built once) ---
  const atlasTex = newTexture();
  {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(cell[0] * scale);
    const ch = Math.round(cell[1] * scale);
    const atlas = document.createElement("canvas");
    atlas.width = cw * DENSITY_GLYPHS.length;
    atlas.height = ch;
    const actx = atlas.getContext("2d");
    if (actx === null) throw new Error("media-develop: atlas 2d unavailable");
    actx.fillStyle = "#fff";
    actx.textAlign = "center";
    actx.textBaseline = "middle";
    actx.font = `${Math.round(ch * 0.92)}px "Fragment Mono", ui-monospace, monospace`;
    for (let i = 0; i < DENSITY_GLYPHS.length; i += 1) {
      actx.fillText(DENSITY_GLYPHS[i], i * cw + cw / 2, ch / 2);
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.uniform1f(u.uGlyphCount, DENSITY_GLYPHS.length);

  // --- source texture ---
  const srcTex = newTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, srcTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let srcInited = false;

  const isVideo = source instanceof HTMLVideoElement;
  const sourceReady = (): boolean =>
    isVideo
      ? (source as HTMLVideoElement).readyState >= 2
      : (source as HTMLImageElement).complete && (source as HTMLImageElement).naturalWidth > 0;

  function uploadSource(): void {
    if (!sourceReady()) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (!srcInited) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      srcInited = true;
    } else if (isVideo) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }
  }

  // --- state ---
  const state = {
    theme: opts.theme ?? "black",
    reduced: opts.reducedMotion ?? false,
    progress: 0,
    lensX: 0,
    lensY: 0,
    lensRadius: 0,
    lensTarget: 0,
    developing: false,
    developStart: 0,
    raf: 0,
  };
  applyThemeUniforms(state.theme);

  function applyThemeUniforms(theme: MediaTheme): void {
    const ink = THEME_INK[theme];
    gl.useProgram(program);
    gl.uniform3f(u.uFg, ink.fg[0], ink.fg[1], ink.fg[2]);
    gl.uniform3f(u.uBg, ink.bg[0], ink.bg[1], ink.bg[2]);
    gl.uniform1f(u.uThemeBlack, ink.black);
  }

  // Reconfigure the backing store + uResolution only when the container box
  // actually changes (observed), never per frame — the render loop below does
  // zero layout reads and allocates nothing.
  function reconfigure(): void {
    const rect = container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(program);
    gl.uniform2f(u.uResolution, rect.width, rect.height);
  }
  const resizeObserver = new ResizeObserver(() => reconfigure());
  resizeObserver.observe(container);
  reconfigure();

  function draw(lensMode: number, cmy: number): void {
    gl.useProgram(program);
    gl.uniform1f(u.uProgress, state.progress);
    gl.uniform1f(u.uLensMode, lensMode);
    gl.uniform1f(u.uCmy, cmy);
    gl.uniform4f(u.uLens, state.lensX, state.lensY, state.lensRadius, state.lensRadius * 0.32);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    stats.renderedFrames += 1;
  }

  const loopActive = (): boolean =>
    state.developing || state.lensRadius > 0.5 || state.lensTarget > 0.5;

  function frame(now: number): void {
    uploadSource();

    // lens radius easing (decays cleanly on leave)
    state.lensRadius += (state.lensTarget - state.lensRadius) * 0.28;

    if (state.developing) {
      const p = clamp01((now - state.developStart) / developMs);
      state.progress = p;
      draw(0, bell(p, 0.84, 0.06));
      if (p >= 1) endDevelop();
    } else if (state.lensRadius > 0.5) {
      state.progress = 1;
      draw(1, 0);
    } else {
      // lens fully decayed: hide canvas, native element resumes
      canvas.style.display = "none";
      stats.lensActive = false;
    }

    if (loopActive()) {
      state.raf = requestAnimationFrame(frame);
    } else {
      state.raf = 0;
    }
  }

  function ensureLoop(): void {
    if (state.raf === 0) state.raf = requestAnimationFrame(frame);
  }

  function beginDevelop(): void {
    if (state.reduced) {
      showReal();
      stats.developRuns += 1;
      opts.onDevelopEnd?.();
      return;
    }
    stats.developRuns += 1;
    stats.developing = true;
    state.developing = true;
    state.developStart = performance.now();
    state.progress = 0;
    canvas.style.display = "block";
    if (isVideo) void (source as HTMLVideoElement).play().catch(() => undefined);
    ensureLoop();
  }

  function endDevelop(): void {
    state.developing = false;
    stats.developing = false;
    state.progress = 1;
    showReal();
    opts.onDevelopEnd?.();
  }

  function showReal(): void {
    canvas.style.display = "none";
  }

  return {
    develop: beginDevelop,
    replay: beginDevelop,
    setProgress(p) {
      // Scrubbing is an explicit hold: stop any running develop/lens loop so it
      // cannot clobber the frozen frame, and take the canvas out of lens mode.
      state.developing = false;
      stats.developing = false;
      if (state.raf !== 0) {
        cancelAnimationFrame(state.raf);
        state.raf = 0;
      }
      state.lensTarget = 0;
      state.lensRadius = 0;
      state.progress = clamp01(p);
      canvas.style.display = state.progress >= 0.999 ? "none" : "block";
      uploadSource();
      if (state.progress < 0.999) draw(0, bell(state.progress, 0.84, 0.06));
    },
    setLens(xCss, yCss) {
      if (state.reduced || state.developing) return;
      state.lensX = xCss;
      state.lensY = yCss;
      state.lensTarget = Math.min(container.clientWidth, container.clientHeight) * 0.26;
      stats.lensActive = true;
      canvas.style.display = "block";
      ensureLoop();
    },
    clearLens() {
      state.lensTarget = 0;
      ensureLoop();
    },
    setTheme(theme) {
      state.theme = theme;
      applyThemeUniforms(theme);
      if (!loopActive() && canvas.style.display === "block") {
        uploadSource();
        draw(0, 0);
      }
    },
    setReduced(value) {
      state.reduced = value;
      if (value) {
        state.developing = false;
        stats.developing = false;
        state.lensTarget = 0;
        state.lensRadius = 0;
        showReal();
      }
    },
    destroy() {
      if (state.raf !== 0) cancelAnimationFrame(state.raf);
      resizeObserver.disconnect();
      gl.deleteTexture(atlasTex);
      gl.deleteTexture(srcTex);
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
      canvas.remove();
    },
    stats: () => ({ ...stats }),
  };
}
