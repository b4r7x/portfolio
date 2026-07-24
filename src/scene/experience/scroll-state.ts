import { clamp } from "../scalar-math";
import { decayScrollEnergy, followScrollTarget, scrollImpulseEnergy } from "./scroll-lease";

export class ExperienceScrollState {
  position = 0;
  target = 0;
  energy = 0;
  direction = 1;
  private previousPosition = 0;

  readTarget(): void {
    const maximum = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    this.target = clamp(window.scrollY, 0, maximum);
  }

  settleAtTarget(): void {
    this.position = this.target;
    this.previousPosition = this.target;
  }

  freezeAtViewport(): void {
    this.readTarget();
    this.settleAtTarget();
    this.energy = 0;
  }

  advance(delta: number, smoothTouch: boolean): void {
    this.readTarget();
    this.position = followScrollTarget(
      this.position,
      this.target,
      smoothTouch,
      delta,
      window.innerHeight * 1.5,
    );
    const scrollDelta = this.position - this.previousPosition;
    this.previousPosition = this.position;
    const impulse = Math.abs(scrollDelta);
    if (impulse > 0.1 && impulse < window.innerHeight * 0.5) {
      this.direction = Math.sign(scrollDelta);
      this.energy = scrollImpulseEnergy(scrollDelta, window.innerHeight, this.energy);
      return;
    }
    this.energy = decayScrollEnergy(this.energy, delta);
  }

  isAtDocumentEnd(): boolean {
    const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    return this.target >= maximum - 2;
  }
}
