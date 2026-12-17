import type { Field } from "../../geometry/field";
import { Camera } from "./camera";
import { canopy } from "./canopy";
import { city } from "./city";
import { interchange } from "./platform";
import { crossing } from "./street";
import { swing } from "./swing";

// Łódź, Piotrkowska Centrum. Keep the ETFE, station lights, glazing
// and reflected light on separate inks for the turntable's audio pass.
export function transfer(field: Field): void {
  const camera = new Camera(field);
  swing(camera);
  interchange(camera);
  canopy(camera);
  crossing(camera);
  city(camera);
  camera.finish();
}
