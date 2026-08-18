import type { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { WebGLCopy } from "../journey/webgl-copy";
import { restoreWebGLCopyMarkers, stampWebGLCopyMarkers } from "./marker-restore";

const WEBGL_COPY_READY_OWNER = Symbol.for("b4r7x.webgl-copy-ready-owner");
const WEBGL_COPY_SYNC_BUDGET_MS = 15_000;

type WebGLCopyPreparationOptions = {
  readonly owner: object;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  readonly requestRender: () => void;
};

export class WebGLCopyPreparation {
  private copy: WebGLCopy | null = null;
  private attempt = 0;
  private controller: AbortController | null = null;
  private deadline: number | null = null;
  private readonly markerBaselines = new Map<HTMLElement, string | null>();
  // The copy's rendered element set is a profile — responsive/work.css hides
  // the work readout under 52rem — so a copy built on one side of the seam
  // masks the wrong set on the other (2026-08-18). Rebuild on the live
  // crossing instead of carrying the stale build; the same restart is the
  // re-arm path for a session whose first attempt failed on the other
  // profile. 52rem mirrors the stylesheet breakpoint, as in copy-motion.ts.
  private readonly mobileProfile = window.matchMedia("(max-width: 52rem)");
  private readonly restart = (): void => {
    this.abandon();
    this.start();
  };

  constructor(private readonly options: WebGLCopyPreparationOptions) {}

  get value(): WebGLCopy | null {
    return this.copy;
  }

  start(): void {
    // Re-registering an identical listener is a spec-level no-op, so every
    // start (first arm and seam restarts alike) may bind unconditionally.
    this.mobileProfile.addEventListener("change", this.restart);
    const attempt = ++this.attempt;
    const controller = new AbortController();
    this.controller = controller;
    this.deadline = window.setTimeout(
      () => controller.abort(new Error(`WebGL copy sync budget (${WEBGL_COPY_SYNC_BUDGET_MS}ms) elapsed`)),
      WEBGL_COPY_SYNC_BUDGET_MS,
    );
    try {
      const elements = stampWebGLCopyMarkers(this.markerBaselines, this.options.owner);
      void WebGLCopy.create({
        scene: this.options.scene,
        camera: this.options.camera,
        elements,
        signal: controller.signal,
      })
        .then((copy) => this.attach(attempt, copy))
        .catch((reason: unknown) => this.fail(attempt, reason));
    } catch (reason: unknown) {
      this.fail(attempt, reason);
    }
  }

  dispose(): void {
    this.mobileProfile.removeEventListener("change", this.restart);
    this.invalidate();
    this.copy?.dispose();
    this.copy = null;
  }

  restoreMarkers(): void {
    restoreWebGLCopyMarkers(this.markerBaselines, this.options.owner);
  }

  clearReady(): void {
    const root = document.documentElement;
    if (Reflect.get(root, WEBGL_COPY_READY_OWNER) !== this.options.owner) return;
    Reflect.deleteProperty(root, WEBGL_COPY_READY_OWNER);
    delete root.dataset.webglCopyReady;
  }

  private async attach(attempt: number, copy: WebGLCopy): Promise<void> {
    if (!this.owns(attempt)) {
      copy.dispose();
      return;
    }
    this.copy = copy;
    try {
      await copy.warmup(this.options.renderer);
      if (!this.owns(attempt)) {
        if (this.copy === copy) this.copy = null;
        copy.dispose();
        return;
      }
      this.clearPending(attempt);
      Reflect.set(document.documentElement, WEBGL_COPY_READY_OWNER, this.options.owner);
      document.documentElement.dataset.webglCopyReady = "true";
      this.options.requestRender();
    } catch (reason: unknown) {
      if (this.copy === copy) this.copy = null;
      copy.dispose();
      this.fail(attempt, reason);
    }
  }

  private fail(attempt: number, reason: unknown): void {
    if (!this.owns(attempt)) return;
    this.abandon();
    // Never silent (2026-08-18): the abort used to eat every failed build,
    // which hid a session-long unblended state behind a green load. The DOM
    // copy stays authoritative, so the degradation is graceful — but it must
    // be attributable. The seam listener stays bound: a profile crossing
    // re-arms a failed session instead of stranding it.
    console.warn("WebGL copy layer unavailable — DOM copy stays authoritative.", reason);
  }

  // Retire the current build without touching the seam listener: the DOM goes
  // back to its pre-stamp state and the ready flag drops, so the stylesheet
  // owns the copy again until (unless) a later attempt re-arms.
  private abandon(): void {
    this.invalidate();
    this.copy?.dispose();
    this.copy = null;
    this.restoreMarkers();
    this.clearReady();
  }

  private owns(attempt: number): boolean {
    return this.attempt === attempt;
  }

  private invalidate(): void {
    this.attempt += 1;
    const controller = this.controller;
    this.controller = null;
    if (this.deadline !== null) window.clearTimeout(this.deadline);
    this.deadline = null;
    controller?.abort();
  }

  private clearPending(attempt: number): void {
    if (!this.owns(attempt)) return;
    if (this.deadline !== null) window.clearTimeout(this.deadline);
    this.deadline = null;
    this.controller = null;
  }
}
