import { projects } from "../shared/projects";
import type { Section } from "./journey";
import type { Space } from "./viewport";

interface Pointer {
  x: number;
  y: number;
  active: boolean;
}

const revolution = 2 * Math.PI;
const holdDelay = 320;

function clip(value: number, bound: number): number {
  return Math.min(bound, Math.max(-bound, value));
}

function gripLabel(scene: Section, id: number, stage: number): string {
  if (scene === "work") {
    const project = projects[id];
    if (stage === 3) return "Next case, " + projects[(id + 1) % projects.length].name;
    if (stage === 0) return project.exhibit.label + ", " + project.name;
    return (stage > 0 ? "Next, " : "Open project, ") + project.name;
  }
  if (scene === "about") return "Cathedral / Code";
  if (scene === "form") return "Giewont / Code";
  if (scene === "contact") return "Deer to wolf / Code";
  return "Deer / Code";
}

export function bearings(
  tap: (x: number, y: number) => void,
  pointer: Pointer,
  reduced: boolean,
  coarse: boolean,
) {
  const events = new AbortController();
  const { signal } = events;
  const grip = document.createElement("button");
  grip.type = "button";
  grip.className = "grip";
  const painted: Space = { x: 0, y: 0, w: 1, h: 1 };
  let area = painted;
  const touch = { depth: 0 };
  let work = false;
  let previousScene: Section | undefined;
  let previousId = -1;
  let previousStage = -1;
  let down = -1;
  let spaceHeld = false;
  let drag = false;
  let pressedAt = 0;
  let movedAt = 0;
  let holdStart = 0;
  let x = 0, y = 0;
  let yaw = 0, incline = 0;
  let vx = 0, vy = 0;
  let thrust = 0, lean = 0;
  let over = 0, vertical = 0;

  function approach(value: number, target: number, dt: number, rate: number): number {
    return reduced || !dt ? target : value + (target - value) * (1 - Math.exp(-dt * rate));
  }

  function beginHold() {
    holdStart = performance.now();
    touch.depth = 0;
  }

  function release() {
    down = -1;
    delete grip.dataset.drag;
  }

  grip.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || down !== -1) return;
    grip.setPointerCapture(event.pointerId);
    x = event.clientX;
    y = event.clientY;
    movedAt = pressedAt = event.timeStamp;
    down = event.pointerId;
    beginHold();
    drag = false;
    vx = vy = 0;
  }, { signal });

  grip.addEventListener("pointermove", event => {
    if (event.pointerId !== down) return;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (!drag && Math.hypot(dx, dy) < 5) return;
    drag = true;
    grip.dataset.drag = "true";
    const limit = work ? 1 : 0.34;
    const seconds = Math.min(0.09, Math.max(0.006, (event.timeStamp - movedAt) * 0.001));
    const turn = dx * limit * (work ? 4 : 2.5) / Math.max(125, Math.min(area.h, area.w));
    const tilt = (event.pointerType === "touch" ? 0.28 : 1) * dy * limit * 1.65 / Math.max(120, area.h);
    thrust += turn;
    lean = clip(lean - tilt, work ? 0.96 : 0.22);
    if (!work) thrust = clip(thrust, 0.7);
    vx += (clip(turn / seconds, 8) - vx) * 0.37;
    vy += (clip(-tilt / seconds, 4) - vy) * 0.32;
    x = event.clientX;
    y = event.clientY;
    movedAt = event.timeStamp;
  }, { signal });

  grip.addEventListener("lostpointercapture", release, { signal });
  grip.addEventListener("pointercancel", release, { signal });
  grip.addEventListener("pointerup", event => {
    if (event.pointerId !== down) return;
    release();
    if (event.timeStamp - movedAt > 100 || reduced) vx = vy = 0;
    if (!drag && event.timeStamp - pressedAt < holdDelay) tap(event.clientX, event.clientY);
  }, { signal });

  grip.addEventListener("click", event => {
    if (event.detail === 0) tap(area.x, area.y);
  }, { signal });
  grip.addEventListener("blur", () => { spaceHeld = false; }, { signal });
  grip.addEventListener("keyup", event => {
    if (event.code !== "Space" || !spaceHeld) return;
    event.preventDefault();
    spaceHeld = false;
    if (performance.now() - holdStart < holdDelay) tap(area.x, area.y);
  }, { signal });
  grip.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === "Space") {
      event.preventDefault();
      if (!spaceHeld) beginHold();
      spaceHeld = true;
      return;
    }
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!direction) return;
    event.stopPropagation();
    event.preventDefault();
    if (work) thrust += direction * 0.45;
    else thrust = clip(thrust + direction * 0.18, 0.7);
  }, { signal });

  function position(box: Space) {
    // The frame loop updates the same box in place, so keep its last values.
    const width = work ? Math.min(box.w, box.h * 1.2) : box.w;
    const left = (box.x - width / 2).toFixed(2);
    const top = (box.y - box.h / 2).toFixed(2);
    grip.style.cssText = `width:${width}px;height:${box.h}px;transform:translate3d(${left}px,${top}px,0)`;
    Object.assign(painted, box);
  }

  function rotate(dt: number, box: Space, scene: Section, id: number, detail: boolean, covered: boolean) {
    work = scene === "work";
    const changed = previousScene !== scene || (work && previousId !== id);
    if (changed) {
      previousScene = scene;
      previousId = id;
      touch.depth = 0;
      vx = vy = 0;
      thrust = lean = 0;
      yaw -= Math.round(yaw / revolution) * revolution;
    }
    const host = document.getElementById(detail ? "case" : "page")!;
    if (grip.parentElement !== host) host.prepend(grip);
    if (grip.hidden !== covered) grip.hidden = covered;
    const stage = detail ? Number(host.dataset.part) : -1;
    if (changed || stage !== previousStage) {
      grip.setAttribute("aria-label", gripLabel(scene, id, stage));
      previousStage = stage;
    }
    if (changed || box.x !== painted.x || box.y !== painted.y || box.w !== painted.w || box.h !== painted.h) {
      position(box);
    }
    area = box;

    const engaged = down !== -1;
    const reveal = ((engaged && !drag) || spaceHeld) && performance.now() - holdStart >= holdDelay
      && ((work && !covered) || scene === "top" || scene === "contact");
    touch.depth = reduced ? Number(reveal) : Math.min(1, Math.max(0, touch.depth + dt * (reveal ? 1.31 : -2.28)));
    const follow = !reduced && !coarse && pointer.active && !engaged;
    const dx = clip((pointer.x - box.x) / box.w, 1);
    const dy = clip((pointer.y - box.y) / box.h, 1);
    over = approach(over, follow ? dx * (work ? 0.19 : 0.075) : 0, dt, 4.7);
    vertical = approach(vertical, follow ? -dy * (work ? 0.08 : 0.04) : 0, dt, 4.7);

    if (!engaged && !reduced) {
      thrust += vx * dt;
      lean = clip(lean + vy * dt, work ? 0.98 : 0.23);
      if (!work) thrust = clip(thrust, 0.72);
      vx *= Math.exp(-dt * 5.45);
      vy *= Math.exp(-dt * 6.2);
      if (performance.now() - movedAt > 2140) {
        lean *= Math.exp(-dt * 1.41);
        thrust = approach(thrust, Math.round(thrust / revolution) * revolution, dt, 1.3);
      }
    }
    yaw = approach(yaw, thrust, dt, engaged ? 27 : 13.8);
    incline = approach(incline, lean, dt, engaged ? 21 : 10);
    return { azimuth: yaw + over, altitude: incline + vertical, touch };
  }

  return {
    rotate,
    dispose() {
      events.abort();
      grip.remove();
    },
  };
}
