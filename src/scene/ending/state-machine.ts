export const ENDING_WAIT_MS = 1_200;
export const ENDING_MORPH_MS = 3_200;
export const ENDING_RETURN_MS = 700;

export type EndingStateKind = "away" | "waiting" | "morphing" | "wolf" | "returning";

export type EndingSnapshot = Readonly<{
  readonly kind: EndingStateKind;
  readonly progress: number;
  readonly needsFrame: boolean;
}>;

type EndingState =
  | { readonly kind: "away" }
  | { readonly kind: "waiting"; readonly enteredAt: number }
  | { readonly kind: "morphing"; readonly startedAt: number }
  | { readonly kind: "wolf" }
  | { readonly kind: "returning"; readonly from: number; readonly startedAt: number };

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(value: number): number {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function progressFor(state: EndingState, now: number): number {
  switch (state.kind) {
    case "away":
    case "waiting":
      return 0;
    case "morphing":
      return smoothstep((now - state.startedAt) / ENDING_MORPH_MS);
    case "wolf":
      return 1;
    case "returning":
      return state.from * (1 - smoothstep((now - state.startedAt) / ENDING_RETURN_MS));
    default: {
      const exhaustive: never = state;
      return exhaustive;
    }
  }
}

export class EndingStateMachine {
  private state: EndingState = { kind: "away" };
  private readonly snapshot = {
    kind: "away" as EndingStateKind,
    progress: 0,
    needsFrame: false,
  };

  reset(): void {
    this.state = { kind: "away" };
    this.syncSnapshot(0);
  }

  onVisibilityChange(_hidden: boolean, _now: number): void {
    this.reset();
  }

  interrupt(now: number): void {
    if (this.state.kind === "away" || this.state.kind === "returning") return;
    const progress = progressFor(this.state, now);
    const returning = progress > 0.001;
    this.state = returning
      ? { kind: "returning", from: progress, startedAt: now }
      : { kind: "away" };
    this.syncSnapshot(returning ? progress : 0);
  }

  update(now: number, atBottom: boolean, enabled: boolean): EndingSnapshot {
    if (!enabled) {
      this.reset();
      return this.snapshot;
    }

    if (!atBottom) {
      this.interrupt(now);
    } else if (this.state.kind === "away") {
      this.state = { kind: "waiting", enteredAt: now };
    }

    if (this.state.kind === "waiting" && now - this.state.enteredAt >= ENDING_WAIT_MS) {
      this.state = {
        kind: "morphing",
        startedAt: this.state.enteredAt + ENDING_WAIT_MS,
      };
    }

    if (this.state.kind === "morphing" && now - this.state.startedAt >= ENDING_MORPH_MS) {
      this.state = { kind: "wolf" };
    }

    let progress = progressFor(this.state, now);
    if (this.state.kind === "returning" && progress <= 0.001) {
      this.state = { kind: "away" };
      progress = 0;
    }
    this.syncSnapshot(progress);
    return this.snapshot;
  }

  private syncSnapshot(progress: number): void {
    this.snapshot.kind = this.state.kind;
    this.snapshot.progress = clamp(progress);
    this.snapshot.needsFrame = this.state.kind === "waiting"
      || this.state.kind === "morphing"
      || this.state.kind === "returning";
  }
}
