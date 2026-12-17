import type { World } from "../geometry/world";
import { crown } from "./crown";
import { rig } from "./model";
import { muzzle } from "./muzzle";
import { pelt } from "./pelt";

export function inhabit(world: World) {
  // All three passes consume the same seeded stream. Their order fixes the
  // placement of the marks on the face, ears and antlers.
  const animal = rig(world);
  pelt(animal);
  muzzle(animal);
  crown(animal);
}
