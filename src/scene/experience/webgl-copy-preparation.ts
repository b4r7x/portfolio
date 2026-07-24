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

  constructor(private readonly options: WebGLCopyPreparationOptions) {}

  get value(): WebGLCopy | null {
    return this.copy;
  }

  start(): void {
    const attempt = ++this.attempt;
    const controller = new AbortController();
    this.controller = controller;
    this.deadline = window.setTimeout(() => controller.abort(), WEBGL_COPY_SYNC_BUDGET_MS);
    try {
      const elements = stampWebGLCopyMarkers(this.markerBaselines, this.options.owner);
      void WebGLCopy.create({
        scene: this.options.scene,
        camera: this.options.camera,
        elements,
        signal: controller.signal,
      })
        .then((copy) => this.attach(attempt, copy))
        .catch(() => this.fail(attempt));
    } catch {
      this.fail(attempt);
    }
  }

  dispose(): void {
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
    } catch {
      if (this.copy === copy) this.copy = null;
      copy.dispose();
      this.fail(attempt);
    }
  }

  private fail(attempt: number): void {
    if (!this.owns(attempt)) return;
    this.dispose();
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
