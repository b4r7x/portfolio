import { signal as lighthouse } from "../landscapes/beacon/signal";
import { nave } from "../landscapes/church/choir";
import { grove } from "../landscapes/forest/grove";
import { sea } from "../landscapes/japan/inlet";
import { moonrise } from "../landscapes/lake/lakeside";
import { transfer } from "../landscapes/lodz/stop";
import { highland } from "../landscapes/tatras/alpine";
import { elevations } from "../landscapes/tatras/ridge";
import { repair } from "../landscapes/workshop/bench";
import { cold } from "../wildlife/valley";
import { cast } from "./cast";
import { Scene } from "./coordinates";
import { Field, Kind, abs, ease, max, min } from "./field";
import { World, type Model, type Stage } from "./world";

type Plate = Scene.Choir | Scene.Beacon | Scene.Hollow | Scene.Lake | Scene.Tram;

// These five backdrops start in printed coordinates. Each uses its own
// perspective before the subject and foreground are drawn in world space.
function develop(id: Plate, draw: (field: Field) => void) {
  const world = new World(id);
  const field = new Field();
  draw(field);
  const { sheet } = field.bake();
  for (let i = 0; i < sheet.length; i += 8) {
    let x = sheet[i],
      y = sheet[i + 1],
      z = sheet[i + 2],
      power = sheet[i + 4];
    const kind = sheet[i + 3];
    switch (id) {
      case Scene.Choir: {
        const dx = x - 774;
        const floor = ease(570, 972, y);
        const roof = 1 - ease(0, 231, y);
        const perspective = 1.468;
        const west = 1.02 - (0.696 - 0.354 * max(roof, floor)) * ease(43, 459, -dx);
        x = 1033 + dx * perspective * min(1, west);
        y = 574 + (y - 551) * perspective;
        z = (1 - 1 / max(0.344, 1.19 + z)) * 444;
        break;
      }
      case Scene.Beacon:
        x = 1022 + (x - 756) * 1.469;
        if (kind === Kind.Film && y < 414 && abs(x - 1022) < 84) continue;
        if (kind === Kind.Cloud && x < 679) {
          x -= 412;
          y = 185 + (y - 314) * 0.273;
        }
        if (kind === Kind.Birds) {
          x = 733 + x * 0.273;
          y = 153 + (y - 105) * 0.426;
        }
        if (kind === Kind.Meadow && x < 627) continue;
        z = (z - 0.16) * 700;
        break;
      case Scene.Hollow:
        z *= 600;
        break;
      case Scene.Lake:
        if (kind === Kind.Disc) {
          x = 710 + (x - 796) * 0.753;
          y = 209 + (y - 228) * 0.753;
          power *= 0.827;
        }
        if (
          x < 827 &&
          kind !== Kind.Disc &&
          kind !== Kind.Cloud &&
          kind !== Kind.Meadow &&
          kind !== Kind.Water
        ) {
          x -= 143 * ease(420, 122, x);
          y += 149 * (1 - ease(524, 816, x));
        }
        z = (z - 0.414) * 593;
        if (kind === Kind.Bank) z *= 0.36;
        break;
      case Scene.Tram:
        z = z * 489 - 226;
        break;
    }
    const letter = String.fromCharCode(sheet[i + 6] + 32);
    world.sky(x, y, z, kind, power, sheet[i + 5], letter);
  }
  cast(world);
  return world.finish(id === Scene.Lake);
}

export async function landscape(progress: (ratio: number) => void, signal?: AbortSignal): Promise<Stage> {
  signal?.throwIfAborted();
  const grid = await elevations(signal);
  progress(0.415);
  const scenes: [Scene, () => Model][] = [
    [Scene.Peaks, () => highland(grid, true, cast)],
    [Scene.Form, () => highland(grid, false, cast)],
    [Scene.Lake, () => develop(Scene.Lake, moonrise)],
    [Scene.Forest, grove],
    [Scene.Wave, sea],
    [Scene.Choir, () => develop(Scene.Choir, nave)],
    [Scene.Beacon, () => develop(Scene.Beacon, lighthouse)],
    [Scene.Hollow, () => develop(Scene.Hollow, repair)],
    [Scene.Return, () => cold(false, grid[1])],
    [Scene.Tracks, () => cold(true, grid[1])],
    [Scene.Tram, () => develop(Scene.Tram, transfer)],
  ];

  const stage: Stage = new Map();
  for (const [id, make] of scenes) {
    // A worker can be terminated mid-build. On the main thread, yield
    // between scenes so cancellation and loader updates can be delivered.
    if (signal) {
      await new Promise<void>((resume) => setTimeout(resume, 0));
      signal.throwIfAborted();
    }
    stage.set(id, make());
    progress(0.415 + (0.462 * stage.size) / scenes.length);
  }
  signal?.throwIfAborted();
  return stage;
}
