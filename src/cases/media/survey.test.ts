import { expect, it } from "vitest";
import { projects } from "../../shared/projects";
import { createSurvey } from "./survey";

const entries = projects.find(project => project.slug === "agent-skills")!.registry!.entries;
const tags = [...new Set(entries.map(entry => entry.tag))];
const groups = tags.map(tag => entries.flatMap((entry, i) => entry.tag === tag ? [i] : []));
const bounds = { width: 650, height: 410, left: 140, top: 65 };

it("keeps every projected skill aligned with its chapter label across compact and wide maps", () => {
  const survey = createSurvey();
  const sites = survey.currentSites;
  expect(sites.length).toBe(entries.length * 4);
  for (const [width, height] of [[214, 146], [334, 262], [650, 410]]) {
    const cx = bounds.left + width / 2;
    const cy = bounds.top + height / 2;
    groups.forEach((group, major) => {
      const current = group[group.length - 1];
      const chart = survey.layout({ ...bounds, width, height }, groups, major, current);
      survey.approachMap(0, true, true);
      expect(chart.nodes.map(node => node.index)).toEqual(group);
      for (const node of chart.nodes) {
        const offset = node.index * 4;
        expect(sites[offset]).toBe(Math.fround(cx + node.x));
        expect(sites[offset + 1]).toBe(Math.fround(cy + node.y));
        expect(sites[offset + 2]).toBe(Math.fround(node.size));
        expect(sites[offset + 3]).toBeCloseTo(node.index === current ? 1 : 0.56);
      }
      entries.forEach((entry, i) => {
        if (entry.tag === tags[major]) return;
        const { anchor } = chart.perimeter[tags.indexOf(entry.tag)];
        expect(Math.abs(sites[4 * i] - (cx + anchor.x))).toBeLessThan(19);
        expect(sites[4 * i + 1]).toBeGreaterThan(cy + anchor.y);
        expect(sites[4 * i + 3]).toBeCloseTo(0.18);
      });
    });
  }
});

it("rings the members of a small category around its first skill without overlap", () => {
  const survey = createSurvey();
  for (const [width, height] of [[214, 146], [334, 262], [650, 410]]) {
    groups.forEach((group, major) => {
      if (group.length > 6) return;
      const { nodes } = survey.layout({ ...bounds, width, height }, groups, major, group[0]);
      expect(nodes[0]).toMatchObject({ x: 0, y: 0 });
      for (const [i, a] of nodes.entries()) {
        for (const b of nodes.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.size + b.size);
        }
      }
    });
  }
});

it("keeps a reversal continuous but snaps on a cold open or a reduced-motion selection", () => {
  const survey = createSurvey();
  const sites = survey.currentSites;
  survey.layout(bounds, groups, 0, 0);
  survey.approachMap(0.05, true, false);
  expect(sites[3]).toBe(1);
  survey.layout(bounds, groups, 1, groups[1][0]);
  survey.approachMap(0.01, false, false);
  const closing = sites[3];
  expect(closing).toBeLessThan(1);
  survey.approachMap(0.01, true, false);
  expect(sites[3]).toBeLessThan(closing);
  expect(sites[3]).toBeGreaterThan(0.18);
  survey.approachMap(0, true, true);
  expect(sites[3]).toBeCloseTo(0.18);
  survey.approachMap(1, false, false);
  survey.layout(bounds, groups, 0, 0);
  survey.approachMap(0, true, false);
  expect(sites[3]).toBe(1);
});
