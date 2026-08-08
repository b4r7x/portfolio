import type { CaseEnhancement } from "../enhancement/contract";
import type { CaseHandoffHandle } from "../handoff";
import type { CaseTransitionHandle } from "../transition";
import { textBounds } from "../transition/flight";
import type {
  CaseHandoffDiagnostics,
  CaseTransitionDiagnostics,
} from "../../shared/portfolio-diagnostics";
import { caseTransitionDiagnosticsRequested } from "./route";

type CaseDiagnosticsHandle = { dispose(): void };

type CaseDiagnosticsOptions = {
  readonly handoff: CaseHandoffHandle;
  readonly transition: CaseTransitionHandle;
  readonly title: HTMLHeadingElement;
  readonly readTargetCentre: () => Readonly<{ x: number; y: number }>;
  readonly readEnhancement: () => CaseEnhancement | null;
};

export function installCaseDiagnostics(options: CaseDiagnosticsOptions): CaseDiagnosticsHandle {
  const handoff: CaseHandoffDiagnostics = {
    state: () => options.handoff.inspect().state,
    transitions: () => options.handoff.inspect().transitions,
  };
  window.__caseHandoff = handoff;
  let transition: CaseTransitionDiagnostics | null = null;
  if (caseTransitionDiagnosticsRequested()) {
    transition = {
      progress: () => options.transition.inspect().progress,
      flipLandingError: () => {
        const bounds = textBounds(options.title);
        const target = options.readTargetCentre();
        return Math.hypot(
          bounds.left + bounds.width / 2 - target.x,
          bounds.top + bounds.height / 2 - target.y,
        );
      },
      // -1 marks "no enhancement installed" — a loaded one only ever reports
      // the 0..1 transition progress it was last fed.
      enhancementProgress: () => options.readEnhancement()?.inspect().progress ?? -1,
      timeline: () => options.transition.inspect().timeline,
    };
    window.__caseTransition = transition;
  }
  return {
    dispose(): void {
      if (window.__caseTransition === transition) delete window.__caseTransition;
      if (window.__caseHandoff === handoff) delete window.__caseHandoff;
    },
  };
}
