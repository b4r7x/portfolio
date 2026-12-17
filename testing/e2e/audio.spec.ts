import { existsSync } from "node:fs";
import { expect, test, type Locator } from "@playwright/test";

const tracks = ["baby", "bipolar", "ethnic", "hexagon", "mehico", "family"];
const missing = tracks.filter((id) => !existsSync(new URL(`../../public/audio/${id}.mp3`, import.meta.url)));
const analysis = new RegExp(`/(?:${tracks.join("|")})(?:-[^/]+)?\\.bin$`);

test.use({ contextOptions: { reducedMotion: "reduce" } });

function playhead(slider: Locator) {
  return slider.evaluate((element: HTMLInputElement) => element.valueAsNumber);
}

test("waits for Play before fetching music, then offers a retry for an unavailable recording", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    const { pathname, searchParams } = new URL(request.url());
    if (searchParams.has("url")) return;
    if (pathname.endsWith(".mp3") || analysis.test(pathname)) requests.push(pathname);
  });
  await page.route("**/audio/*.mp3", (route) => route.fulfill({ status: 404 }));
  await page.goto("/");
  const player = page.locator("#player");
  const play = player.getByRole("button", { name: /^Play / });
  // The player is mounted behind the loader. It must not respond to keys
  // until the cover releases the rest of the document.
  await expect(page.locator("#cover")).toHaveCount(0, { timeout: 15_000 });
  await play.focus();
  await expect(play).toBeFocused();
  expect(requests).toEqual([]);

  await page.keyboard.press("Enter");
  const retry = player.getByRole("button", { name: /^Retry / });
  await expect(retry).toBeVisible();
  await expect(player.getByRole("status")).toHaveText(/\S/);
  await expect.poll(() => requests.some((url) => analysis.test(url))).toBe(true);
  expect(requests).toContain("/audio/baby.mp3");
  await Promise.all([page.waitForRequest("**/audio/*.mp3"), retry.click()]);
  await expect(retry).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(retry).toBeFocused();
  await expect(player.getByRole("status")).toBeHidden();
});

test("plays local recordings, seeks, restores volume, loops and honours the latest track change", async ({ page }) => {
  test.skip(missing.length > 0, `Local recordings missing for ${missing.join(", ")}`);

  await page.goto("/");
  const player = page.locator("#player");
  const play = player.getByRole("button", { name: /^Play / });
  const pause = player.getByRole("button", { name: /^Pause / });
  const next = player.getByRole("button", { name: "Next track" });
  const seek = player.getByRole("slider", { name: /^Seek / });
  const volume = player.getByRole("slider", { name: "Volume" });
  const time = () => playhead(seek);
  await play.click();
  await expect(pause).toBeVisible();
  await expect.poll(time).toBeGreaterThan(0);
  await pause.click();
  await seek.press("Home");
  await expect.poll(time).toBe(0);
  await seek.press("PageUp");
  await expect.poll(time).toBe(10);

  await volume.press("Home");
  await volume.press("ArrowRight");
  await expect(volume).toHaveJSProperty("valueAsNumber", 1);
  await player.getByRole("button", { name: "Mute", exact: true }).click();
  await expect(volume).toHaveJSProperty("valueAsNumber", 0);
  await player.getByRole("button", { name: "Unmute" }).click();
  await expect(volume).toHaveJSProperty("valueAsNumber", 1);
  await play.click();
  await expect.poll(time).toBeGreaterThan(10);

  await player.getByRole("button", { name: "Playlist" }).press("Enter");
  const list = player.getByRole("group", { name: "Playlist" });
  await expect(list.getByRole("link")).toHaveCount(tracks.length);
  const names = await list.getByRole("button").evaluateAll((buttons) => buttons.map((el) => el.ariaLabel!));
  expect(names).toHaveLength(tracks.length);
  await page.keyboard.press("Escape");

  for (const [index, id] of tracks.entries()) {
    if (index > 0) await Promise.all([page.waitForRequest(`**/audio/${id}.mp3`), next.click()]);
    await expect(player).toHaveAccessibleName(names[index]);
    await expect(pause).toBeVisible();
  }
  await expect(seek).toBeEnabled();
  await seek.press("End");
  await expect(player).toHaveAccessibleName(names[0]);
  await expect(pause).toBeVisible();

  // Two choices in the same task replace a pending native Play before
  // its promise can settle. The second choice must keep playing.
  await next.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(player).toHaveAccessibleName(names[2]);
  await expect(pause).toBeVisible();
  await expect.poll(time).toBeGreaterThan(0);
});

test("music continues through Index and the header follows a seek in the scrubline project", async ({ page }) => {
  test.skip(missing.includes(tracks[0]), "The first local recording is missing");
  await page.goto("/");
  const player = page.locator("#player");
  const seek = player.getByRole("slider", { name: /^Seek / });
  const volume = player.getByRole("slider", { name: "Volume" });
  await player.getByRole("button", { name: /^Play / }).click();
  await expect(seek).toBeEnabled();
  await volume.press("Home");
  await seek.press("PageUp");
  await expect.poll(() => playhead(seek)).toBeGreaterThan(10);
  const before = await playhead(seek);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /^Index\b/i }).click();
  const index = page.getByRole("navigation", { name: "Index" });
  await index.locator('a[href="/?project=scrubline"]').click();
  const reader = page.getByRole("dialog");
  await reader.getByRole("navigation").getByRole("button", { name: "Waveform" }).click();
  const waveform = reader.getByRole("slider", { name: /^Seek / });
  await expect.poll(() => playhead(waveform)).toBeGreaterThan(before);
  await waveform.press("PageUp");
  await expect.poll(() => playhead(waveform)).toBeGreaterThan(before + 10);
  const after = await playhead(waveform);

  await page.goBack();
  await expect(reader).toBeHidden();
  await player.getByRole("button", { name: "Expand player" }).click();
  await expect(player.getByRole("button", { name: /^Pause / })).toBeVisible();
  await expect(volume).toHaveJSProperty("valueAsNumber", 0);
  await expect.poll(() => playhead(seek)).toBeGreaterThan(after);
});

test("Index pauses the Diffgazer film and honours a new reduced motion preference before resuming", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?project=diffgazer");
  const reader = page.getByRole("dialog");
  await expect(reader).toBeFocused({ timeout: 15_000 });
  const chapters = reader.getByRole("navigation");
  await chapters.getByRole("button", { name: "Findings" }).click();
  const video = page.locator("video");
  const index = page.getByRole("button", { name: /^Index\b/i });
  await expect.poll(() => video.evaluate((clip: HTMLVideoElement) => clip.currentTime)).toBeGreaterThan(0);

  await index.click();
  await expect(video).toHaveJSProperty("paused", true);
  await page.keyboard.press("Escape");
  await expect(video).toHaveJSProperty("paused", false);

  await index.click();
  await expect(video).toHaveJSProperty("paused", true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await index.click();
  await expect(reader).toBeVisible();
  await expect(video).toHaveJSProperty("paused", true);
  await reader.getByRole("button", { name: "Play", exact: true }).click();
  await expect(video).toHaveJSProperty("paused", false);
  await reader.getByRole("button", { name: "Finding", exact: true }).click();
  await expect(video).toHaveJSProperty("paused", true);
  await expect(reader.getByRole("img")).toBeVisible();
  await chapters.getByRole("button", { name: "Decisions" }).click();
  await expect(video).toHaveCount(0);
});
