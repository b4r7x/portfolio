/// <reference types="gsap" />

import type { CaseTransitionResult } from "./request";
import type { ShutterField, ShutterFieldHandle } from "./shutter";

// One blade grammar, two speeds (2026-08-09): the close authored the smooth
// power2.inOut cover/release and the handoff arrival rides it VERBATIM — the
// same physical gesture on both cuts — while the open keeps its stepped slam
// as a profile of the same shape. Cover slides field.panels in close order
// onto 0; release carries field.release through to the far side (-enter), so
// every blade passes through the frame.
export type BladePhase = {
  readonly at: number;
  readonly travel: number;
  readonly stagger: number;
  readonly ease: string;
};

export const SMOOTH_COVER: BladePhase = {
  at: 0.02,
  travel: 0.28,
  stagger: 0.025,
  ease: "power2.inOut",
};

export const SMOOTH_RELEASE: BladePhase = {
  at: 0.46,
  travel: 0.26,
  stagger: 0.022,
  ease: "power2.inOut",
};

export function coverBlades(
  current: gsap.core.Timeline,
  field: ShutterField,
  phase: BladePhase,
): void {
  field.panels.forEach(({ node, enter }, index) => {
    current.fromTo(node, { [field.axis]: enter }, {
      [field.axis]: 0,
      duration: phase.travel,
      ease: phase.ease,
    }, phase.at + index * phase.stagger);
  });
}

export function releaseBlades(
  current: gsap.core.Timeline,
  field: ShutterField,
  phase: BladePhase,
): void {
  field.release.forEach(({ node, enter }, index) => {
    current.to(node, {
      [field.axis]: -enter,
      duration: phase.travel,
      ease: phase.ease,
    }, phase.at + index * phase.stagger);
  });
}

// The full-cover hold: the moment the LAST blade lands, none lifting yet.
// The field sizes itself per pointer class, so the hold is read off the
// mounted panels rather than pinned to a literal.
export function holdPoint(field: ShutterField, phase: BladePhase): number {
  return phase.at + (field.panels.length - 1) * phase.stagger + phase.travel;
}

// Spent blades — and any leader readout riding the field — leave on
// COMPLETED settlement only. A cancellation already hid them synchronously
// inside cancel(), and by the time this microtask flushes the replacement
// transition has mounted its own panels into the same field: hiding here
// would strip the cover off the cut that superseded this one (double-Esc,
// popstate reopen mid-close).
export function hideOnCompleted(
  settled: Promise<CaseTransitionResult>,
  shutters: ShutterFieldHandle,
): Promise<CaseTransitionResult> {
  return settled.then((result) => {
    if (result === "completed") shutters.hide();
    return result;
  });
}
