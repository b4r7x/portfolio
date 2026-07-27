import type { Scene, PerspectiveCamera } from "three";
import type { IntroChannels } from "../intro";
import type { WebGLCopy } from "../journey/webgl-copy";
import type { GlyphContourPass } from "../trail/contour-pass";
import { clamp } from "../scalar-math";

const PAGE_PAPER_R = 241;
const PAGE_PAPER_G = 240;
const PAGE_PAPER_B = 235;

type EmittedRootProperties = {
  pageBg: string;
  pageFg: string;
  heroExit: string;
  heroVeil: string;
  heroPulse: string;
  heroRegister: string;
};

type CopyMaskInputs = {
  hasCopy: boolean;
  copyRevision: number;
  scrollY: number;
  copyPosition: number;
  onDark: boolean;
  globalOpacity: number;
  cameraX: number;
  cameraY: number;
  cameraZ: number;
  aspect: number;
  fov: number;
  viewportWidth: number;
  viewportHeight: number;
};

export type FramePublication = {
  heroExit: number;
  heroDifference: boolean;
  emitted?: EmittedRootProperties;
  copyState?: CopyMaskInputs;
};

export function applyFramePublication(
  root: HTMLElement,
  statePosition: number,
  // Native-derived journey position: the Troika mask shares the DOM copy's
  // latches, so it must resolve with the same value the DOM inked with —
  // never with the damped statePosition (see JourneyFrame.copyPosition).
  copyPosition: number,
  inversion: number,
  mobile: boolean,
  intro: IntroChannels,
  interactiveTrail: boolean,
  copySettling: boolean,
  webglCopy: WebGLCopy | null,
  glyphContour: GlyphContourPass,
  copyScene: Scene,
  camera: PerspectiveCamera,
  result: FramePublication,
): void {
  const onDark = inversion < 0.5;
  const heroExit = clamp(statePosition / 0.56);
  const heroDifference = !mobile && statePosition < 0.44 && inversion <= 0.002;

  const pageBg = `rgb(${Math.round(inversion * PAGE_PAPER_R)} ${Math.round(inversion * PAGE_PAPER_G)} ${Math.round(inversion * PAGE_PAPER_B)})`;
  const pageFg = onDark ? "rgb(255 255 255)" : "rgb(35 35 35)";
  const heroExitProperty = heroExit.toFixed(4);
  const heroVeil = clamp((statePosition - 0.62) / 0.18).toFixed(4);
  const heroPulse = intro.pulse.toFixed(4);
  const heroRegister = clamp(intro.assemble * (1 - intro.print)).toFixed(4);

  const emitted = result.emitted;
  if (emitted === undefined) {
    root.style.setProperty("--page-bg", pageBg);
    root.style.setProperty("--page-fg", pageFg);
    root.style.setProperty("--hero-exit", heroExitProperty);
    root.style.setProperty("--hero-veil", heroVeil);
    root.style.setProperty("--hero-pulse", heroPulse);
    root.style.setProperty("--hero-register", heroRegister);
    result.emitted = { pageBg, pageFg, heroExit: heroExitProperty, heroVeil, heroPulse, heroRegister };
  } else {
    if (emitted.pageBg !== pageBg) { root.style.setProperty("--page-bg", pageBg); emitted.pageBg = pageBg; }
    if (emitted.pageFg !== pageFg) { root.style.setProperty("--page-fg", pageFg); emitted.pageFg = pageFg; }
    if (emitted.heroExit !== heroExitProperty) { root.style.setProperty("--hero-exit", heroExitProperty); emitted.heroExit = heroExitProperty; }
    if (emitted.heroVeil !== heroVeil) { root.style.setProperty("--hero-veil", heroVeil); emitted.heroVeil = heroVeil; }
    if (emitted.heroPulse !== heroPulse) { root.style.setProperty("--hero-pulse", heroPulse); emitted.heroPulse = heroPulse; }
    if (emitted.heroRegister !== heroRegister) { root.style.setProperty("--hero-register", heroRegister); emitted.heroRegister = heroRegister; }
  }

  const heroBlend = heroDifference ? "difference" : "normal";
  if (root.dataset.heroBlend !== heroBlend) root.dataset.heroBlend = heroBlend;

  if (interactiveTrail) {
    const position = camera.position;
    const scrollY = window.scrollY;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const hasCopy = webglCopy !== null;
    const copyRevision = webglCopy?.revision ?? -1;
    const cached = result.copyState;
    // The copy print-in eases after arrival without moving any cached input,
    // so settling frames always rescan and re-render the mask.
    const changed = cached === undefined
      || copySettling
      || cached.hasCopy !== hasCopy
      || cached.copyRevision !== copyRevision
      || cached.scrollY !== scrollY
      || cached.copyPosition !== copyPosition
      || cached.onDark !== onDark
      || cached.globalOpacity !== intro.assemble
      || cached.cameraX !== position.x
      || cached.cameraY !== position.y
      || cached.cameraZ !== position.z
      || cached.aspect !== camera.aspect
      || cached.fov !== camera.fov
      || cached.viewportWidth !== viewportWidth
      || cached.viewportHeight !== viewportHeight;
    if (changed) {
      webglCopy?.setPalette(onDark ? 1 : 0);
      webglCopy?.setJourneyOpacity(copyPosition);
      webglCopy?.setGlobalOpacity(intro.assemble);
      webglCopy?.update();
      glyphContour.renderMask(copyScene, camera);
      result.copyState = {
        hasCopy,
        copyRevision,
        scrollY,
        copyPosition,
        onDark,
        globalOpacity: intro.assemble,
        cameraX: position.x,
        cameraY: position.y,
        cameraZ: position.z,
        aspect: camera.aspect,
        fov: camera.fov,
        viewportWidth,
        viewportHeight,
      };
    }
  }

  result.heroExit = heroExit;
  result.heroDifference = heroDifference;
}
