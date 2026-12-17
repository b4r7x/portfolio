import type { Cover, LoadingWindow } from "./loader";

// Keep this handler independent of the canvas so a failed animation frame can
// return the page to static links even after the loader has released its memory.
function showStaticPortfolio(): void {
  delete document.documentElement.dataset.ready;
  document.getElementById("content")?.setAttribute("aria-hidden", "true");
  for (const id of ["bar", "index", "content", "case-view", "player"]) {
    const node = document.getElementById(id);
    if (node) node.inert = true;
  }
  const fallback = document.getElementById("fallback")!;
  document.getElementById("startup-error")!.hidden = false;
  fallback.hidden = false;
  fallback.focus({ preventScroll: true });
}

window.addEventListener("startup-failed", showStaticPortfolio, { once: true });

// This classic script runs while the application modules are still in flight.
// Keep the input guard and the static portfolio independent of the drawing.
(function startCover(): void {
  const host = window as LoadingWindow;
  const cover = document.getElementById("cover") as Cover;
  const fallback = document.getElementById("fallback")!;
  const canvas = cover.querySelector("canvas")!;
  const meter = cover.querySelector("div")!;
  const digits = meter.firstElementChild!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const contrast = matchMedia("(forced-colors: active)");
  const still = () => motion.matches || contrast.matches;
  const guard = new AbortController();
  const { signal } = guard;

  let progress = 0;
  let revealing = false;
  let paused = document.hidden;
  let previousFrame: number | undefined;
  let draw: FrameRequestCallback | undefined;
  let frameId = 0;
  let timeout: number | undefined;
  let release: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  function armWatchdog(): void {
    window.clearTimeout(timeout);
    // The watchdog covers startup. Once the scene is ready, only visible
    // animation frames advance the handoff, even if a GPU stall outlasts it.
    if (!paused && !revealing) timeout = window.setTimeout(finish, 14_000);
  }

  function refresh(): void {
    if (draw && !paused && !frameId) frameId = requestAnimationFrame(draw);
  }

  function setPaused(hidden: boolean): void {
    if (paused === hidden) return;
    paused = hidden;
    previousFrame = undefined;
    armWatchdog();
    if (paused) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    } else refresh();
  }

  function finish(): void {
    if (signal.aborted) return;
    guard.abort();
    window.clearTimeout(timeout);
    cancelAnimationFrame(frameId);
    cover.remove();
    canvas.width = 0;
    delete host.revealPortfolio;
    if (!revealing && fallback.hidden) showStaticPortfolio();
    release();
  }

  const inputs = [
    "keydown",
    "wheel",
    "pointerdown",
    "pointermove",
    "pointerup",
    "click",
    "touchstart",
    "touchmove",
    "touchend",
  ] as const;

  function blockInput(event: WindowEventMap[(typeof inputs)[number]]): void {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    event.stopImmediatePropagation();
    if (
      event.type === "wheel" ||
      (event.type === "keydown" && "key" in event && /^(Arrow| |Home|End|Page)/.test(event.key))
    ) {
      event.preventDefault();
    }
  }

  for (const name of inputs) {
    window.addEventListener(name, blockInput, {
      capture: true,
      passive: name !== "wheel" && name !== "keydown",
      signal,
    });
  }

  function reportProgress(value: number): void {
    progress = Math.min(1, value);
    const current = String(Math.round(progress * 100));
    digits.textContent = current;
    cover.setAttribute("aria-valuenow", current);
    armWatchdog();
  }

  window.addEventListener(
    "frame-arrival",
    (event) => {
      const value = (event as CustomEvent<unknown>).detail;
      if (typeof value === "number" && Number.isFinite(value) && value > progress && progress < 1) {
        reportProgress(value);
      }
    },
    { signal },
  );
  window.addEventListener("startup-failed", finish, { signal });
  // A missing entry module cannot signal its own failure.
  window.addEventListener(
    "error",
    (event) => {
      if (!revealing && (event.target instanceof HTMLScriptElement || (event.target === window && event.error))) {
        finish();
      }
    },
    { capture: true, signal },
  );
  window.addEventListener(
    "unhandledrejection",
    ({ reason }) => {
      const message = typeof reason === "string" ? reason : reason?.message;
      if (!revealing && /dynamically imported module|importing a module script/i.test(message)) finish();
    },
    { signal },
  );
  window.addEventListener("pagehide", (event) => (event.persisted ? setPaused(true) : finish()), { signal });
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) setPaused(document.hidden);
    },
    { signal },
  );
  document.addEventListener("visibilitychange", () => setPaused(document.hidden), { signal });

  host.revealPortfolio = () => {
    if (!revealing) {
      revealing = true;
      previousFrame = undefined;
      reportProgress(1);
      if (!draw || still()) finish();
      else refresh();
    }
    return released;
  };

  armWatchdog();
  fallback.hidden = true;
  cover.hidden = false;

  // If a 2D surface cannot be allocated, keep the progress meter and
  // release immediately when the app presents its first frame.
  function stopDrawing(): void {
    draw = undefined;
    canvas.width = 0;
    cover.classList.remove("drawing");
    if (revealing) finish();
  }

  try {
    const context = canvas.getContext("2d");
    if (context) startDrawing(context);
  } catch {
    stopDrawing();
  }

  function startDrawing(output: CanvasRenderingContext2D): void {
    const { sin, cos, abs, min, max, floor, sqrt, PI, ceil } = Math;
    const tau = PI * 2;
    const dark = document.documentElement.dataset.theme === "black";
    const paper = dark ? "#111110" : "#f1f0eb";
    const ink = dark ? "#e9e5dc" : "#1c1c1c";
    const cyan = dark ? "#54e2f1" : "#168ba6";
    const red = dark ? "#ff5361" : "#d11a36";
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    const clamp = (x: number) => min(1, max(0, x));

    function ease(a: number, b: number, x: number): number {
      const t = clamp((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    }

    // Separate random streams keep the craters, ridgelines and reflected
    // waves in the same places when the viewport is rebuilt.
    function seededRandom(seed: number) {
      return () => {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return (seed >>> 0) / 4294967296;
      };
    }

    function createPlate(width: number, height: number): CanvasRenderingContext2D {
      const tile = document.createElement("canvas");
      tile.width = ceil(width);
      tile.height = ceil(height);
      const context = tile.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      return context;
    }

    // Each atlas row is a different ink. Draw with a system font because
    // the first frame must be visible while the portfolio's fonts load.
    const alphabet =
      ".,:;/\\-=^x+*vysz7a3@%8&#0[]<>|{}abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ()124569";
    const atlas = createPlate(alphabet.length * 22, 96);
    atlas.font = "bold 23px monospace";
    atlas.textAlign = "center";
    atlas.textBaseline = "middle";
    for (const [row, tint] of [ink, cyan, red].entries()) {
      atlas.fillStyle = tint;
      for (let j = 0; j < alphabet.length; j++) atlas.fillText(alphabet[j], j * 22 + 11, row * 32 + 15);
    }

    function drawGlyph(
      context: CanvasRenderingContext2D,
      x: number,
      y: number,
      size: number,
      alpha: number,
      column: number,
      row = 0,
    ): void {
      if (alpha < 0.018) return;
      context.globalAlpha = min(1, alpha);
      context.drawImage(
        atlas.canvas,
        column * 22,
        row * 32,
        22,
        32,
        x - 0.5 * size,
        y - 0.727 * size,
        size,
        size * 1.455,
      );
    }

    type Crater = readonly [x: number, y: number, radius: number, depth: number];
    type Grain = { x: number; y: number; z: number; glyph: number; light: number; rate: number };
    type Slice = { y: number; height: number; reach: number; bias: number };
    type SkyMark = { x: number; y: number; phase: number; light: number; glyph: number };
    type CloudDash = { x: number; y: number; light: number; offset: number; phase: number; glyph: number };
    type Reflection = { depth: number; y: number; frequency: number; phase: number; speed: number; force: number };
    type Wave = {
      x: number;
      y: number;
      depth: number;
      phase: number;
      light: number;
      span: number;
      seed: number;
      glyph: number;
    };

    let viewWidth = 0,
      viewHeight = 0;
    let horizon: number;
    let moonX: number, moonY: number, moonRadius: number;
    let glyphScale: number, pixelRatio: number;
    let assembled = 0;
    const moonLitAt = 0.199;

    // Static plates are rebuilt only on resize. The moon's illuminated face
    // is composited once per frame, then reused for the reflected strips.
    let shoreline: CanvasRenderingContext2D, globe: CanvasRenderingContext2D;
    let skyLayer: HTMLCanvasElement;
    let moonPrint: HTMLCanvasElement, cyanPrint: HTMLCanvasElement, redPrint: HTMLCanvasElement;

    // Dust follows the moon's unit circle. The displaced horizontal slices
    // use the same coordinates, independent of the moon's final screen size.
    let dust: Grain[] = [];
    let slices: Slice[] = [];

    // Sky marks use screen coordinates. Reflection strips and wave highlights
    // start at the horizon and increase in depth toward the viewer.
    let stars: SkyMark[] = [];
    let wind: CloudDash[] = [];
    let mist: SkyMark[] = [];
    let reflections: Reflection[] = [];
    let waves: Wave[] = [];

    // Three clipped prints feather the boundary between the lit and dark hemispheres.
    const lightPasses = [0.25, 0.515, 0.791] as const;

    // The lines are part of the image. Each starts at a different point
    // in the reveal, after a delay expressed as a fraction of its duration.
    const moonCode = [
      ["const d=1+.003*r()", 0.069],
      ["x=cos(a)*d", 0],
      ["y=sin(a)*d", 0.148],
      ["z=sqrt(1-q*q)", 0.037],
      ["d=1-abs(sun)", 0.103],
    ] as const;

    // Sample the same impact basins as the moon in the Lake. The hemisphere
    // is lit in orthographic projection. Each sample has an independent
    // amount of ink, including the terrace around an impact.
    function engraveMoon(): void {
      const r = seededRandom(14022017);
      const craters = Array.from(
        { length: 34 },
        (): Crater => [0.82 * (2 * r() - 1), 0.821 * (2 * r() - 1), 0.044 + 0.257 * r() ** 2, 0.13 + 0.47 * r()],
      );
      // Only a few craters can affect each strip of latitude.
      const rows = Array.from({ length: 32 }, (_, i) =>
        craters.filter(([, y, d]) => abs(y - (i - 15.5) / 16) < 1.21 * d + 1 / 32),
      );
      const n = 2 * ceil(min(620, max(186, moonRadius * pixelRatio * 1.06)));
      const sphere = createPlate(n, n),
        radius = n * 0.482;
      sphere.translate(n / 2, n / 2);
      sphere.scale(radius, radius);
      const count = min(37000, max(13700, Math.round((PI * moonRadius * moonRadius) / 5.5)));
      const size = 2.04 / sqrt(count * 0.31);
      const grains = seededRandom(4471);
      for (let i = 0; i < count; i++) {
        const a = tau * r(),
          q = sqrt(r()),
          u = q * cos(a),
          v = q * sin(a),
          z = sqrt(1 - q * q);
        // The camera looks west, so increasing x is screen left.
        const b = grains(),
          k = grains(),
          j = grains();
        const scar = 0.038 * sin(29 * u + 6 * sin(13 * v)) + 0.027 * sin(76 * v + 11 * u) + 0.033 * (j - 0.5);
        let shade = 0.693 + 0.314 * z - 0.377 * u - 0.097 * v + scar + 0.087 * cos(49 * v + 18 * u);
        const strip = rows[floor((v + 1) * 16)];
        for (let l = 0; l < strip.length; l++) {
          const [cx, cy, rad, depth] = strip[l];
          const dx = u - cx,
            dy = v - cy;
          if (abs(dx) > rad * 1.21 || abs(dy) > rad * 1.21) continue;
          const d = (dx * dx + dy * dy) / (rad * rad) + scar * 1.56;
          if (d < 1.17) {
            const rim = ease(0.53, 0.87, d) * ease(1.17, 0.92, d);
            shade += depth * (rim * (0.81 + (0.52 * (dx + dy)) / rad) - 0.91 * ease(0.94, 0.58, d));
          }
        }
        shade = clamp(shade + 0.144 * (b - 0.5));
        const type = floor(clamp(0.78 * shade + 0.58 * j - 0.24) * 22);
        drawGlyph(
          sphere,
          -u,
          v,
          size * (0.71 + 0.766 * k),
          (0.042 + 0.685 * shade ** 1.95) * (0.46 + 0.839 * b),
          type,
        );
      }
      // A broken rim of tiny points, with short spokes at grazing angles.
      for (let i = 0; i < 1955; i++) {
        const a = tau * r(),
          d = 1 + 0.003 * r();
        drawGlyph(sphere, d * cos(a), d * sin(a), size * (0.32 + 0.34 * r()), 0.34 + 0.62 * r(), i % 4 ? 0 : 1);
      }
      moonPrint = sphere.canvas;
      const tint = (color: string) => {
        const mask = createPlate(n, n);
        mask.drawImage(moonPrint, 0, 0);
        mask.globalCompositeOperation = "source-in";
        mask.fillStyle = color;
        mask.fillRect(0, 0, n, n);
        return mask.canvas;
      };
      cyanPrint = tint(cyan);
      redPrint = tint(red);
      globe = createPlate(n, n);
      globe.translate(n / 2, n / 2);
      globe.scale(radius, radius);
      dust = [];
      slices = [];
      for (let i = 0; i < 1784; i++) {
        const a = tau * r(),
          z = r();
        dust.push({ x: cos(a), y: sin(a), z, glyph: floor(12 * r()), light: r(), rate: 0.3 + r() * 0.9 });
      }
      for (let i = 0; i < 94; i++) {
        const y = -0.972 + 1.944 * r();
        const height = 0.002 + r() ** 3 * 0.034,
          reach = r();
        r(); // Preserve the phase sample so the following slices stay aligned.
        slices.push({ y, height, reach, bias: r() - 0.5 });
      }
    }

    // Three ranges stand at different depths. The low pass in the centre
    // leaves a clear channel between the disc and its reflection.
    function drawLandscape(): void {
      const r = seededRandom(90136);
      shoreline = createPlate(viewWidth * pixelRatio, horizon * pixelRatio);
      shoreline.scale(pixelRatio, pixelRatio);
      const ridge = (x: number, depth: number) => {
        const t = x / moonX - 1,
          n = depth + 1;
        const flank = t < 0 ? ease(0.157, 1.14, -t) : ease(0.207, 0.837, t);
        const range = flank * (0.81 + 0.12 * abs(t) + 0.158 * sin(7 * t + n * 5.2) + 0.152 * cos(11.4 * t - 1.42));
        const crest = abs(sin(t * 6.41 + 4.71 * n)) * 0.36 + sin(t * 16.36 + 1.619 * n) * 0.119;
        const crags =
          0.059 * cos(t * 37 + 7 * n) +
          0.031 * sin(t * 111 + 3.1 * n) +
          0.026 * sin(t * 189) +
          0.012 * sin(t * 496);
        return (
          horizon - min(viewHeight * 0.284, viewWidth * 0.27) * range * (0.871 - 0.194 * depth + crest + crags)
        );
      };
      const pine = (x: number, y: number, length: number, light: number) => {
        const bend = r() - 0.5;
        for (let i = 0; i < length * 0.97; i++) {
          const a = r() ** 0.762;
          const d = (r() - 0.5) * a * length * 0.491;
          const dx = d + bend * (1 - a) * 0.16 * length;
          const dy = length * (1 - a) - abs(d) * 0.41;
          drawGlyph(
            shoreline,
            x + dx,
            y - dy,
            glyphScale * (2.78 + 1.96 * r()),
            light * (0.34 + 0.87 * r()),
            r() < 0.4 ? 4 : 5,
          );
        }
      };
      const steps = ceil(viewWidth / (1.27 * glyphScale));
      const columns = new Float32Array(steps + 1);
      for (let d = 0; d < 3; d++) {
        for (let i = 0; i <= steps; i++) columns[i] = ridge((i * viewWidth) / steps, d);
        shoreline.globalAlpha = 1;
        shoreline.beginPath();
        shoreline.moveTo(0, horizon);
        for (let i = 0; i <= steps; i++) shoreline.lineTo((i * viewWidth) / steps, columns[i]);
        shoreline.lineTo(viewWidth, horizon);
        shoreline.closePath();
        shoreline.fillStyle = paper;
        shoreline.fill();
        for (let i = 0; i <= steps; i++) {
          const x = (i * viewWidth) / steps,
            y = columns[i],
            height = horizon - y;
          if (height < 1) continue;
          const slope = (columns[max(0, i - 3)] - columns[min(i + 3, steps)]) / (glyphScale * 6);
          const light = clamp(0.39 + (0.46 - 0.1 * d) * (x < moonX ? -1 : 1) * slope);
          const bank = 0.165 + 0.122 * d;
          const seed = r(),
            u = (x * 7) / viewWidth + d;
          const mark = bank * (0.56 + 0.86 * light);
          for (let j = 0; j < height / (9 * glyphScale); j++) {
            const l = r() ** 1.84;
            const a = l * height,
              dx = a * (0.13 * sin(21 * u) + 0.37 * sin(5 * u)) + 0.009 * height * cos(a * 0.32);
            const m = 1 + 0.64 * cos((a + 0.5 * dx) * 0.18 + 13 * sin(7 * u));
            drawGlyph(
              shoreline,
              x + dx,
              y + a,
              glyphScale * (3.52 + r() * 3.43),
              mark * (0.15 + 0.81 * seed) * m * (1 - 0.89 * l),
              j % 4 ? floor(r() * 14) : 4,
            );
          }
          drawGlyph(shoreline, x, y, glyphScale * (3 + 1.45 * r()), mark * (0.47 + 0.855 * r()), floor(r() * 8));
          if (d === 2 && r() < 0.25) {
            pine(x, y + height * 0.065, min(height * 0.374, glyphScale * 76) * (0.19 + 0.93 * r()), 0.64);
          }
        }
      }
      // Go from the far shoreline into isolated clumps of dark conifers.
      for (let i = 0; i < 367; i++) {
        const side = i % 2 ? 1 : -1,
          d = 0.14 + 0.9 * sqrt(r());
        const length =
          (0.21 + 0.96 * r() ** 2) *
          min(viewHeight * 0.151, viewWidth * 0.14) *
          d *
          (0.87 + 0.51 * sin(27 * d + side));
        pine(moonX * (1 + side * d), horizon + 0.074 * length, length, 0.27 + r() * 0.55);
      }
      for (let i = 0; i < viewWidth * 2.9; i++) {
        const x = viewWidth * r(),
          d = abs(x / moonX - 1);
        const y = horizon - (1 + 5 * r() ** 3) * glyphScale * (1 + 1.34 * d);
        drawGlyph(
          shoreline,
          x,
          y,
          glyphScale * (3 + r() * 5),
          (0.041 + 0.413 * r() ** 3) * ease(0.025, 0.431, d),
          6,
        );
      }
      // High, stretched clouds are made of dashes. The thin streaks move
      // separately over the lit horizon, giving the foreground parallax.
      wind = [];
      stars = [];
      mist = [];
      const sky = createPlate(viewWidth * pixelRatio, horizon * pixelRatio);
      sky.scale(pixelRatio, pixelRatio);
      for (let i = 0; i < min(2401, (viewWidth * horizon) / 258); i++) {
        const x = r() * viewWidth,
          y = r() * horizon,
          a = r();
        if (a > 0.829) stars.push({ x, y, phase: r(), light: (a - 0.82) * 3.2, glyph: a > 0.99 ? 10 : 1 });
        else drawGlyph(sky, x, y, glyphScale * (2.3 + 3.14 * r()), a * a * 0.498, r() < 0.21 ? 10 : 0);
      }
      for (let i = 0; i < 27; i++) {
        const side = i % 2 ? 1 : -1;
        const base = moonX * (1 + side * (0.42 + 0.58 * r())),
          length = viewWidth * (0.147 + 0.439 * r()),
          y = horizon * (0.166 + 0.755 * r());
        const phase = r() * tau;
        const near = r();
        for (let j = 0; j < length * 0.514; j++) {
          const v = r() - 0.5,
            x = base + length * v;
          const dy =
            glyphScale *
            (cos(phase + v * 5) * 17 +
              8 * sin(8 * v + phase) +
              2.4 * sin(v * 20 + phase) +
              r() ** 3 * 29 +
              v * 22);
          const light = (1 - 4 * v * v) * near * (0.034 + 0.512 * r() ** 3);
          if (j % 7 === 0) wind.push({ x, y: y + dy, light, offset: v, phase, glyph: 6 });
          else drawGlyph(sky, x, y + dy, glyphScale * (3.13 + r() * 5), light, r() > 0.18 ? 6 : 1);
        }
      }
      for (let j = 0; j < 225; j++) {
        const side = j % 2 ? 1 : -1;
        const x = moonX + moonRadius * (0.34 + 0.81 * r()) * side;
        const y = horizon - moonRadius * (0.11 + 0.45 * r() ** 2);
        mist.push({ x, y, glyph: floor(r() * 11), light: r(), phase: r() });
      }
      skyLayer = sky.canvas;
    }

    function layout(): void {
      viewWidth = max(1, innerWidth);
      viewHeight = max(1, innerHeight);
      moonX = viewWidth * 0.5;
      const portrait = viewWidth / viewHeight < 0.88;
      horizon = viewHeight * (portrait ? 0.598 : 0.644);
      moonRadius = min(viewHeight * (portrait ? 0.244 : 0.256), viewWidth * 0.365);
      moonY = horizon - moonRadius * 1.059;
      glyphScale = min(1.69, max(0.71, min(viewWidth / 948, viewHeight / 852)));
      pixelRatio = min(2, devicePixelRatio || 1, sqrt(3270000 / max(1, viewWidth * viewHeight)));
      canvas.width = Math.round(viewWidth * pixelRatio);
      canvas.height = Math.round(viewHeight * pixelRatio);
      output.setTransform(canvas.width / viewWidth, 0, 0, canvas.height / viewHeight, 0, 0);
      meter.style.top = horizon + 0.665 * (viewHeight - horizon) + "px";
      const r = seededRandom(2312);
      reflections = [];
      waves = [];
      const n = ceil((viewHeight - horizon) / max(1.02, glyphScale * 1.18));
      for (let i = 0; i < n; i++) {
        const d = (i + 0.5) / n;
        const y = d * (viewHeight - horizon),
          z = 1 / (d + 0.15);
        reflections.push({ depth: d, y, frequency: z, phase: tau * r(), speed: 0.87 + r(), force: r() });
        r(); // Each strip consumes four samples before the wave highlights begin.
      }
      for (let i = 0; i < min(4300, ((viewHeight - horizon) * viewWidth) / (96 * glyphScale * glyphScale)); i++) {
        const d = r() ** 1.85,
          f = r() * 2 - 1;
        const y = d * (viewHeight - horizon),
          x = moonX * f;
        waves.push({
          x,
          y,
          depth: d,
          phase: r() * 7,
          light: r() ** 2,
          span: r(),
          seed: r(),
          glyph: floor(r() * 14),
        });
      }
      engraveMoon();
      drawLandscape();
    }

    function lightMoon(time: number, phase: number, opening: number): number {
      // A waxing moon. The terminator is the projection of a meridian of
      // the sphere. The angle of the incoming light follows real work.
      const sun = cos(PI * (0.291 + 0.709 * (0.23 * phase + 0.77 * ease(0.356, 0.973, phase))));
      const gap = 0.023 * (1 - abs(sun));
      const face = globe;
      const length = 1 / 0.482;
      const n = moonPrint.width;
      face.clearRect(-1.1, -1.1, 2.2, 2.2);
      const print = (alpha: number) => {
        face.globalAlpha = alpha;
        face.drawImage(moonPrint, -length / 2, -length / 2, length, length);
      };
      print(0.174);
      const flicker = time * 1.704;
      for (let j = 0; j < lightPasses.length; j++) {
        const meridian = sun + (0.029 + gap) * (j - 1);
        face.save();
        face.beginPath();
        face.moveTo(1.05, -1.04);
        face.lineTo(1.05, 1.04);
        for (let i = 141; i >= 0; i--) {
          const a = (PI * i) / 141;
          const t = -cos(a),
            dy = sin(a);
          const noise = 0.008 * sin(12.1 * t + flicker) + 0.013 * sin(23 * t - flicker) + 0.006 * sin(83 * t);
          face.lineTo(dy * (meridian + noise), t);
        }
        face.closePath();
        face.clip();
        print(lightPasses[j]);
        face.restore();
      }
      // The illuminated edge decodes. Fragments slide along latitude
      // toward their assigned cells instead of snowing across the frame.
      const weight = 0.97 * ease(1, 0.79, abs(sun));
      if (weight > 0) {
        const ch = floor(time * 13);
        for (let i = 0; i < 720; i++) {
          const q = dust[i],
            k = (i + 0.5) / 720;
          const a = PI * k;
          const y = -cos(a),
            x = sin(a) * sun;
          const flight = q.z * q.z,
            drift = sin(flicker + q.y * 25);
          const away = flight * (0.088 + 0.133 * drift + 0.145 * sin(9 * y - flicker));
          const dx = away * sin(a);
          const code = q.z > 0.33 ? (i + ch) % 20 : q.glyph;
          drawGlyph(
            face,
            x - dx,
            y,
            ((3.7 + 4 * q.rate) * glyphScale) / moonRadius,
            weight * (1 - 0.81 * flight) * (0.15 + 0.73 * q.light),
            code,
          );
        }
      }
      // A few adjacent rows lose registration at the moving boundary.
      const burst = (1 - ease(0.0, 0.214, abs((time % 1.33) - 0.411))) * (1 - ease(0, 0.35, opening));
      const jump = 1 - ease(0.016, 0.16, abs(opening - 0.198));
      const strength = max(burst * 0.766, jump);
      const y0 = 0.56 * sin(3.71 * time + 0.873);
      for (let i = 0; i < slices.length; i++) {
        const q = slices[i];
        const near = 1 - ease(0.034, 0.32, abs(y0 - q.y));
        const force = max(strength * near, jump * (0.31 + q.reach * 0.69));
        if (force < 0.048) continue;
        const base = (q.y / length + 0.5) * n;
        const height = max(1, (q.height * n) / length);
        const slip = force * (q.bias * 0.27 + 0.067 * cos(6 * time));
        face.clearRect(-1.075, q.y, 2.15, q.height);
        const pass = (sheet: HTMLCanvasElement, x: number, alpha: number) => {
          face.globalAlpha = alpha;
          face.drawImage(sheet, 0, base, n, height, -length * 0.5 + slip + x, q.y, length, q.height);
        };
        const offset = force * 0.047;
        pass(cyanPrint, -offset, 0.69 * force);
        pass(redPrint, offset, 0.72 * force);
        pass(moonPrint, 0, 0.834);
      }
      // Write the incoming surface along the night edge. The rows are
      // excerpts of this drawing code. Each letter settles into the rock.
      const inscription =
        ease(0.236, 0.374, phase) * (1 - ease(0.652, 0.825, phase)) * (1 - ease(0, 0.18, opening));
      if (inscription > 0) {
        const cell = min(0.078, (8.42 * glyphScale) / moonRadius);
        const y0 = 0.259 - 0.536 * ease(0.321, 0.76, phase);
        for (let i = 0; i < moonCode.length; i++) {
          const [line, lag] = moonCode[i];
          const y = y0 + (i - 2) * cell * 1.47;
          const edge = sqrt(max(0, 1 - y * y));
          const x0 = sun * edge - 0.026;
          const t = clamp((inscription - lag) * 1.163);
          for (let j = 0; j < line.length; j++) {
            const flight = 1 - ease(0, 0.548, t - (0.537 * j) / line.length);
            const x = x0 - cell * (line.length - j) - 0.22 * flight;
            if (x < -edge + 0.008 || flight >= 1) continue;
            const ch = flight > 0.24 ? (i + j + floor(time * 13)) % 22 : alphabet.indexOf(line[j]);
            const light = ease(-edge, -edge + 0.19, x) * (0.684 + 0.29 * sin(0.647 * j + 2.7 * time));
            drawGlyph(face, x, y, cell * 1.32, light * (1 - flight), ch);
          }
        }
      }
      // Composite the paper and its print as one surface during the
      // handoff. Two translucent layers would dim the real moon twice.
      face.globalAlpha = 1;
      face.globalCompositeOperation = "destination-over";
      face.fillStyle = paper;
      face.beginPath();
      face.arc(0, 0, 0.997, 0, tau);
      face.fill();
      face.globalCompositeOperation = "source-over";
      return sun;
    }

    function drawMoon(
      time: number,
      opening: number,
      sun: number,
      x: number,
      y: number,
      radius: number,
      alpha: number,
    ): void {
      output.save();
      output.translate(x, y);
      const tilt = -0.146 * (1 - opening) - 0.048 * sin(time * 0.8) * (1 - opening);
      output.rotate(tilt);
      output.globalAlpha = alpha;
      const span = radius / 0.482;
      output.drawImage(globe.canvas, -span * 0.5, -span * 0.5, span, span);
      // Escaping grains describe the same circular limb at different
      // depths. Light slides around it as the source is assembled.
      const slip = (1 - ease(0.015, 0.148, abs((time % 1.33) - 0.411))) * (1 - opening);
      for (const q of dust) {
        const trail = q.z ** 3;
        const f = 0.5 + 0.5 * cos(q.rate * 4 + q.x * 16 + q.y * 21 - time * 3.71);
        const dist = radius * (1 + trail * (0.51 + 0.16 * f) + 0.007 * slip);
        const d = dist * (1 + opening * q.z * 0.13);
        const dy = q.y * d;
        const strength =
          0.82 * (0.32 + 0.68 * f) * (1 - trail) * (0.21 + 0.74 * ease(sun - 0.11, sun + 0.15, q.x));
        drawGlyph(output, q.x * d, dy, glyphScale * (2.08 + 3.46 * q.rate), alpha * strength * q.light, q.glyph);
      }
      output.restore();
    }

    function drawWater(time: number, opening: number, alpha: number): void {
      const size = globe.canvas.width;
      const ripple = 6.9 * time;
      const travel = ease(0, 0.84, opening);
      // Trace a virtual reflected ray per strip. The distant surface sees
      // thin, fast glints. Closer waves stretch the image, breaking its edges.
      for (const f of reflections) {
        const d = f.depth,
          swell = sin(f.frequency * 16 + time * 2.7 + 0.51 * cos(f.frequency * 17 - ripple * 0.33));
        const side = sin(f.frequency * 26 - time * 2.3) + 0.46 * cos(f.frequency * 57 + time);
        const tremor = sin(f.phase + time * f.speed * 2);
        const y = horizon + f.y;
        const dx = (2.97 + 16 * d) * glyphScale * (0.89 * side + 0.74 * tremor);
        const q = f.y / (viewHeight - horizon) + 0.031 + 0.061 * swell + 0.042 * tremor;
        const row = clamp(0.983 - q * 0.98);
        const bright = (0.341 + 0.658 * (0.5 + 0.5 * tremor) ** 3) * (0.69 + 0.31 * swell);
        const dim = 0.98 - 0.91 * ease(0.29, 0.82, d);
        if (f.force < 0.06 + 0.39 * d) continue;
        const reach = 2.078 * moonRadius * (0.93 + 0.37 * d + 0.165 * side);
        const width = reach * (1 + travel * 0.76);
        const x = moonX + dx - width * 0.5 + travel * moonX * 0.41 * side;
        const at = min(size - 6, floor(row * size));
        output.globalAlpha = bright * dim * alpha;
        output.drawImage(globe.canvas, 0, at, size, 4, x, y, width, (1.13 + 1.53 * f.force) * glyphScale);
      }
      output.fillStyle = ink;
      for (const q of waves) {
        const { x, y, depth: d, phase, light, span, seed, glyph: ch } = q;
        const depth = 1 / (0.21 + d);
        const swell = sin(depth * 19 + time * 3.24 + x * 0.012 + sin(x * 0.029 - depth * 5 + time));
        const ray = sin(x * 0.008 + phase + time * (1.9 + seed));
        const foam = clamp(0.55 * swell + 0.45 * ray);
        const dy = glyphScale * (1 + d * 4.52) * swell;
        const dx = glyphScale * (3 + 12 * d) * ray;
        const px = moonX + x + dx + travel * (x * 0.34 + Math.sign(x) * viewWidth * 0.164 * seed);
        const py = horizon + y + dy + travel * d * viewHeight * 0.21;
        const center = 1 - ease(0.17, 0.79, abs(x / moonRadius));
        const shine = 0.12 + 0.74 * center * (0.5 + 0.5 * sin(time * 0.91 + x * 0.013));
        const shadow = 1 - 0.94 * center * ease(0.445, 0.648, d);
        const opacity = alpha * (0.04 + shine * 0.294 + 0.591 * foam) * (0.144 + 0.856 * light) * shadow;
        if (phase < 2.8) {
          output.globalAlpha = opacity;
          output.fillRect(px, py, glyphScale * (1 + span * span * (14 + 49 * d)) * foam, 0.57 + 1.16 * light);
        } else drawGlyph(output, px, py, (3.8 + 3.57 * seed + 4.4 * d) * glyphScale, opacity, ch);
      }
    }

    function drawFrame(time: number, phase: number, opening: number): void {
      const target = cover.orbit;
      const pan = ease(0.014, target ? 0.653 : 0.812, opening);
      const fade = 1 - ease(target ? 0.45 : 0.321, 0.912, opening);
      const tideAlpha = 1 - ease(0.093, 0.794, opening);
      const x = mix(moonX, target?.[0] ?? moonX, pan);
      const y = mix(moonY + (1 - phase) * moonRadius * 0.054, target?.[1] ?? moonY - moonRadius * 0.048, pan);
      const r = mix(moonRadius * (1 + 0.013 * cos(time * 1.1)), target?.[2] ?? moonRadius * 0.846, pan);
      const alpha = target ? 1 - ease(0.595, 0.984, opening) : 1 - ease(0.08, 0.614, opening);
      const sun = lightMoon(time, phase, opening);
      output.clearRect(0, 0, viewWidth, viewHeight);
      output.globalAlpha = fade;
      output.fillStyle = paper;
      output.fillRect(0, 0, viewWidth, viewHeight);
      if (fade > 0) {
        output.drawImage(skyLayer, 0, 0, viewWidth, horizon);
        for (const q of stars) {
          const a = 0.43 + 0.53 * sin(time * 1.49 + q.phase * 64) ** 2;
          drawGlyph(
            output,
            q.x + time * 0.414,
            q.y,
            glyphScale * (3.46 + q.phase * 5.1),
            a * q.light * fade,
            q.glyph,
          );
        }
        for (const q of wind) {
          const dx = 16 * glyphScale * sin(q.phase + time * 0.52 + q.offset);
          drawGlyph(output, q.x + dx, q.y, glyphScale * (3.5 + 3 * q.offset), fade * q.light, q.glyph);
        }
      }
      drawMoon(time, opening, sun, x, y, r, alpha);
      if (tideAlpha > 0.0) {
        output.globalAlpha = tideAlpha;
        output.drawImage(
          shoreline.canvas,
          -pan * moonX * 0.57,
          horizon * pan * 0.21,
          viewWidth * (1 + pan * 0.57),
          horizon,
        );
        for (const q of mist) {
          const x = q.x + sin(7 * q.phase + time) * moonRadius * 0.088;
          const a = q.light ** 2 * (0.33 + 0.21 * sin(time * 1.8 + q.phase * 30));
          drawGlyph(output, x, q.y, glyphScale * (2 + 5 * q.phase), tideAlpha * a, q.glyph);
        }
        drawWater(time, opening, tideAlpha);
      }
      output.globalAlpha = 1;
      // Keep 100% legible until the moon is fully lit.
      if (opening > 0) meter.style.opacity = String(1 - ease(moonLitAt, 0.45, opening));
    }

    let elapsed = 0;
    let revealElapsed = 0;

    function tick(now: number): void {
      frameId = 0;
      if (signal.aborted || paused || !draw) return;
      const quiet = still();
      // Start on a painted 100% frame. A long gap between callbacks must
      // never swallow the pan, the fade or the alignment with the real moon.
      const step = previousFrame === undefined ? 0 : min(revealing ? 50 : 120, max(0, now - previousFrame));
      previousFrame = now;
      elapsed += step;
      if (revealing) revealElapsed += step;
      const opening = revealElapsed / 656;
      if (opening >= 1 || (quiet && revealing)) {
        finish();
        return;
      }
      if (contrast.matches) return;
      try {
        if (viewWidth !== max(1, innerWidth) || viewHeight !== max(1, innerHeight)) layout();
        assembled += (progress - assembled) * (1 - Math.exp(-step * 0.011));
        const phase = quiet ? 1 : max(assembled, ease(0, moonLitAt, opening));
        drawFrame(quiet ? 0 : elapsed * 0.001, phase, opening);
        cover.classList.add("drawing");
      } catch {
        stopDrawing();
        return;
      }
      if (!quiet) refresh();
    }

    window.addEventListener("resize", refresh, { signal });
    motion.addEventListener("change", refresh, { signal });
    contrast.addEventListener("change", refresh, { signal });
    draw = tick;
    tick(performance.now());
  }
})();
