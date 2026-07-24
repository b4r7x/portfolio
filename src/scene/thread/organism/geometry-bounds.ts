import type { FloatTargetTexture } from "../targets";

export class ThreadGeometryBounds {
  private readonly stateTops = new Map<number, number>();

  constructor(
    private readonly targetTexture: FloatTargetTexture,
    private readonly strands: number,
    private readonly samples: number,
  ) {}

  stateTop(state: number): number {
    const cached = this.stateTops.get(state);
    if (cached !== undefined) return cached;
    const source = this.targetTexture.image.data;
    const stateSize = this.strands * 2 * this.samples * 4;
    const start = state * stateSize;
    const end = start + stateSize;
    let top = 0;
    for (let offset = start; offset < end; offset += 4) {
      top = Math.max(top, Math.hypot(source[offset + 1], source[offset + 2]));
    }
    this.stateTops.set(state, top);
    return top;
  }
}
