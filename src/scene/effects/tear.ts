import { print } from "../../shared/lettering";
import { isEngineAnimating, readWheelQuiet, scroll, scrollJumpCount } from "../../shared/page-scroll";
import type { Compile, Resources } from "../gl/resources";
import { fragment, RAMP, SNAP_CELL, vertex } from "../shaders/tear";
import { advanceTear, createTearEnvelope, SNAP_SECONDS } from "./tear-envelope";
import { rows } from "./tear-lines";

function glyphs() {
  const strip = document.createElement("canvas");
  strip.width = 32 * RAMP.length;
  strip.height = 32;
  const context = strip.getContext("2d");
  if (!context) return null;
  // Flip the strip here so UNPACK_FLIP_Y_WEBGL stays unchanged for the scene.
  context.setTransform(1, 0, 0, -1, 0, 32);
  context.fillStyle = "#000";
  context.fillRect(0, 0, strip.width, 32);
  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = '400 26px "Fragment Mono", monospace';
  for (let i = 0; i < RAMP.length; i++) context.fillText(RAMP[i], i * 32 + 16, 17);
  return strip;
}

// Text coverage is composited against the exact sRGB values used by the DOM.
function color(style: CSSStyleDeclaration, name: "--paper" | "--ink") {
  const value = style.getPropertyValue(name).trim();
  const hex = value.startsWith("#") ? value.slice(1) : "000000";
  const full = hex.length === 3 ? [...hex].map(c => c + c).join("") : hex;
  return [0, 2, 4].map(i => Number.parseInt(full.slice(i, i + 2), 16) / 255);
}

export function linkTear(gl: WebGL2RenderingContext, compile: Compile, reduced: boolean) {
  const root = document.documentElement;
  const page = document.getElementById("page");
  const dialog = document.getElementById("case-view");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (gl.isContextLost() || reduced || motion.matches || !page || !dialog ||
      !CSS.supports("-webkit-text-fill-color", "transparent")) return null;

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return null;
  return { root, page, dialog, motion, canvas, context, program: compile(vertex, fragment) };
}

export function createTear(resources: Resources, setup: ReturnType<typeof linkTear>) {
  if (!setup) return null;
  const { gl } = resources;
  const { root, page, dialog, motion, canvas, context, program } = setup;
  const vao = resources.vertexArray();
  const coverage = resources.texture();
  const ramp = resources.texture();
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const resolution = uniform("uRes");
  const crop = uniform("uCrop");
  const opacity = uniform("uOpacity");
  const amount = uniform("uAmt");
  const velocity = uniform("uVel");
  const snap = uniform("uSnap");
  const base = uniform("uBase");
  const ink = uniform("uInkCol");

  function upload(source: HTMLCanvasElement) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  let fresh = true;
  let dirty = true;
  let paper: HTMLElement | null = null;
  let box: DOMRect | undefined;
  let width = 0;
  let height = 0;
  let theme: string | undefined;
  let marked = new Set<HTMLElement>();
  const observer = new MutationObserver(() => { dirty = true; });
  void document.fonts.ready.then(() => {
    if (!resources.signal.aborted) fresh = dirty = true;
  });

  function reveal() {
    observer.disconnect();
    for (const element of marked) element.removeAttribute("data-tear");
    marked.clear();
    paper = null;
  }

  // DOM text must become visible even when a lost context never draws again.
  gl.canvas.addEventListener("webglcontextlost", reveal, { once: true, signal: resources.signal });
  resources.defer(() => {
    reveal();
    canvas.width = canvas.height = 1;
  });

  // Type stays fixed while scroll speed and opacity change. Reuse its cropped
  // coverage texture until line breaks, content or the palette change.
  function layOut(host: HTMLElement, w: number, h: number, bounds: DOMRect, ctx: CanvasRenderingContext2D) {
    const lines = rows(host);
    if (!lines.length) return;
    const sx = w / innerWidth;
    const sy = h / innerHeight;
    const left = Math.floor(Math.min(...lines.map(line => line.x)) * sx) - 8;
    const top = Math.floor(Math.min(...lines.map(line => line.y)) * sy) - 8;
    const right = Math.ceil(Math.max(...lines.map(line => line.x + line.w)) * sx) + 8;
    const bottom = Math.ceil(Math.max(...lines.map(line => line.y + line.h)) * sy) + 8;
    canvas.width = right - left;
    canvas.height = bottom - top;
    ctx.setTransform(sx, 0, 0, sy, -left, -top);
    // Default hinting thickens small variable-font weights at the handoff.
    ctx.textRendering = "geometricPrecision";
    const next = new Set<HTMLElement>();
    for (const line of lines) {
      print(ctx, line);
      next.add(line.el);
    }
    upload(canvas);
    gl.uniform4f(crop, left, h - bottom, canvas.width, canvas.height);
    gl.uniform2f(resolution, w, h);
    const palette = getComputedStyle(root);
    gl.uniform3fv(base, color(palette, "--paper"));
    gl.uniform3fv(ink, color(palette, "--ink"));
    if (host !== paper) {
      observer.disconnect();
      observer.observe(host, { subtree: true, childList: true, characterData: true });
    }
    paper = host;
    box = bounds;
    width = w;
    height = h;
    theme = root.dataset.theme;
    dirty = false;
    return next;
  }

  let previous = -1;
  let position = 0;
  let jumps = scrollJumpCount();
  let detail = false;
  let seek = dialog.dataset.seek;
  let drive = createTearEnvelope();

  return (now: number) => {
    const opened = !dialog.hidden;
    const jump = scrollJumpCount();
    const delta = now - previous;
    const changed = scroll.y - position;
    const reset = opened !== detail || seek !== dialog.dataset.seek || scroll.jumped || jump !== jumps ||
      previous < 0 || delta <= 0 || delta > 0.3 || Math.abs(changed) > innerHeight;
    position = scroll.y;
    previous = now;
    detail = opened;
    jumps = jump;
    seek = dialog.dataset.seek;

    // Reader pages use their own type transitions. A jump, an interruption
    // or a return from the reader also cancels any pending glyph snap.
    // The page decoder owns both sets of glyphs during a section change.
    // Release our coverage before it can hide the incoming signs.
    if (opened || reset || motion.matches || page.hasAttribute("data-turning") || root.classList.contains("menu") ||
        root.classList.contains("transferring") || gl.isContextLost()) {
      if (paper) reveal();
      if (drive.amount || Number.isFinite(drive.peakAt) || Number.isFinite(drive.snapAt)) drive = createTearEnvelope();
      return;
    }
    if (!changed && !drive.amount && now - drive.snapAt > SNAP_SECONDS && !paper) return;
    const frame = advanceTear(drive, {
      delta,
      now,
      velocity: changed / delta,
      wheelQuiet: isEngineAnimating() ? readWheelQuiet(now * 1000) : null,
    });
    if (!(frame.amount || frame.snap) || page.classList.contains("registering") || page.classList.contains("unprinted")) {
      if (paper) reveal();
      return;
    }
    const host = page.querySelector<HTMLElement>(".paper");
    if (!host) return reveal();
    const style = getComputedStyle(host);
    const alpha = Number(style.opacity);
    const bounds = host.getBoundingClientRect();
    if (!alpha || !bounds.width || style.visibility === "hidden") return reveal();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const redraw = dirty || paper !== host || theme !== root.dataset.theme || width !== w || height !== h ||
      box?.x !== bounds.x || box.y !== bounds.y || box.width !== bounds.width || box.height !== bounds.height ||
      observer.takeRecords().length > 0;

    // The scene sets premultiplied blending. Prism may have disabled it.
    // Restore bindings even when the new layout has no visible text.
    const blend = gl.isEnabled(gl.BLEND);
    const priorProgram = gl.getParameter(gl.CURRENT_PROGRAM);
    const priorArray = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const unit = gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE9);
    const ninth = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.activeTexture(gl.TEXTURE8);
    const eighth = gl.getParameter(gl.TEXTURE_BINDING_2D);
    try {
      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D, coverage);
      const next = redraw ? layOut(host, w, h, bounds, context) : marked;
      if (!next) return reveal();
      gl.activeTexture(gl.TEXTURE9);
      gl.bindTexture(gl.TEXTURE_2D, ramp);
      if (fresh) {
        const strip = glyphs();
        if (!strip) return reveal();
        upload(strip);
        gl.uniform1i(uniform("uInk"), 8);
        gl.uniform1i(uniform("uRamp"), 9);
        gl.uniform1f(uniform("uCell"), SNAP_CELL);
        fresh = false;
      }
      gl.uniform1f(amount, frame.amount);
      gl.uniform1f(velocity, frame.direction);
      gl.uniform1f(snap, frame.snap);
      gl.uniform1f(opacity, alpha);
      if (!blend) gl.enable(gl.BLEND);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (next !== marked) {
        for (const el of marked) if (!next.has(el)) el.removeAttribute("data-tear");
        for (const el of next) if (!marked.has(el)) el.setAttribute("data-tear", "");
        marked = next;
      }
    } finally {
      if (!blend) gl.disable(gl.BLEND);
      gl.bindVertexArray(priorArray);
      gl.useProgram(priorProgram);
      gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D, eighth);
      gl.activeTexture(gl.TEXTURE9);
      gl.bindTexture(gl.TEXTURE_2D, ninth);
      gl.activeTexture(unit);
    }
  };
}
