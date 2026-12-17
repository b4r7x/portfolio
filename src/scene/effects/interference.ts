import type { Vec } from "../frame";
import { ease } from "../geometry/field";

// Each scene supplies a surface, an outline and a detail, relative to the
// optical centre. The coordinates and sizes scale with the camera.
const sites: [Vec, Vec, Vec][] = [
  [[-244, -56, 166, 68], [115, 53, 129, 53], [-282, -97, 121, 74]], // sea
  [[-44, -48, 192, 87], [-167, 24, 110, 58], [139, -99, 114, 64]], // bridge
  [[176, -58, 137, 102], [-166, 23, 130, 61], [91, -259, 139, 92]], // nave
  [[-16, -199, 128, 73], [-26, -50, 134, 48], [-4, -304, 137, 54]], // lantern
  [[-24, 18, 143, 78], [-66, 119, 128, 48], [99, -190, 109, 66]], // workbench
  [[-103, 13, 116, 66], [-149, 25, 97, 46], [-69, -56, 90, 54]], // wolf
  [[19, 242, 192, 69], [-151, 43, 142, 52], [60, -133, 151, 66]], // grooves
  [[-63, -13, 163, 61], [-147, -20, 117, 43], [46, -260, 92, 65]], // stag
  [[-17, -14, 203, 87], [-4, 74, 128, 49], [-123, -174, 116, 100]], // grove
  [[-42, -41, 190, 92], [-183, 119, 161, 53], [97, -57, 113, 62]], // Giewont
  [[-58, 12, 168, 70], [-116, 1, 105, 47], [36, -259, 104, 75]], // pass
];

// Row + 1 selects the shader mode. Each row gives the rise, hold and
// fall time in seconds. Longer exposures leave a full gap after fading.
const runs = [
  [0.22, 0.08, 0.22], // retype
  [0.12, 0.10, 0.16], // register slip
  [0.45, 1.15, 0.45], // source
  [0.24, 0.10, 0.24], // regather
  [0.44, 0.40, 0.44], // points and wire
];
const cycle = [0, 1, 2, 3, 0, 4, 1, 3, 2];
const gap = () => 1.3 + 1.4 * Math.random();
const jitter = () => Math.random() - 0.5;

export function interference() {
  const idleArea: Vec = [0, 0, 1, 1];
  const idlePhase: Vec = [0, 0, 0, 0];
  const state = { idleArea, idlePhase };
  let wait = gap();
  let age = -1;
  let previous = -1;
  let turn = 0;
  let mode = 0;
  let lock = 0;
  let cut = 0;
  let before = -1;
  let width = 0;
  let height = 0;

  function stop() {
    // An interrupted effect stays next in the cycle until it has been seen.
    if (age >= runs[mode][0] * 0.85) turn++;
    age = -1;
    idlePhase[0] = 0;
    cut = 0;
  }

  return (time: number, id: number, quiet: boolean, x: number, y: number, scale: number) => {
    const step = time - before;
    before = time;
    if (width !== innerWidth || height !== innerHeight || document.hidden ||
        !document.documentElement.dataset.ready || step > 0.4 || previous !== id || step < 0) {
      stop();
      width = innerWidth;
      height = innerHeight;
      previous = id;
      lock = 1.5;
      return state;
    }

    const dt = Math.min(0.066, step);
    lock = quiet ? Math.max(0, lock - dt) : Math.max(0.4, lock);
    if (age < 0) {
      if (quiet) wait -= dt;
      if (lock > 0 || wait > 0) return state;
      mode = cycle[turn % cycle.length];
      const site = mode === 2 || mode === 4 ? 0 : mode === 1 ? 1 : 2;
      const [dx, dy, w, h] = sites[id][site];
      idleArea[0] = Math.round(x + scale * (dx + jitter() * w * 0.18));
      idleArea[1] = Math.round(y + scale * (dy + jitter() * h * 0.32));
      idleArea[2] = Math.max(43, scale * w);
      idleArea[3] = Math.max(18, scale * h);
      idlePhase[2] = mode + 1;
      idlePhase[3] = (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 6);
      age = 0;
      wait = gap();
    }

    const [rise, hold, fall] = runs[mode];
    if (!quiet || cut > 0) cut += dt;
    age += dt;
    if (mode !== 2 && mode !== 4) wait -= dt;
    const span = rise + hold + fall;
    const open = ease(0, rise, age) * ease(span, span - fall, age);
    idlePhase[0] = open * ease(0.1, 0, cut);
    idlePhase[1] = age;
    if (age >= span || cut >= 0.1) stop();
    return state;
  };
}
