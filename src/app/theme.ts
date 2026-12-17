// The document chooses the paper before first paint. Only an explicit
// change by the reader should replace their stored preference.
export function theme(toggle = false): void {
  const root = document.documentElement;
  if (toggle) {
    root.dataset.theme = root.dataset.theme === "black" ? "white" : "black";
    try {
      localStorage.setItem("paper-f", root.dataset.theme);
    } catch {
      // Storage can be blocked even while the page is fully interactive.
    }
  }

  const dark = root.dataset.theme === "black";
  const action = dark ? "Light" : "Dark";
  const button = document.getElementById("theme")!;
  document.querySelector('meta[name="theme-color"]')!.setAttribute("content", dark ? "#111110" : "#f1f0eb");
  button.textContent = action;
}
