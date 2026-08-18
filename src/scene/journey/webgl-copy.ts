import archivo400Url from "@fontsource/archivo/files/archivo-latin-400-normal.woff?url";
import fragmentMonoUrl from "@fontsource/fragment-mono/files/fragment-mono-latin-400-normal.woff?url";
import {
  MathUtils,
  Quaternion,
  Vector3,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from "three";
import { Text } from "troika-three-text";
import { clamp } from "../scalar-math";
import {
  parseJourneyPage,
  resolveJourneyCopyMotion,
  resolveJourneyPageMotion,
  type JourneyPage,
} from "./copy-motion";

const CAMERA_DISTANCE = 4;
const VIEWPORT_MARGIN = 80;
const WIDTH_EPSILON = 0.25;
const UNICODE_FONTS_URL = new URL(
  `${import.meta.env.BASE_URL}troika-unicode/`,
  typeof location === "undefined" ? import.meta.url : location.href,
).href;

type CopyRole = "heading" | "body" | "meta" | "link";
type TextAlignment = "left" | "right" | "center" | "justify";
type WhiteSpace = "normal" | "nowrap";
type OverflowWrap = "normal" | "break-word";

type FontDefinition = {
  readonly url: string;
  readonly weight: 400;
};

const ROLE_FONTS: Readonly<Record<CopyRole, FontDefinition>> = {
  heading: { url: archivo400Url, weight: 400 },
  body: { url: archivo400Url, weight: 400 },
  meta: { url: fragmentMonoUrl, weight: 400 },
  link: { url: fragmentMonoUrl, weight: 400 },
};

export type WebGLCopyCreateOptions = {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly elements: Iterable<HTMLElement>;
  readonly signal?: AbortSignal;
};

type CopyEntry = {
  readonly element: HTMLElement;
  readonly text: Text;
  readonly role: CopyRole;
  readonly journeyIndex: number | null;
  // One stage, two pages: copy inside an about page carries the page key so
  // the mask multiplies the same page fade the DOM ink rides.
  readonly pageKey: JourneyPage | null;
  readonly baseOpacity: number;
  maxWidth: number;
  journeyOpacity: number;
  isInViewport: boolean;
};

function resolveOutlineWidth(role: CopyRole, foreground: 0 | 1): string {
  if (foreground === 0) {
    if (role === "heading") return "0.35%";
    if (role === "body") return "0.55%";
    return "0.6%";
  }
  if (role === "heading") return "0.55%";
  if (role === "body") return "0.8%";
  return "0.75%";
}

function parseNumber(value: string, fallback: number): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function resolveRole(element: HTMLElement): CopyRole {
  if (element.matches("h1, h2, h3, h4, h5, h6")) return "heading";
  if (element.matches("dt")) return "meta";
  if (element.closest(".meta, .project__meta, .case-view__meta") !== null) return "meta";
  if (
    element.matches("a, button")
    || element.closest(".text-link, .project__link, .project__open-label") !== null
  ) {
    return "link";
  }
  return "body";
}

function resolveTextAlign(value: string): TextAlignment {
  if (value === "center") return "center";
  if (value === "right" || value === "end") return "right";
  if (value === "justify") return "justify";
  return "left";
}

function resolveWhiteSpace(value: string): WhiteSpace {
  return value === "nowrap" || value === "pre" ? "nowrap" : "normal";
}

function resolveOverflowWrap(value: string): OverflowWrap {
  return value === "normal" ? "normal" : "break-word";
}

function resolveLineHeight(value: string, fontSize: number): number | "normal" {
  const lineHeight = Number.parseFloat(value);
  return Number.isFinite(lineHeight) ? lineHeight / fontSize : "normal";
}

function readStaticOpacity(element: HTMLElement): number {
  let opacity = 1;
  let current: HTMLElement | null = element;
  while (current !== null && !current.matches("[data-journey-copy]")) {
    opacity *= parseNumber(getComputedStyle(current).opacity, 1);
    current = current.parentElement;
  }
  return clamp(opacity);
}

function findJourneyIndex(
  element: HTMLElement,
  journeyNodes: readonly HTMLElement[],
): number | null {
  const journeyNode = element.closest("[data-journey]");
  if (!(journeyNode instanceof HTMLElement)) return null;
  const index = journeyNodes.indexOf(journeyNode);
  return index === -1 ? null : index;
}

function applyTypography(text: Text, style: CSSStyleDeclaration): void {
  const fontSize = Math.max(1, parseNumber(style.fontSize, 16));
  text.fontSize = fontSize;
  text.lineHeight = resolveLineHeight(style.lineHeight, fontSize);
  text.letterSpacing = parseNumber(style.letterSpacing, 0) / fontSize;
  text.textAlign = resolveTextAlign(style.textAlign);
  text.whiteSpace = resolveWhiteSpace(style.whiteSpace);
  text.overflowWrap = resolveOverflowWrap(style.overflowWrap);
}

function synchronize(text: Text, signal?: AbortSignal): Promise<void> {
  if (signal === undefined) return new Promise((resolve) => text.sync(resolve));
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(signal.reason);
    const complete = (): void => {
      signal.removeEventListener("abort", abort);
      resolve();
    };
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    try {
      text.sync(complete);
    } catch (error: unknown) {
      signal.removeEventListener("abort", abort);
      reject(error);
    }
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted === true) throw signal.reason;
}

function createEntry(
  scene: Scene,
  element: HTMLElement,
  journeyNodes: readonly HTMLElement[],
): CopyEntry {
  const role = resolveRole(element);
  const font = ROLE_FONTS[role];
  const bounds = element.getBoundingClientRect();
  const text = new Text();

  text.text = element.innerText;
  text.font = font.url;
  text.unicodeFontsURL = UNICODE_FONTS_URL;
  text.fontWeight = font.weight;
  text.maxWidth = Math.max(1, bounds.width);
  text.anchorX = "left";
  text.anchorY = "top";
  text.color = 0xffffff;
  text.outlineColor = 0x000000;
  text.outlineWidth = resolveOutlineWidth(role, 1);
  text.outlineBlur = "0%";
  text.outlineOpacity = 0.72;
  text.depthOffset = -2;
  text.renderOrder = 20;
  text.frustumCulled = false;
  text.visible = false;
  applyTypography(text, getComputedStyle(element));
  scene.add(text);

  return {
    element,
    text,
    role,
    journeyIndex: findJourneyIndex(element, journeyNodes),
    pageKey: parseJourneyPage(element.closest<HTMLElement>("[data-copy-page]")?.dataset.copyPage),
    baseOpacity: readStaticOpacity(element),
    maxWidth: text.maxWidth,
    journeyOpacity: 1,
    isInViewport: false,
  };
}

export class WebGLCopy {
  private readonly entries: readonly CopyEntry[];
  private readonly cameraPosition = new Vector3();
  private readonly cameraQuaternion = new Quaternion();
  private readonly localPosition = new Vector3();
  private foreground: 0 | 1 = 1;
  private globalOpacity = 1;
  private isDisposed = false;
  private revisionCount = 0;
  // Glyph geometry lands asynchronously — explicit sync() calls and troika's
  // own font-load re-layouts both finish with "synccomplete". Bumping the
  // revision lets the frame publication re-render its cached mask once the
  // text is real.
  private readonly bumpRevision = (): void => {
    this.revisionCount += 1;
  };

  private constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    elements: Iterable<HTMLElement>,
  ) {
    const journeyNodes = Array.from(
      document.querySelectorAll<HTMLElement>("[data-journey]"),
    );
    // Only rendered elements become entries (2026-08-18). An element the
    // current profile display:nones (the work readout under 52rem) has no box
    // to mask, and its innerText falls back to raw textContent — the leading
    // source-formatting newline walked troika's fallback resolver into the
    // vendored latin bucket, whose woff is not on disk, and a font that fails
    // to parse never completes sync: every 390-wide load hung until the sync
    // budget aborted it. The rendered set is a profile, so the preparation
    // rebuilds this copy when the viewport crosses the 52rem seam.
    const uniqueElements = Array.from(new Set(elements))
      .filter((element) => element.getClientRects().length > 0);
    this.entries = Array.from(uniqueElements, (element) =>
      createEntry(scene, element, journeyNodes),
    );
    for (const entry of this.entries) {
      entry.text.addEventListener("synccomplete", this.bumpRevision);
    }
    this.setJourneyOpacity(0);
    this.update();
  }

  static async create({
    scene,
    camera,
    elements,
    signal,
  }: WebGLCopyCreateOptions): Promise<WebGLCopy> {
    throwIfAborted(signal);
    const copy = new WebGLCopy(scene, camera, elements);
    try {
      await Promise.all(copy.entries.map((entry) => synchronize(entry.text, signal)));
      throwIfAborted(signal);
      return copy;
    } catch (error: unknown) {
      copy.dispose();
      throw error;
    }
  }

  get revision(): number {
    return this.revisionCount;
  }

  resize(): void {
    if (this.isDisposed) return;
    for (const entry of this.entries) {
      applyTypography(entry.text, getComputedStyle(entry.element));
      const width = entry.element.getBoundingClientRect().width;
      if (width > 0) {
        entry.maxWidth = width;
        entry.text.maxWidth = width;
      }
      entry.text.sync();
    }
    this.update();
  }

  async warmup(renderer: WebGLRenderer): Promise<void> {
    if (this.isDisposed) return;
    const snapshots = this.entries.map((entry) => ({ text: entry.text, visible: entry.text.visible }));
    for (const entry of this.entries) entry.text.visible = true;
    try {
      await renderer.compileAsync(this.scene, this.camera);
      renderer.render(this.scene, this.camera);
    } finally {
      for (const { text, visible } of snapshots) text.visible = visible;
    }
  }

  update(): void {
    if (this.isDisposed) return;

    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const worldHeight =
      2 * Math.tan(MathUtils.degToRad(this.camera.fov * 0.5)) * CAMERA_DISTANCE;
    const worldWidth = worldHeight * this.camera.aspect;
    const worldUnitsPerPixel = worldHeight / viewportHeight;

    this.camera.updateWorldMatrix(true, false);
    this.camera.getWorldPosition(this.cameraPosition);
    this.camera.getWorldQuaternion(this.cameraQuaternion);

    for (const entry of this.entries) {
      if (entry.journeyOpacity <= 0.002) {
        entry.text.visible = false;
        continue;
      }
      const bounds = entry.element.getBoundingClientRect();
      this.refreshEntry(entry, bounds);
      if (!entry.text.visible) continue;

      const x = -worldWidth * 0.5 + (bounds.left / viewportWidth) * worldWidth;
      const y = worldHeight * 0.5 - (bounds.top / viewportHeight) * worldHeight;
      this.localPosition.set(x, y, -CAMERA_DISTANCE);
      this.localPosition.applyQuaternion(this.cameraQuaternion).add(this.cameraPosition);
      entry.text.position.copy(this.localPosition);
      entry.text.quaternion.copy(this.cameraQuaternion);
      entry.text.scale.setScalar(worldUnitsPerPixel);
    }
  }

  setPalette(foreground: 0 | 1): void {
    if (this.isDisposed || foreground === this.foreground) return;
    this.foreground = foreground;
    const color = foreground === 1 ? 0xffffff : 0x232323;
    const outline = foreground === 1 ? 0x000000 : 0xf1f0eb;
    for (const entry of this.entries) {
      entry.text.color = color;
      entry.text.outlineColor = outline;
      entry.text.outlineWidth = resolveOutlineWidth(entry.role, foreground);
    }
  }

  setGlobalOpacity(opacity: number): void {
    if (this.isDisposed) return;
    this.globalOpacity = clamp(opacity);
    for (const entry of this.entries) this.applyVisibility(entry);
  }

  setJourneyOpacity(position: number): void {
    if (this.isDisposed) return;
    for (const entry of this.entries) {
      const distance = entry.journeyIndex === null
        ? null
        : resolveJourneyCopyMotion(position, entry.journeyIndex);
      const page = entry.pageKey !== null && entry.journeyIndex !== null
        ? resolveJourneyPageMotion(position, entry.journeyIndex, entry.pageKey).opacity
        : 1;
      entry.journeyOpacity = (distance?.opacity ?? 1) * page;
      this.applyVisibility(entry);
    }
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    for (const entry of this.entries) {
      entry.text.removeEventListener("synccomplete", this.bumpRevision);
      entry.text.removeFromParent();
      entry.text.dispose();
    }
  }

  private refreshEntry(entry: CopyEntry, bounds: DOMRect): void {
    let needsSync = false;
    const nextText = entry.element.innerText;
    if (entry.text.text !== nextText) {
      entry.text.text = nextText;
      needsSync = true;
    }
    if (bounds.width > 0 && Math.abs(bounds.width - entry.maxWidth) > WIDTH_EPSILON) {
      entry.maxWidth = bounds.width;
      entry.text.maxWidth = bounds.width;
      needsSync = true;
    }
    if (needsSync) entry.text.sync();

    entry.isInViewport = bounds.width > 0
      && bounds.height > 0
      && bounds.right >= -VIEWPORT_MARGIN
      && bounds.left <= window.innerWidth + VIEWPORT_MARGIN
      && bounds.bottom >= -VIEWPORT_MARGIN
      && bounds.top <= window.innerHeight + VIEWPORT_MARGIN;
    this.applyVisibility(entry);
  }

  private applyVisibility(entry: CopyEntry): void {
    const opacity = entry.baseOpacity * entry.journeyOpacity * this.globalOpacity;
    entry.text.fillOpacity = opacity;
    entry.text.visible = entry.isInViewport && opacity > 0.002;
  }
}
