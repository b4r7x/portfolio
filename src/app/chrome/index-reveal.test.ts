import { describe, expect, test } from "vitest";
import { createIndexReveal } from "./index-reveal";

describe("createIndexReveal", () => {
  test("restores row CSS baselines across two ownership cycles", () => {
    const values = new Map<string, string>([["--decode-start", "5ms"]]);
    const style = {
      getPropertyValue: (key: string) => values.get(key) ?? "",
      setProperty: (key: string, value: string) => {
        values.set(key, value);
      },
      removeProperty: (key: string) => {
        values.delete(key);
        return "";
      },
    };
    const spans = [{ textContent: "01" }, { textContent: "PROJECT" }] as HTMLElement[];
    const row = { style, querySelectorAll: () => spans } as unknown as HTMLElement;
    const index = {
      querySelectorAll: () => [row],
      querySelector: () => null,
    } as unknown as HTMLDetailsElement;
    const reduced = {
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    } as unknown as MediaQueryList;
    for (let cycle = 0; cycle < 2; cycle += 1) {
      const handle = createIndexReveal(index, reduced);
      expect(values.get("--decode-start")).not.toBe("5ms");
      expect(values.has("--decode-run")).toBe(true);
      handle.dispose();
      expect(values.get("--decode-start")).toBe("5ms");
      expect(values.has("--decode-run")).toBe(false);
    }
  });
});
