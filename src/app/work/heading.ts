// The work heading is the one journey heading whose glyphs are animated by the
// DOM. index.html marks it [data-dom-glyphs] so it stays out of the Troika copy
// mask (scene/experience/marker-restore.ts WEBGL_COPY_SELECTOR): a static mesh
// of the resolved title drawn over characters that are still assembling is a
// double image, and the mask is a one-shot snapshot taken at scene start
// (scene/journey/webgl-copy.ts createEntry), so it cannot track the split.
//
// Everything published here is static. The reveal is a pure CSS function of the
// --beat scrub (app/journey/work.css), because the scene writes the copy group's
// opacity and transform every rendered frame (scene/journey/controller.ts, the
// copies.forEach ink write) and a second timeline against it would fight it
// every frame.

const CHAR_STAGGER_SHARE = 0.6;
const MIN_CHAR_SPAN = 0.2;

export function splitWorkHeading(title: HTMLElement): void {
  const original = (title.textContent ?? "").trim();
  const words = original.split(" ").filter((word) => word.length > 0);
  const characters = words.reduce((total, word) => total + [...word].length, 0);
  if (characters === 0) return;
  // Char i completes at step * i + span; span is resolved here rather than in
  // CSS because calc() may only divide by a bare number token.
  const step = CHAR_STAGGER_SHARE / characters;
  const span = Math.max(MIN_CHAR_SPAN, 1 - step * (characters - 1));
  title.classList.add("work-heading");
  title.setAttribute("aria-label", original);
  title.style.setProperty("--char-step", step.toFixed(4));
  title.style.setProperty("--char-span", span.toFixed(4));
  const fragment = document.createDocumentFragment();
  let index = 0;
  words.forEach((word, position) => {
    const wordElement = document.createElement("span");
    wordElement.className = "work-heading__word";
    for (const character of word) {
      const characterElement = document.createElement("span");
      characterElement.className = "work-heading__char";
      characterElement.style.setProperty("--i", String(index));
      characterElement.textContent = character;
      wordElement.append(characterElement);
      index += 1;
    }
    fragment.append(wordElement);
    if (position < words.length - 1) fragment.append(document.createTextNode(" "));
  });
  title.replaceChildren(fragment);
}
