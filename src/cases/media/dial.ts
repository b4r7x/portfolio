import { projects } from "../../shared/projects";

type Rim = { x: number; y: number; w: number; h: number };

// Only the engraved rim captures a drag. Its centre remains available for
// rotating the machine, and the same reader selection drives both controls.
export function createDial(host: HTMLElement, getPick: () => number, onPick: (index: number) => void) {
  const project = projects.find(item => item.slug === "nuke-skills")!;
  const entries = project.registry!.entries;
  const size = entries.length;
  const turn = 2 * Math.PI / size;
  const circle = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  circle.classList.add("notches");
  circle.setAttribute("viewBox", "-110 -110 220 220");
  const marks = entries.map((item, i) => {
    const edge = i === 0 || entries[i - 1].tag !== item.tag;
    const path = `<path d="M-1 -100 L1 -100 L.47 ${edge ? -89 : -94} L-1 -91 Z"/>`;
    return `<g transform="rotate(${360 * i / size})" class="notch${edge ? " major" : ""}">${path}</g>`;
  }).join("");
  circle.innerHTML = `<g aria-hidden="true">
  <circle r="98" class="groove"/>${marks}
  <g class="needle">
    <path d="M0 -89l-4 -9h8Z"/><circle cy="-101" r="3"/>
  </g></g>
  <circle class="bezel" r="98" stroke="transparent" fill="none" tabindex="0" role="slider" aria-label="nuke-skills / Layers" aria-valuemin="1" aria-valuemax="${size}"/>`;
  const bezel = circle.querySelector<SVGCircleElement>(".bezel")!;
  const needle = circle.querySelector<SVGGElement>(".needle")!;
  const notches = circle.querySelectorAll<SVGGElement>(".notch");
  const events = new AbortController();
  const { signal } = events;
  let turning = -1;
  let cx = 0;
  let cy = 0;
  let radius = 0;
  let angle = 0;
  let aim = 0;
  let active = -1;
  let last = "";

  function choose(step: number) {
    const index = (step + size) % size;
    if (index !== getPick()) onPick(index);
  }

  function follow(event: PointerEvent) {
    if (turning !== event.pointerId) return;
    const bearing = Math.atan2(event.clientX - cx, cy - event.clientY);
    choose(Math.round(bearing / turn));
  }

  function release(event: PointerEvent) {
    if (turning === event.pointerId) turning = -1;
  }

  bezel.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || turning !== -1) return;
    turning = event.pointerId;
    bezel.setPointerCapture(turning);
    follow(event);
  }, { signal });
  bezel.addEventListener("pointermove", follow, { signal });
  bezel.addEventListener("pointerup", release, { signal });
  bezel.addEventListener("lostpointercapture", release, { signal });
  bezel.addEventListener("pointercancel", release, { signal });
  bezel.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const pick = getPick();
    const steps: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1,
      PageUp: 5, PageDown: -5, Home: -pick, End: size - 1 - pick,
    };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    choose(pick + steps[event.key]);
  }, { signal });

  function hide() {
    if (active === -1) return;
    if (turning !== -1 && bezel.hasPointerCapture(turning)) bezel.releasePointerCapture(turning);
    active = turning = -1;
    angle = aim = 0;
    circle.remove();
  }

  function update(rim: Rim | null, dt: number, reduced: boolean) {
    if (signal.aborted || !rim || Math.min(rim.w, rim.h) < 134) {
      hide();
      return;
    }
    if (circle.parentElement !== host) host.append(circle);
    const nextRadius = Math.min(rim.w, rim.h) / 2;
    if (cx !== rim.x || cy !== rim.y || radius !== nextRadius) {
      cx = rim.x;
      cy = rim.y;
      radius = nextRadius;
      const diameter = radius * 2.2;
      circle.style.cssText = `top:${cy}px;left:${cx}px;width:${diameter}px;height:${diameter}px`;
      bezel.setAttribute("stroke-width", String(44 * 100 / radius));
    }
    const pick = getPick();
    if (active !== pick) {
      // Take the short arc across the boundary between the last and first entry.
      const delta = pick * turn - angle;
      aim = angle + Math.atan2(Math.sin(delta), Math.cos(delta));
      if (active === -1) angle = aim;
      active = pick;
      bezel.setAttribute("aria-valuenow", String(pick + 1));
      bezel.setAttribute("aria-valuetext", entries[pick].head);
      notches.forEach((mark, i) => mark.classList.toggle("tuned", entries[i].tag === entries[pick].tag));
    }
    const rate = turning !== -1 ? 46 : 17;
    angle = reduced || dt === 0 || Math.abs(aim - angle) < 0.0001
      ? aim
      : angle + (aim - angle) * (1 - Math.exp(-dt * rate));
    const degrees = (angle * 180 / Math.PI).toFixed(3);
    if (degrees !== last) {
      last = degrees;
      needle.setAttribute("transform", `rotate(${degrees})`);
    }
  }

  return {
    update,
    dispose() {
      events.abort();
      hide();
    },
  };
}
