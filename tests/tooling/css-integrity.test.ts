import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PROJECT_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const LEGACY_STYLESHEET_SHA256 = "60b29ca122f758d206a95355a11f7b71ba350d86cdc139b6d6597c16ee113519";
const STYLE_SLICE_PATHS = [
  "src/app/document.css",
  "src/app/chrome/style.css",
  "src/scene/style.css",
  "src/app/journey.css",
  "src/cases/style.css",
  "src/scene/ending/style.css",
  "src/app/footer.css",
  "src/app/responsive.css",
  "src/app/reduced-motion.css",
];

describe("CSS integrity", () => {
  it("nine CSS slices concatenate to the recorded legacy SHA-256", async () => {
    const slices = await Promise.all(
      STYLE_SLICE_PATHS.map((path) => readFile(join(PROJECT_ROOT, path))),
    );
    const stylesheet = Buffer.concat(slices);
    const hash = createHash("sha256").update(stylesheet).digest("hex");

    expect(hash).toBe(LEGACY_STYLESHEET_SHA256);
  });
});
