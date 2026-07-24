import type { Vector2 } from "three";
import type { EndingControllerHandle } from "../ending/controller";
import type { IntroControllerHandle } from "../intro";
import type { PixelTrailPass } from "../trail/pixel-pass";
import type { TrailMode } from "../trail/mode";
import { constructWithRollback } from "../construction";

type ExperienceEventOptions = {
  readonly canvas: HTMLCanvasElement;
  readonly reducedMotion: MediaQueryList;
  readonly finePointer: MediaQueryList;
  readonly hoverPointer: MediaQueryList;
  readonly introController: IntroControllerHandle;
  readonly endingController: EndingControllerHandle;
  readonly pointer: Vector2;
  readonly pointerTarget: Vector2;
  readonly pixelTrail: PixelTrailPass;
  readonly readTrailMode: () => TrailMode;
  readonly setScrollTarget: () => void;
  readonly resize: () => void;
  readonly measureJourney: () => void;
  readonly syncTrailMode: () => void;
  readonly requestFrame: () => void;
  readonly loseContext: () => void;
};

export class ExperienceEvents {
  constructor(private readonly options: ExperienceEventOptions) {}

  bind(): void {
    constructWithRollback((scope) => {
      window.addEventListener("resize", this.options.resize, { passive: true });
      scope.defer(() => window.removeEventListener("resize", this.options.resize));
      window.addEventListener("scroll", this.handleScroll, { passive: true });
      scope.defer(() => window.removeEventListener("scroll", this.handleScroll));
      window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
      scope.defer(() => window.removeEventListener("pointermove", this.handlePointerMove));
      document.documentElement.addEventListener("pointerleave", this.handlePointerLeave);
      scope.defer(() => document.documentElement.removeEventListener(
        "pointerleave",
        this.handlePointerLeave,
      ));
      this.options.reducedMotion.addEventListener("change", this.handleMotionPreferenceChange);
      scope.defer(() => this.options.reducedMotion.removeEventListener(
        "change",
        this.handleMotionPreferenceChange,
      ));
      this.options.finePointer.addEventListener("change", this.handleTrailCapabilityChange);
      scope.defer(() => this.options.finePointer.removeEventListener(
        "change",
        this.handleTrailCapabilityChange,
      ));
      this.options.hoverPointer.addEventListener("change", this.handleTrailCapabilityChange);
      scope.defer(() => this.options.hoverPointer.removeEventListener(
        "change",
        this.handleTrailCapabilityChange,
      ));
      this.options.canvas.addEventListener("webglcontextlost", this.options.loseContext);
      scope.defer(() => this.options.canvas.removeEventListener(
        "webglcontextlost",
        this.options.loseContext,
      ));
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
      scope.defer(() => document.removeEventListener(
        "visibilitychange",
        this.handleVisibilityChange,
      ));
    });
  }

  dispose(): void {
    window.removeEventListener("resize", this.options.resize);
    window.removeEventListener("scroll", this.handleScroll);
    window.removeEventListener("pointermove", this.handlePointerMove);
    document.documentElement.removeEventListener("pointerleave", this.handlePointerLeave);
    this.options.reducedMotion.removeEventListener("change", this.handleMotionPreferenceChange);
    this.options.finePointer.removeEventListener("change", this.handleTrailCapabilityChange);
    this.options.hoverPointer.removeEventListener("change", this.handleTrailCapabilityChange);
    this.options.canvas.removeEventListener("webglcontextlost", this.options.loseContext);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
  }

  private readonly handleScroll = (): void => {
    this.options.setScrollTarget();
    if (window.scrollY > 8) this.options.introController.dispose();
    // Opening or closing the index overlay dispatches a scroll event; folding a
    // trail-mode resync in here lets the overlay's open state suppress the
    // interactive mask/composer path underneath it.
    this.options.syncTrailMode();
    this.options.requestFrame();
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.options.readTrailMode().kind !== "interactive") return;
    this.options.pointerTarget.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -((event.clientY / window.innerHeight) * 2 - 1),
    );
    this.options.pixelTrail.pointer(
      event.clientX / window.innerWidth,
      1 - event.clientY / window.innerHeight,
    );
    this.options.requestFrame();
  };

  private readonly handlePointerLeave = (): void => {
    this.options.pointerTarget.set(0, 0);
    this.options.requestFrame();
  };

  private readonly handleMotionPreferenceChange = (): void => {
    if (this.options.reducedMotion.matches) {
      this.options.introController.dispose();
      this.options.pointer.set(0, 0);
      this.options.pointerTarget.set(0, 0);
    }
    this.options.syncTrailMode();
    this.options.measureJourney();
    this.options.requestFrame();
  };

  private readonly handleTrailCapabilityChange = (): void => {
    this.options.syncTrailMode();
    this.options.requestFrame();
  };

  private readonly handleVisibilityChange = (): void => {
    this.options.endingController.onVisibilityChange();
    this.options.syncTrailMode();
    if (!document.hidden) this.options.requestFrame();
  };
}
