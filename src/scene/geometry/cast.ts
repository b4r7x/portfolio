import { headland } from "../landscapes/beacon/headland";
import { lantern } from "../landscapes/beacon/lantern";
import { aisle } from "../landscapes/church/aisle";
import { crossStreet } from "../landscapes/lodz/cross-street";
import { tarn } from "../landscapes/tatras/tarn";
import { booth } from "../landscapes/workshop/studio-desk";
import { worktop } from "../landscapes/workshop/worktop";
import { inhabit } from "../wildlife/inhabit";
import { Scene } from "./coordinates";
import type { World } from "./world";

// Each layer advances the same random sequence. The desk and lamp housing
// must be in place before their mechanisms, with the foreground added last.
export function cast(world: World) {
  switch (world.id) {
    case Scene.Peaks:
    case Scene.Form:
      return tarn(world);
    case Scene.Lake:
      return inhabit(world);
    case Scene.Choir:
      return aisle(world);
    case Scene.Beacon:
      lantern(world);
      world.project("diffgazer", 0.676);
      return headland(world);
    case Scene.Hollow:
      world.project("brokebot");
      return worktop(world);
    case Scene.Tram:
      booth(world);
      world.project("scrubline");
      return crossStreet(world);
  }
}
