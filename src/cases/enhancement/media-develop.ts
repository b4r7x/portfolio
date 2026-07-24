import { applyThemeUniforms, createProgram } from "./media-develop/gl";
import { bell, clamp01, createDevelopState, drawFrame, loopActive } from "./media-develop/interaction";
import {
  createGlyphAtlas,
  createSourceTexture,
  createSourceUploader,
  type MediaSource,
} from "./media-develop/resources";
import type { MediaTheme } from "./media-develop/shaders";

interface MediaDevelopOptions {
  theme?: MediaTheme;
  reducedMotion?: boolean;
}

export interface MediaDevelopHandle {
  develop(): void;
  setLens(xCss: number, yCss: number): void;
  clearLens(): void;
  destroy(): void;
}

export function attach(
  container: HTMLElement,
  source: MediaSource,
  opts: MediaDevelopOptions = {},
): MediaDevelopHandle {
  const developMs = 900;
  const cell: [number, number] = [8, 12];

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

  const context = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });
  if (context === null) {
    canvas.remove();
    throw new Error("media-develop: WebGL2 unavailable");
  }
  const gl = context;

  // Every GPU/observer resource acquired below is registered here so a failure
  // partway through initialization tears down exactly what was allocated,
  // rather than leaking a half-built pipeline onto the container.
  const rollback: Array<() => void> = [() => canvas.remove()];
  try {
    const { program, uniforms, quad } = createProgram(gl);
    rollback.push(() => {
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
    });
    gl.uniform2f(uniforms.uCell, cell[0], cell[1]);

    const atlasTex = createGlyphAtlas(gl, cell);
    rollback.push(() => gl.deleteTexture(atlasTex));
    const srcTex = createSourceTexture(gl);
    rollback.push(() => gl.deleteTexture(srcTex));
    const { upload: uploadSource } = createSourceUploader(gl, srcTex, source);

    // The uploader re-sends the whole frame on every call. Upload once, then
    // only when the source signals a new frame, or every frame while a video
    // is actively advancing — a paused source stops re-uploading.
    const video = source instanceof HTMLVideoElement ? source : null;
    let sourceDirty = true;
    const markDirty = (): void => { sourceDirty = true; };
    if (video !== null) {
      video.addEventListener("seeked", markDirty);
      video.addEventListener("loadeddata", markDirty);
    } else {
      source.addEventListener("load", markDirty);
    }
    const removeDirtyListeners = (): void => {
      if (video !== null) {
        video.removeEventListener("seeked", markDirty);
        video.removeEventListener("loadeddata", markDirty);
      } else {
        source.removeEventListener("load", markDirty);
      }
    };
    rollback.push(removeDirtyListeners);
    const advancing = (): boolean => video !== null && !video.paused && !video.ended;
    const uploadIfDirty = (): void => {
      if (!sourceDirty && !advancing()) return;
      uploadSource();
      sourceDirty = false;
    };

    const state = createDevelopState(opts.theme ?? "black", opts.reducedMotion ?? false);
    applyThemeUniforms(gl, program, uniforms, state.theme);

    const reconfigure = (): void => {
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
      gl.uniform2f(uniforms.uResolution, rect.width, rect.height);
    };
    const resizeObserver = new ResizeObserver(() => reconfigure());
    rollback.push(() => resizeObserver.disconnect());
    resizeObserver.observe(container);
    reconfigure();

    const showReal = (): void => {
      canvas.style.display = "none";
    };

    const endDevelop = (): void => {
      state.developing = false;
      state.progress = 1;
      showReal();
    };

    const frame = (now: number): void => {
      uploadIfDirty();
      state.lensRadius += (state.lensTarget - state.lensRadius) * 0.28;

      if (state.developing) {
        const p = clamp01((now - state.developStart) / developMs);
        state.progress = p;
        drawFrame(gl, program, uniforms, state, 0, bell(p, 0.84, 0.06));
        if (p >= 1) endDevelop();
      } else if (state.lensRadius > 0.5) {
        state.progress = 1;
        drawFrame(gl, program, uniforms, state, 1, 0);
      } else {
        canvas.style.display = "none";
      }

      if (loopActive(state)) {
        state.raf = requestAnimationFrame(frame);
      } else {
        state.raf = 0;
      }
    };

    const ensureLoop = (): void => {
      if (state.raf === 0) state.raf = requestAnimationFrame(frame);
    };

    const beginDevelop = (): void => {
      if (state.reduced) {
        showReal();
        return;
      }
      state.developing = true;
      state.developStart = performance.now();
      state.progress = 0;
      canvas.style.display = "block";
      if (video !== null) void video.play().catch(() => undefined);
      ensureLoop();
    };

    return {
      develop: beginDevelop,
      setLens(xCss, yCss) {
        if (state.reduced || state.developing) return;
        state.lensX = xCss;
        state.lensY = yCss;
        state.lensTarget = Math.min(container.clientWidth, container.clientHeight) * 0.26;
        canvas.style.display = "block";
        ensureLoop();
      },
      clearLens() {
        state.lensTarget = 0;
        ensureLoop();
      },
      destroy() {
        if (state.raf !== 0) cancelAnimationFrame(state.raf);
        resizeObserver.disconnect();
        removeDirtyListeners();
        gl.deleteTexture(atlasTex);
        gl.deleteTexture(srcTex);
        gl.deleteBuffer(quad);
        gl.deleteProgram(program);
        canvas.remove();
      },
    };
  } catch (error: unknown) {
    for (const undo of rollback.reverse()) undo();
    throw error;
  }
}
