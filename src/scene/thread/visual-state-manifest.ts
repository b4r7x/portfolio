import { PROJECTS } from "../../shared/projects";
import { createVisualStateManifest } from "./layout";

// One thread-local production manifest. targets.ts, machine-state.ts, and the
// organism state-catalog all read this single deterministic assembly instead of
// rebuilding their own copy from the same PROJECTS input, so project order,
// phrases, and reference states have one source of truth. layout.ts stays the
// pure factory.
export const VISUAL_MANIFEST = createVisualStateManifest(PROJECTS);
