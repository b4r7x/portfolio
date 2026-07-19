import type { PortfolioDiagnostics } from "../shared/portfolio-diagnostics";

export type SceneDiagnosticsOptions = {
  readonly target: Window;
  readonly enabled: boolean;
  readonly diagnostics: PortfolioDiagnostics;
};

export function installSceneDiagnostics(options: SceneDiagnosticsOptions): () => void {
  if (!options.enabled) return () => {};
  options.target.__portfolioDiagnostics = options.diagnostics;
  let installed = true;
  return () => {
    if (!installed) return;
    installed = false;
    if (options.target.__portfolioDiagnostics === options.diagnostics) {
      delete options.target.__portfolioDiagnostics;
    }
  };
}
