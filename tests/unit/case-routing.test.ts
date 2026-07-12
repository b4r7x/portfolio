import { describe, expect, it } from "vitest";
import {
  buildProjectUrl,
  createCaseEntry,
  createIndexEntry,
  isUnmodifiedPrimaryClick,
  parseHistoryState,
  parseRoute,
} from "../../src/experience/case-routing";

describe("case-study routing", () => {
  it("recognizes a valid project in a directly loaded URL", () => {
    const route = parseRoute(
      new URL("https://example.com/concepts.html?project=diffgazer"),
    );

    expect(route).toEqual({ kind: "case", project: "diffgazer" });
  });

  it.each([
    "https://example.com/concepts.html",
    "https://example.com/concepts.html?project=unknown",
    "https://example.com/concepts.html?project=diffgazer&project=tiny-spec",
  ])("treats an absent or ambiguous project as the index route", (href) => {
    expect(parseRoute(new URL(href))).toEqual({ kind: "index" });
  });

  it("builds a project URL without discarding unrelated query parameters", () => {
    const source = new URL(
      "https://example.com/concepts.html?ref=home&project=tiny-spec&lang=pl#work",
    );

    const destination = buildProjectUrl("nuke-skills", source);

    expect(destination.toString()).toBe(
      "https://example.com/concepts.html?ref=home&project=nuke-skills&lang=pl",
    );
    expect(source.toString()).toBe(
      "https://example.com/concepts.html?ref=home&project=tiny-spec&lang=pl#work",
    );
  });
});

describe("case-study history entries", () => {
  it("creates stable index and case entries", () => {
    expect(
      createIndexEntry({ scrollY: 312, focusProject: "diffgazer" }),
    ).toEqual({
      version: 1,
      kind: "index",
      scrollY: 312,
      focusProject: "diffgazer",
    });
    expect(
      createCaseEntry({
        project: "tiny-spec",
        returnY: 312,
        source: "pushed",
      }),
    ).toEqual({
      version: 1,
      kind: "case",
      project: "tiny-spec",
      returnY: 312,
      source: "pushed",
    });
  });

  it("parses and sanitizes valid history state", () => {
    expect(
      parseHistoryState({
        version: 1,
        kind: "case",
        project: "nuke-skills",
        returnY: 48,
        source: "direct",
        ignored: "not part of the trusted entry",
      }),
    ).toEqual({
      version: 1,
      kind: "case",
      project: "nuke-skills",
      returnY: 48,
      source: "direct",
    });
  });

  it.each<readonly [unknown]>([
    [null],
    ["case"],
    [{ version: 2, kind: "index", scrollY: 0, focusProject: null }],
    [{ version: 1, kind: "unknown" }],
    [{ version: 1, kind: "index", scrollY: -1, focusProject: null }],
    [
      {
        version: 1,
        kind: "index",
        scrollY: 0,
        focusProject: "unknown",
      },
    ],
    [
      {
        version: 1,
        kind: "case",
        project: "unknown",
        returnY: 0,
        source: "direct",
      },
    ],
    [
      {
        version: 1,
        kind: "case",
        project: "diffgazer",
        returnY: Number.NaN,
        source: "direct",
      },
    ],
    [
      {
        version: 1,
        kind: "case",
        project: "diffgazer",
        returnY: 0,
        source: "unknown",
      },
    ],
  ])("rejects malformed history state %#", (state) => {
    expect(parseHistoryState(state)).toBeNull();
  });
});

describe("case-study navigation clicks", () => {
  const primaryClick = {
    altKey: false,
    button: 0,
    ctrlKey: false,
    defaultPrevented: false,
    metaKey: false,
    shiftKey: false,
  };

  it("accepts only an unmodified primary click", () => {
    expect(isUnmodifiedPrimaryClick(primaryClick)).toBe(true);
    expect(isUnmodifiedPrimaryClick({ ...primaryClick, button: 1 })).toBe(false);
    expect(isUnmodifiedPrimaryClick({ ...primaryClick, metaKey: true })).toBe(
      false,
    );
    expect(
      isUnmodifiedPrimaryClick({ ...primaryClick, defaultPrevented: true }),
    ).toBe(false);
  });
});
