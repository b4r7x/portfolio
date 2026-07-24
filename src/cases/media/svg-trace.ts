import type { PortfolioProject, TraceMedia } from "../../shared/projects";

export type TraceView = {
  readonly svg: SVGSVGElement;
  readonly flow: SVGPathElement;
  readonly token: SVGGElement;
};

export function renderTrace(project: PortfolioProject, map: TraceMedia["map"]): TraceView {
  const create = <K extends keyof SVGElementTagNameMap>(
    name: K,
    attributes: Record<string, string>,
    text?: string,
  ): SVGElementTagNameMap[K] => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const svg = create("svg", {
    viewBox: "0 0 1000 540",
    class: "case-view__map",
    role: "img",
    preserveAspectRatio: "xMidYMid meet",
    "aria-label": `System map for ${project.name}: plan, brief, build, validate, retry and review.`,
  });
  const flow = create("path", { class: "case-view__map-flow", d: "M120 170 H500 V380 H804 V170 H880" });
  svg.append(
    create("path", { class: "case-view__map-rail case-view__map-rail--escalate", d: "M728 380 C 728 66 424 66 424 170" }),
    create("path", { class: "case-view__map-rail case-view__map-rail--retry", d: "M728 380 C 700 476 604 476 576 380" }),
    flow,
    create("text", { class: "case-view__map-actor", x: "120", y: "70", "text-anchor": "start" }, map.plannerLabel),
    create("text", { class: "case-view__map-actor", x: "652", y: "452", "text-anchor": "middle" }, map.implementerLabel),
    create("text", { class: "case-view__map-label case-view__map-label--brief", x: "500", y: "288", "text-anchor": "middle" }, map.brief),
    create("text", { class: "case-view__map-label", x: "806", y: "280", "text-anchor": "middle" }, map.evidence),
    create("text", { class: "case-view__map-label case-view__map-label--escalate", x: "576", y: "52", "text-anchor": "middle" }, map.escalate),
    create("text", { class: "case-view__map-label case-view__map-label--retry", x: "652", y: "500", "text-anchor": "middle" }, map.retry),
  );
  map.gates.forEach((gate, gateIndex) => {
    svg.append(create("text", {
      class: "case-view__map-gate",
      x: "728",
      y: String(292 + gateIndex * 22),
      "text-anchor": "middle",
    }, gate));
  });
  project.system.forEach((step, index) => {
    const y = map.implementerSteps.includes(index) ? 380 : 170;
    const x = 120 + (760 * index) / 5;
    const group = create("g", { class: "case-view__map-node", "data-trace-step": String(index), transform: `translate(${x} ${y})` });
    group.append(
      create("circle", { class: "case-view__map-node-ring", r: "27" }),
      create("text", { class: "case-view__map-node-index", y: "5", "text-anchor": "middle" }, String(index + 1).padStart(2, "0")),
      create("text", { class: "case-view__map-node-name", y: y === 170 ? "-42" : "54", "text-anchor": "middle" }, step.label.split("/").at(-1)?.trim() ?? step.label),
    );
    svg.append(group);
  });
  const token = create("g", { class: "case-view__map-token", "aria-hidden": "true" });
  token.append(
    create("rect", { class: "case-view__map-token-body", x: "-32", y: "-14", width: "64", height: "28", rx: "3" }),
    create("text", { class: "case-view__map-token-label", y: "4", "text-anchor": "middle" }, "brief"),
  );
  svg.append(token);
  return { svg, flow, token };
}
