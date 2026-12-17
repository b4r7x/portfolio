import { projects, type ProjectSlug } from "../shared/projects";
import type { Cut, SceneFrame, Vec } from "./frame";
import { Scene } from "./geometry/coordinates";
import { ease, limit, mix } from "./geometry/field";
import { deerAt, formEnd, formStops, patched, workAt, workEnd } from "../shared/scene-stops";

const projectScenes: Record<ProjectSlug, Scene> = {
  diffgazer: Scene.Beacon,
  specdivide: Scene.Peaks,
  "agent-skills": Scene.Forest,
  "nuke-skills": Scene.Wave,
  brokebot: Scene.Hollow,
  scrubline: Scene.Tram,
};

const reels = projects.map(project => projectScenes[project.slug]);
// The four section links in Index follow the project links.
const contents = [...reels, Scene.Lake, Scene.Choir, Scene.Form, Scene.Return];
const last = reels.length - 1;

const still = (a: Scene): Cut => ({ a, b: a, u: 0 });
const main = (cut: Cut) => cut.u > 0.5 ? cut.b : cut.a;

function merge(a: Scene, b: Scene, u: number): Cut {
  if (u < 0.001 || a === b) return still(a);
  if (u > 0.999) return still(b);
  return { a, b, u };
}

function journey(page: number) {
  if (page < 1.6) return merge(Scene.Lake, Scene.Choir, ease(0.17, 1.466, page));
  if (page < 4.2) return merge(Scene.Choir, Scene.Form, ease(1.647, 2.844, page));
  if (page < workAt) return merge(Scene.Form, reels[0], ease(6.054, 6.881, page));
  if (page > deerAt - 0.01) return merge(Scene.Return, Scene.Tracks, patched(page));
  if (page > workEnd) return merge(reels[last], Scene.Return, ease(workEnd + 0.116, workEnd + 1.072, page));

  const position = Math.min(last, page - workAt);
  const i = Math.floor(position);
  const u = limit((position - i - 0.027) / 0.946);
  return merge(reels[i], reels[Math.min(last, i + 1)], mix(u, ease(0, 1, u), 0.382));
}

type Position = Pick<SceneFrame, "scene" | "detail" | "page" | "crossing" | "leg" | "t">;

export interface Shot {
  cut: Cut;
  id: Scene;
  menu: boolean;
  passage: Vec;
}

function destination({ scene, page, crossing, detail, leg }: Position) {
  // The browser rounds the top of each stop to a CSS pixel. A fractional
  // shortfall at either end must still allow previews of the other projects.
  const inWork = scene === "work" && page >= workAt - 0.002 && page <= workEnd + 0.002;
  const menu = scene === "index";
  const cut = crossing && (detail || menu || inWork)
    ? merge(contents[crossing.a], contents[crossing.b], crossing.u)
    : journey(page);
  return leg && !menu ? merge(main(journey(leg.from)), main(cut), leg.u) : cut;
}

export function choreography(reduced: boolean) {
  let previous: Scene | undefined;
  let wasMenu = false;
  let partial = false;
  let requested: Scene | undefined;
  let pending = 0;
  let age = 1;
  let duration = 0.927;
  let stamp = 0;

  return (position: Position): Shot => {
    const { t, crossing } = position;
    const menu = position.scene === "index";
    let cut: Cut;
    if (!reduced && menu && crossing) {
      // Ignore rows swept past on the way to another link. Opening Index
      // itself must work immediately, including on devices without hover.
      const id = contents[crossing.b];
      if (!wasMenu || requested !== id) {
        pending = t + (wasMenu ? 0.083 : 0);
        requested = id;
      }
      cut = still(t >= pending || previous === undefined ? id : previous);
    } else {
      cut = destination(position);
      if (reduced) cut = still(main(cut));
    }

    // Retain the actual displayed geometry even when a selection interrupts
    // an earlier transition or starts midway between two scenes.
    const id = main(cut);
    const crossed = menu !== wasMenu && (partial || cut.u > 0);
    const retain = !reduced && (menu || wasMenu) && previous !== undefined && (previous !== id || crossed);
    if (retain) {
      age = 0;
      duration = menu ? 0.927 : 1.034;
    } else if (age < 1) {
      age = limit(age + Math.min(0.04, Math.max(0, t - stamp)) / duration);
    }
    stamp = t;
    partial = cut.u > 0;
    previous = id;
    wasMenu = menu;
    const passage: Vec = [mix(age, ease(0, 1, age), 0.27), Number(retain), 0, 0];
    return { cut, id, menu, passage };
  };
}

const rests = [...formStops, 6.03];
const stops = [3.35, 4.2, 4.98, 5.77];

// Each of the four material changes reaches the lake before climbing the
// mountain. The last pass returns to the first material.
export function scree(frame: Pick<SceneFrame, "scene" | "detail" | "page">, reduced: boolean): Vec {
  const levels: Vec = [0, 0, 0, 0];
  if (frame.detail || frame.scene === "index" || frame.page >= formEnd) return levels;

  for (let i = 0; i < 4; i++) {
    levels[i] = reduced
      ? Number(frame.page > stops[i])
      : Math.fround(ease(rests[i] + 0.13, rests[i + 1] - 0.08, frame.page));
  }
  if (levels[3] >= 1) levels.fill(0);
  return levels;
}
