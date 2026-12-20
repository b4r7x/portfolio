import { expect, test } from "vitest";
import { agentSkillsProject } from "../../../shared/projects/agent-skills";
import { Layer } from "../../geometry/world";
import { grove } from "./grove";

test("gives every registry entry its own bearing kind below the animal kinds", () => {
  const { marks } = grove();
  const bearings = new Set<number>();
  for (let i = 3; i < marks.length; i += 8) if (marks[i] >= Layer.Wheel) bearings.add(marks[i]);
  expect(bearings.size).toBe(agentSkillsProject.registry.entries.length);
  expect(Math.max(...bearings)).toBeLessThan(Layer.Animal);
});
