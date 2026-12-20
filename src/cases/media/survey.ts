import { agentSkillsProject } from "../../shared/projects/agent-skills";

export type Point = { x: number; y: number };
type Bounds = Pick<DOMRect, "left" | "top" | "width" | "height">;

const tau = Math.PI * 2;
const packed = [4, 1, 7, 3, 5, 0, 2, 6, 8, 9, 10];
const pattern = [
  [0, -0.12], [-0.81, -0.97], [0.24, -1.03], [1, -0.54], [-1, -0.39],
  [-0.57, 0.5], [0.61, 0.3], [0.99, 0.91], [-0.93, 1], [-0.19, 0.95], [0.42, 0.73],
];

function positions(count: number, room: number, radius: number): Point[] {
  if (count <= 5 && Math.min(room, radius) < 72) {
    return [
      { x: 0, y: 0 }, { x: 0, y: -radius }, { x: room, y: 0 },
      { x: 0, y: radius }, { x: -room, y: 0 },
    ].slice(0, count);
  }
  if (count <= 5) {
    return Array.from({ length: count }, (_, i) => {
      if (!i) return { x: 0, y: 0 };
      const angle = tau * (i - 1) / (count - 1) - Math.PI / 2 + 0.41;
      return { x: Math.sin(angle) * room * 0.88, y: Math.cos(angle) * radius * 0.88 };
    });
  }
  if (room < 122 || radius < 110) {
    return packed.map(cell => ({
      x: (cell % 3 - 1) * room,
      y: (Math.floor(cell / 3) - 1.5) * radius * 0.654,
    }));
  }
  return pattern.map(([x, y]) => ({ x: x * room, y: y * radius * 0.91 }));
}

export function createSurvey() {
  // One slot per skill in registry order, even when its category is closed.
  // All coordinates are CSS pixels.
  const sites = new Float32Array(agentSkillsProject.registry.entries.length * 4);
  const currentSites = new Float32Array(sites.length);
  let opening = 0;

  function setSite(slot: number, x: number, y: number, radius: number, intensity: number) {
    sites.set([x, y, radius, intensity], slot * 4);
  }

  function layout(bounds: Bounds, groups: readonly number[][], major: number, current: number) {
    const { width, height } = bounds;
    const cx = bounds.left + width / 2;
    const cy = bounds.top + height / 2;
    const labelWidth = Math.min(width * 0.18, 94);
    const margin = width / 2 - labelWidth / 2;
    const rx = Math.max(42, width / 2 - labelWidth - 28);
    const ry = Math.max(42, height / 2 - 32);
    const radius = Math.min(ry, rx * 1.35);
    const room = Math.min(ry * 1.04, rx);
    const wide = width > 485;
    const perimeter = groups.map((group, i) => {
      const side = i < 3 ? -1 : 1;
      const anchor = { x: margin * side, y: (i % 3 - 1) * height * 0.331 };
      const tick = { x: anchor.x - side * (labelWidth / 2 + 3), y: anchor.y };
      const stem = { x: tick.x - side * 6, y: tick.y };
      if (i !== major) {
        // Dormant nodes form small impressions below the category labels.
        const distance = wide ? 18 : 12;
        group.forEach((index, j) => {
          const angle = (side === -1 ? 0 : Math.PI) + tau * j / group.length;
          const x = anchor.x + Math.cos(angle) * distance;
          const y = anchor.y + (wide ? 26 : 19) + Math.sin(angle) * Math.min(distance * 0.43, 6);
          setSite(index, cx + x, cy + y, wide ? 3.2 : 1.65, 0.18);
        });
      }
      return { anchor, tick, stem };
    });
    const visible = groups[major];
    const seats = positions(visible.length, room, radius);
    const ring = width < 430 || height < 290 ? 15.7 : Math.max(17, Math.min(25, radius * 0.148));
    const nodes = visible.map((index, i) => {
      const { x, y } = seats[i];
      const selected = index === current;
      const size = ring * (selected ? 1.16 : 1);
      setSite(index, cx + x, cy + y, size, selected ? 1 : 0.56);
      return { index, x, y, size, selected };
    });
    return { perimeter, nodes };
  }

  function approachMap(dt: number, open: boolean, reduced: boolean) {
    if (!open && !opening) return;
    // A cold entry starts at its labels. While the map is closing, keep
    // interpolating so a quick reversal continues from the same positions.
    if (!opening || reduced) currentSites.set(sites);
    else {
      const ease = 1 - Math.exp(-dt * 19);
      for (let i = 0; i < sites.length; i++) {
        currentSites[i] += (sites[i] - currentSites[i]) * ease;
      }
    }
    opening = reduced ? Number(open) : Math.min(1, Math.max(0, opening + dt * (open ? 2.12 : -2.95)));
  }

  return { layout, approachMap, currentSites };
}

export type Survey = ReturnType<typeof createSurvey>;
