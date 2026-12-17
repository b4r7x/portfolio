import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const viewport = { width: 1440, height: 900 };
const dpr = 2;
const trials = 3;
const budget = { p95: 12, max: 20 };
const failures = [];

// A healthy context can still show a frozen frame. Count large particle draws
// separately from the browser clock, without reading pixels or forcing a GPU sync.
function observeScene(theme) {
  localStorage.setItem("paper-f", theme);
  const marksPerScene = 204_288;
  const scene = { draws: 0, musicDraws: 0, worlds: new Set(), longTasks: [] };
  window.sceneMetrics = scene;
  // A failed worker can leave an apparently healthy scene generated on the
  // main thread. Time the delivery of the complete stage without copying it.
  window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      const start = performance.now();
      this.addEventListener("message", ({ data }) => {
        if (!(data instanceof Map) || data.size !== 11) return;
        let meshBytes = 0;
        for (let id = 0; id < 11; id++) {
          const entry = data.get(id);
          if (!(entry?.marks instanceof Float32Array) || entry.marks.length !== marksPerScene * 8 ||
              !(entry.surfaces instanceof Float32Array)) return;
          meshBytes += entry.surfaces.byteLength;
        }
        scene.meshBytes = meshBytes;
        scene.workerMs = performance.now() - start;
      });
    }
  };
  new PerformanceObserver((batch) => {
    for (const task of batch.getEntries()) scene.longTasks.push([task.startTime, task.duration]);
  }).observe({ type: "longtask", buffered: true });

  const gl = WebGL2RenderingContext.prototype;
  // The scene shader receives its two world IDs in dial.yz and the amount
  // of measured music in score.w. A silent track or skipped world would make
  // the workload lighter even if every input reached its destination.
  const uniforms = new WeakMap();
  const lookup = gl.getUniformLocation;
  gl.getUniformLocation = function (program, name) {
    const location = lookup.call(this, program, name);
    if (location) uniforms.set(location, name);
    return location;
  };
  let reacting = false, from, to;
  const upload = gl.uniform4fv;
  gl.uniform4fv = function (location, values) {
    const name = uniforms.get(location);
    if (name === "dial") {
      from = values[1];
      to = values[2];
    }
    if (name === "score") reacting = values[3] > 0.1;
    upload.apply(this, arguments);
  };
  // A transition also draws all marks into a transform feedback buffer.
  // Track the discard switch here instead of querying GPU state per frame.
  let discard = false;
  for (const name of ["enable", "disable"]) {
    const change = gl[name];
    gl[name] = function (cap) {
      if (cap === this.RASTERIZER_DISCARD && this.canvas.id === "etch") discard = name === "enable";
      change.call(this, cap);
    };
  }
  const draw = gl.drawArrays;
  gl.drawArrays = function (mode, first, count) {
    draw.call(this, mode, first, count);
    if (mode === this.POINTS && count === marksPerScene && !discard && this.canvas.id === "etch" && !this.isContextLost()) {
      scene.from = from;
      scene.to = to;
      scene.worlds.add(from).add(to);
      scene.firstDraw ??= performance.now();
      if (scene.restored) scene.redraw ??= performance.now();
      scene.draws++;
      if (reacting) scene.musicDraws++;
    }
  };
}

async function checkGraphics(page, theme) {
  const renderer = await page.evaluate(({ width, height, dpr, theme }) => {
    const canvas = document.querySelector("#etch");
    if (document.hidden || document.documentElement.dataset.theme !== theme ||
        innerWidth !== width || innerHeight !== height || devicePixelRatio !== dpr ||
        canvas.clientWidth !== width || canvas.clientHeight !== height) {
      throw new Error("Unexpected viewport, theme or hidden page");
    }
    const gl = canvas.getContext("webgl2");
    if (!gl || !window.sceneMetrics.draws || gl.isContextLost() || gl.getError() !== gl.NO_ERROR ||
        gl.drawingBufferWidth !== width * dpr || gl.drawingBufferHeight !== height * dpr) {
      throw new Error("Expected an active full-resolution WebGL2 scene on #etch");
    }
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  }, { ...viewport, dpr, theme });
  if (!renderer || /swiftshader|llvmpipe|software|lavapipe/i.test(renderer)) {
    throw new Error(`Hardware acceleration required. Detected ${renderer ?? "unknown renderer"}.`);
  }
  return renderer;
}

// All intervals stay in the page until the gesture and its tail are complete.
// The driver supplies input only. Capture the first slow frame too.
async function measure(page, label, trial, action) {
  const meter = await page.evaluateHandle(async () => {
    const intervals = [];
    const start = scrollY;
    let previous = start;
    let moving = 0;
    let peak = 0;
    let last = await new Promise(requestAnimationFrame);
    const before = window.sceneMetrics.draws;
    const musicBefore = window.sceneMetrics.musicDraws;
    function tick(now) {
      const dt = now - last;
      const y = scrollY;
      if (dt > 0) {
        intervals.push(dt);
        if (previous !== y) moving++;
        peak = Math.max(peak, Math.abs(y - previous) * 1000 / dt);
      }
      last = now;
      previous = y;
      frame = requestAnimationFrame(tick);
    }
    let frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      const { draws, musicDraws } = window.sceneMetrics;
      return { intervals, moving, peak, start, end: scrollY, draws: draws - before, musicDraws: musicDraws - musicBefore };
    };
  });
  try {
    const started = performance.now();
    await action();
    // Include the end of short transitions. A fixed window makes all three
    // repeats comparable and bounds the amount of stationary time sampled.
    await wait(Math.max(0, 2000 - (performance.now() - started)));
    const { intervals, ...result } = await meter.evaluate((stop) => stop());
    intervals.sort((a, b) => a - b);
    const frames = intervals.length;
    const median = intervals[Math.floor(frames / 2)];
    const p95 = intervals[Math.floor(frames * 0.95)];
    const max = intervals.at(-1);
    const over20 = intervals.filter((dt) => dt > budget.max).length;
    const sample = { label, trial, warmup: trial === 0, frames, median, p95, max, over20, ...result };
    console.log(JSON.stringify(sample));
    if (frames < 180 || median < 7.5 || median > 9.2 || result.draws < frames - 2) {
      throw new Error(`${label} requires 120 Hz and continuous scene rendering`);
    }
    if (trial > 0 && (p95 > budget.p95 || max > budget.max)) {
      failures.push(`${label} trial ${trial} exceeded the frame budget`);
    }
    return result;
  } finally {
    await meter.dispose();
  }
}

async function wheel(page, ticks, delta) {
  for (let tick = 0; tick < ticks; tick++) {
    await page.mouse.wheel(0, delta);
    await wait(10);
  }
}

async function traverse(page, run) {
  const limit = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  // Chromium on the reference display converts a 200-unit wheel tick to
  // 100 CSS pixels at DPR 2. Verify actual motion and both physical ends.
  for (const direction of [1, -1]) {
    await page.evaluate(() => window.sceneMetrics.worlds.clear());
    const result = await run(direction === 1 ? "down" : "up", async () => {
      await wheel(page, Math.ceil(limit * dpr / 200), direction * 200);
      await wait(1700);
    });
    if (result.moving < 180 || (result.end - result.start) * direction < limit - 2) {
      throw new Error("The wheel did not traverse the whole page");
    }
    const worlds = await page.evaluate(() => [...window.sceneMetrics.worlds]);
    if (worlds.length !== 11 || worlds.sort((a, b) => a - b).some((id, i) => id !== i)) {
      throw new Error(`Expected worlds 0–10, saw ${worlds.join(", ")}`);
    }
  }
}

async function interact(page, run, theme) {
  const reader = page.locator("#case-view");
  const project = 'a[href*="project=specdivide"]';
  await run("index-open", async () => {
    await page.locator("#menu").click();
    await page.locator('#index a[href*="project=brokebot"]').hover();
    await wait(260);
    const destination = page.locator("#index " + project);
    await destination.hover();
    await wait(270);
    await destination.click();
    await reader.waitFor();
  });
  await run("reader", async () => {
    await page.mouse.move(1050, 390);
    await wheel(page, 43, 360);
    await wait(335);
    if (await reader.evaluate((el) => el.scrollTop) < viewport.height) {
      throw new Error("Reader failed to advance by one viewport");
    }
  });
  await run("return-reopen", async () => {
    const back = page.locator("#bar [data-close]");
    await back.click();
    await reader.waitFor({ state: "hidden" });
    await wait(410);
    await page.locator("#page " + project).first().click();
    await reader.waitFor();
    await wait(375);
    await back.click();
    await reader.waitFor({ state: "hidden" });
  });
  await run("theme", async () => {
    const toggle = page.locator("#theme");
    await toggle.click();
    await wait(825);
    if (await page.locator("html").getAttribute("data-theme") === theme) throw new Error("Theme did not change");
    await toggle.click();
    await wait(845);
  });

  const listen = page.locator("#player .listen");
  await listen.click();
  await page.locator('#player:is([data-mode="playing"], [data-mode="error"])').waitFor();
  if (await page.locator("#player").getAttribute("data-mode") === "error") {
    throw new Error("Playback failed. The full benchmark needs the local public/audio exports.");
  }
  const seek = page.locator('#player input[aria-label^="Seek"]');
  const time = Number(await seek.inputValue());
  const music = await run("seek-music-scroll", async () => {
    await seek.press("PageUp");
    await wait(360);
    if (Number(await seek.inputValue()) < time + 5) throw new Error("Playback did not seek");
    await page.mouse.move(1070, 365);
    await wheel(page, 26, 200);
    await wait(720);
  });
  if (music.end - music.start < viewport.height || music.musicDraws < 180) {
    throw new Error("Expected page motion with active music effects");
  }
  await listen.click();
  await page.locator('#player[data-mode="paused"]').waitFor();

  await run("resize", async () => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await wait(790);
    await page.setViewportSize(viewport);
    await wait(800);
  });
}

// Keep this after the original measurements so it cannot prime their caches.
async function hoverWork(page, run) {
  const hover = slug => page.locator(`#page .pick[href*="project=${slug}"]`).hover();
  const settle = id => page.waitForFunction(world =>
    window.sceneMetrics.from === world && window.sceneMetrics.to === world, id);
  await hover("diffgazer");
  await settle(3);
  await run("work-hover", async () => {
    await hover("scrubline");
    await wait(250);
    await hover("agent-skills");
    // The new selection must interrupt the visible Beacon → Tram transition.
    await page.waitForFunction(() => window.sceneMetrics.from === 3 && window.sceneMetrics.to === 6 &&
      !!document.querySelector('#page .pick[aria-current="true"][href*="project=agent-skills"]'));
    await settle(8);
    await hover("diffgazer");
    await settle(3);
  });
}

// Recovery has no active renderer during the intentional outage. Report
// elapsed time separately and require new geometry after restoration.
async function restore(page) {
  await page.evaluate(() => {
    const canvas = document.querySelector("#etch");
    const extension = canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
    if (!extension) throw new Error("WEBGL_lose_context is required for the recovery measurement");
    canvas.addEventListener("webglcontextlost", () => setTimeout(() => extension.restoreContext(), 150), { once: true });
    canvas.addEventListener("webglcontextrestored", () => {
      window.sceneMetrics.restored = performance.now();
    }, { once: true });
    extension.loseContext();
  });
  await page.waitForFunction(() => window.sceneMetrics.redraw);
  return page.evaluate(() => window.sceneMetrics.redraw - window.sceneMetrics.restored);
}

const reference = process.argv[2] && new URL(process.argv[2]);
if (process.argv.length > 3 || (reference && (reference.protocol !== "http:" || reference.hostname !== "127.0.0.1" ||
    reference.username || reference.password || reference.search || reference.hash))) {
  throw new Error("Expected a local reference build at http://127.0.0.1:<port>/<path>/");
}
const server = reference ? undefined : await preview({ preview: { host: "127.0.0.1", port: 0, open: false } });
const url = reference?.href ?? server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"],
  });
  console.log(JSON.stringify({ url, viewport, dpr, trials, budget, browser: browser.version() }));
  for (const theme of ["white", "black"]) {
    const page = await browser.newPage({
      viewport, deviceScaleFactor: dpr, colorScheme: theme === "white" ? "light" : "dark", reducedMotion: "no-preference",
    });
    page.setDefaultTimeout(15_000);
    page.on("pageerror", (error) => failures.push(error.message));
    await page.addInitScript(observeScene, theme);
    await page.goto(url);
    await page.locator('html[data-ready="true"] #etch').waitFor();
    const startup = await page.evaluate(() => {
      const { workerMs, meshBytes, firstDraw } = window.sceneMetrics;
      return { workerMs, meshBytes, firstDraw, ready: performance.now() };
    });
    if (!Number.isFinite(startup.workerMs) || startup.meshBytes !== 20_085_696) {
      throw new Error("Expected all eleven scenes and complete terrain meshes from the geometry worker");
    }
    const gpu = await checkGraphics(page, theme);
    console.log(JSON.stringify({ theme, gpu, ...startup }));
    for (const scenario of [traverse, interact, hoverWork]) {
      for (let trial = 0; trial <= trials; trial++) {
        const run = (name, action) => measure(page, theme + " " + name, trial, action);
        await scenario(page, run, theme);
        await checkGraphics(page, theme);
      }
    }
    const recovery = await restore(page);
    await checkGraphics(page, theme);
    console.log(JSON.stringify({ theme, recovery, longTasks: await page.evaluate(() => window.sceneMetrics.longTasks) }));
    await page.close();
  }
  if (failures.length) throw new Error(failures.join("\n"));
} finally {
  await Promise.all([browser?.close(), server?.close()]);
}
