import { landscape } from "./geometry/landscape";

landscape((ratio) => self.postMessage(ratio))
  .then((stage) => {
    // Transfer both buffers of each scene, including empty surface arrays.
    // The renderer becomes their sole owner for context restoration.
    const transfer: ArrayBuffer[] = [];
    for (const { surfaces, marks } of stage.values()) transfer.push(surfaces.buffer, marks.buffer);
    self.postMessage(stage, { transfer });
  })
  .catch(() => self.postMessage(null));
