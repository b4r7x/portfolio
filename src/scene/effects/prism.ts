import type { Compile, Resources } from "../gl/resources";
import { flow, plane, separation } from "../shaders/prism";

const CELLS_PER_HEIGHT = 30;
const LEAP_CELLS = 8;
const EDGE_PX = 1.5;
const CHROMA = { dark: 1.2, light: 0.42 };
const RELAXATION = 0.965;
const MOUSE_FADE = 0.95;
const POINTER_STRENGTH = 80 / 1_440;
const DISPLACEMENT_PX = 12;
const SHIFT_PX = 3.6;
const ENERGY_EPSILON = 0.004;

export function linkPrism(gl: WebGL2RenderingContext, compile: Compile, reduced: boolean) {
  if (reduced || matchMedia("(prefers-reduced-motion: reduce)").matches || !gl.getExtension("EXT_color_buffer_float")) return null;
  return { simulation: compile(plane, flow), print: compile(plane, separation) };
}

// Texture units 4 and 5 alternate between the previous and next displacement
// fields. Unit 6 holds the full-resolution scene only while a trail is alive.
export function prism(resources: Resources, programs: ReturnType<typeof linkPrism>) {
  if (!programs) return null;
  const { gl } = resources;
  const { simulation, print } = programs;
  const gridUniform = (name: string) => gl.getUniformLocation(simulation, name);
  const inkUniform = (name: string) => gl.getUniformLocation(print, name);
  const field = {
    grid: gridUniform("uGrid"),
    resolution: gridUniform("resolution"),
    mouse: gridUniform("uMouse"),
    movement: gridUniform("uDeltaMouse"),
    pressure: gridUniform("uMouseMove"),
    relaxation: gridUniform("uRelaxation"),
    size: gridUniform("uGridSize"),
    distance: gridUniform("uDistance"),
  };
  const split = {
    scene: inkUniform("tDiffuse"),
    grid: inkUniform("uGrid"),
    scale: inkUniform("uGridScale"),
    displacement: inkUniform("uDisplacementScale"),
    shift: inkUniform("uShiftScale"),
    reach: inkUniform("uReach"),
    chroma: inkUniform("uChroma"),
    ink: inkUniform("uInkCol"),
    paper: inkUniform("uBase"),
  };

  const empty = resources.vertexArray();
  const depth = resources.renderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);

  function target(unit: number, scene: boolean) {
    const framebuffer = resources.framebuffer();
    const texture = resources.texture();
    const filter = scene ? gl.LINEAR : gl.NEAREST;
    function bind() {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    }
    bind();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (scene) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    return { framebuffer, bind, unit };
  }

  const grids = [target(4, false), target(5, false)];
  const scene = target(6, true);
  let current = 0;
  let width = 0;
  let height = 0;
  let grid = 0;
  let cell = 0;
  let pressure = 0;
  let dx = 0;
  let dy = 0;
  let x = 0;
  let y = 0;
  let lastX = 0;
  let lastY = 0;
  let tracking = false;
  let stale = false;
  let cold = true;
  let stamp = 0;
  let drawing = false;

  function erase() {
    for (const { framebuffer } of grids) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    dx = dy = pressure = 0;
    stale = false;
  }

  function resize() {
    width = gl.drawingBufferWidth;
    height = gl.drawingBufferHeight;
    cell = Math.min(innerHeight / CELLS_PER_HEIGHT, innerWidth / 15);
    grid = Math.ceil(Math.max(innerWidth, innerHeight) / cell);
    for (const surface of grids) {
      surface.bind();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, grid, grid, 0, gl.RGBA, gl.HALF_FLOAT, null);
    }
    scene.bind();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    erase();
    tracking = false;
  }

  function pointer(event: PointerEvent) {
    if (!event.isPrimary || event.pointerType === "touch") return;
    x = event.clientX;
    y = event.clientY;
    if (!tracking) {
      lastX = x;
      lastY = y;
      tracking = true;
    }
  }

  function leave() {
    tracking = false;
  }

  // The page clock stops in a hidden tab. Clear the retained displacement
  // on the next draw, keeping any new pointer samples received on return.
  function suspend() {
    leave();
    stale = pressure > 0;
  }

  const options = { passive: true, signal: resources.signal };
  window.addEventListener("pointermove", pointer, options);
  window.addEventListener("pointerdown", pointer, options);
  window.addEventListener("pointerup", event => {
    if (event.pointerType !== "mouse") leave();
  }, options);
  window.addEventListener("touchend", leave, options);
  window.addEventListener("blur", suspend, options);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspend();
  }, options);
  document.addEventListener("pointerleave", leave, options);

  function begin(now: number) {
    // Defer both grids and the full-size colour buffer until the first
    // mouse or pen event. Touch-only sessions never allocate their storage.
    if (!width && !tracking) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return;
    }
    if (width !== gl.drawingBufferWidth || height !== gl.drawingBufferHeight) resize();
    else if (stale) erase();
    const frames = Math.max(0.15, Math.min(0.05, now - stamp) * 60);
    stamp = now;
    if (tracking && (x !== lastX || y !== lastY)) {
      if (Math.hypot(x - lastX, y - lastY) >= LEAP_CELLS * cell) {
        dx = dy = 0;
      } else {
        dx = (x - lastX) * POINTER_STRENGTH;
        dy = (lastY - y) * POINTER_STRENGTH;
        pressure = 1;
      }
      lastX = x;
      lastY = y;
    }

    drawing = cold || pressure > ENERGY_EPSILON;
    if (!drawing) {
      if (pressure) {
        erase();
        tracking = false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return;
    }

    cold = false;
    const extent = grid * cell;
    const fade = MOUSE_FADE ** frames;
    const relax = RELAXATION ** frames;
    pressure *= fade;
    dx *= relax;
    dy *= relax;
    gl.useProgram(simulation);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(empty);
    gl.viewport(0, 0, grid, grid);
    gl.bindFramebuffer(gl.FRAMEBUFFER, grids[1 - current].framebuffer);
    gl.uniform1i(field.grid, grids[current].unit);
    gl.uniform2f(field.resolution, grid, grid);
    gl.uniform2f(field.mouse, x / extent, y / extent);
    gl.uniform2f(field.movement, dx, dy);
    gl.uniform1f(field.pressure, pressure);
    gl.uniform1f(field.relaxation, relax);
    gl.uniform1f(field.size, grid);
    gl.uniform1f(field.distance, 6);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    current = 1 - current;
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.framebuffer);
  }

  function finish(ink: readonly number[], paper: readonly number[], dark: boolean) {
    if (!drawing) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(print);
    gl.bindVertexArray(empty);
    gl.uniform1i(split.scene, scene.unit);
    gl.uniform1i(split.grid, grids[current].unit);
    gl.uniform2f(split.scale, innerWidth / (grid * cell), innerHeight / (grid * cell));
    gl.uniform2f(split.displacement, DISPLACEMENT_PX / innerWidth, DISPLACEMENT_PX / innerHeight);
    gl.uniform2f(split.shift, SHIFT_PX / innerWidth, SHIFT_PX / innerHeight);
    gl.uniform2f(split.reach, EDGE_PX / innerWidth, EDGE_PX / innerHeight);
    gl.uniform3f(split.ink, ink[0], ink[1], ink[2]);
    gl.uniform3f(split.paper, paper[0], paper[1], paper[2]);
    gl.uniform1f(split.chroma, dark ? CHROMA.dark : CHROMA.light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { begin, finish };
}
