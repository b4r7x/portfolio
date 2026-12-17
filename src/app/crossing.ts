import type { preview } from "./work";
import { total } from "../shared/projects";

function smooth(left: number, right: number, value: number) {
  const x = Math.max(0, Math.min(1, (value - left) / (right - left)));
  return x * x * (3 - 2 * x);
}

type Selection = ReturnType<ReturnType<typeof preview>["sample"]>;

// The scroll position can be fractional. A hover, a reader reaching its end
// or an interrupted preview can take control of the same pair of scenes.
export function createCrossing(reduced: boolean) {
  let stop = 0;
  return function crossing(
    { id, hot, bridge }: Selection,
    position: number,
    next: number | null,
    dt: number,
    jumped: boolean,
  ) {
    let a: number;
    let b: number;
    let u: number;
    if (next !== null) {
      a = b = id;
      u = next;
      if (u > 0) b = (id + 1) % total;
      stop = id;
    } else {
      if (jumped || reduced || Math.abs(stop - position) > 0.56) stop = position;
      stop += (position - stop) * (1 - Math.exp(-dt * 24));
      a = Math.floor(stop);
      b = Math.min(total - 1, a + 1);
      const linear = Math.max(0, Math.min(1, (stop - a - 0.072) / 0.856));
      u = 0.71 * linear + 0.29 * smooth(0.072, 0.928, stop - a);
    }
    if (hot >= 0) {
      a = b = hot;
      u = 0;
    }
    if (bridge) {
      a = bridge.a;
      b = bridge.b;
      u = bridge.mix;
    }
    if (reduced) {
      a = b = u > 0.5 ? b : a;
      u = 0;
    }
    return { a, b, u };
  };
}
