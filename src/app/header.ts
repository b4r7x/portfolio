import { barLinks } from "./sections";
import { theme } from "./theme";

export function bar(header: HTMLElement, active: number, attachPlayer: (header: HTMLElement) => void): void {
  const links = active < 0
    ? barLinks()
    : '<button class="close" data-close aria-label="Back to work">← <span>Work</span><span class="pname"></span></button>';
  const navigation = header.querySelector(":scope > .mini, :scope > .close");
  if (navigation) {
    // Keep the waveform, theme button, Index and focus through a handoff.
    navigation.outerHTML = links;
    return;
  }

  header.innerHTML = `<a href="/" class="brand" aria-label="b4r7 / voit. · Home">
      <span aria-hidden="true">b4r7</span><span aria-hidden="true">voit.</span>
    </a>
    ${links}
    <div class="tools"><div data-wave="mini"></div><button id="theme"></button><button id="menu" aria-controls="index" aria-expanded="false">Index <b>+</b></button></div>`;
  attachPlayer(header);
  theme();
}
