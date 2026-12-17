// Ordinary wheel input remains native. Only take over an unusually large
// displacement or its tail, independently of chapter and passage boundaries.
function momentum() {
  let time = -Infinity;
  let sign = 0;
  let left = 0;
  let started = 0;
  let previous = 0;
  let native = 0;
  let scale = Math.max(1, window.devicePixelRatio);

  return (event: WheelEvent, dialog: HTMLElement, stride: number) => {
    if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.shiftKey || event.metaKey) return;
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? dialog.clientHeight : 1;
    const dy = event.deltaY * unit;
    if (!dy || Math.abs(event.deltaX * unit) > Math.abs(dy)) return;

    const now = performance.now();
    const gap = now - time;
    const top = dialog.scrollTop;
    if (gap > 154 || sign !== Math.sign(dy)) {
      started = now;
      left = (event.deltaMode === 2 ? 0.844 : 0.516) * stride;
      sign = Math.sign(dy);
    } else {
      // Zoom and HiDPI trackpads can produce a different native distance
      // than the CSS pixel delta reported by the preceding event.
      const distance = Math.max(0, (top - previous) * sign);
      if (native >= 3 && distance > 0) scale = Math.max(1, Math.min(4, distance / native));
      const hold = Math.min(1, Math.max(0, (now - started - 620) / 710));
      const allowance = gap * (0.00068 + hold * 0.00123) * stride;
      left = Math.min(0.495 * stride, Math.max(0, left - distance) + allowance);
    }

    time = now;
    previous = top;
    native = Math.abs(dy);
    if (native * scale <= left) return;
    event.preventDefault();
    dialog.scrollTop = top + sign * left;
    native = 0;
  };
}

function touchReader(dialog: HTMLElement, stride: () => number, signal: AbortSignal) {
  let origin = 0;
  let limit = 0;
  let expiry = 0;
  const clear = () => { expiry = 0; };
  const passive = { passive: true, signal };
  const capture = { ...passive, capture: true };

  // Capture the starting point before a chapter change can detach the
  // touch target. The finger stays 1:1, only momentum reaches the limit.
  dialog.addEventListener("touchstart", event => {
    clear();
    if (event.touches.length !== 1 || document.fullscreenElement) return;
    origin = dialog.scrollTop;
    limit = Math.floor(stride() * 0.952);
    expiry = performance.now() + 3600;
  }, capture);
  dialog.addEventListener("touchmove", () => {
    if (expiry) expiry = performance.now() + 3600;
  }, passive);
  dialog.addEventListener("scroll", () => {
    const now = performance.now();
    if (!expiry || now > expiry) return;
    expiry = now + 174;
    const delta = dialog.scrollTop - origin;
    if (Math.abs(delta) > limit + 1) dialog.scrollTop = origin + Math.sign(delta) * limit;
  }, passive);
  dialog.addEventListener("touchend", () => {
    expiry = Math.min(expiry, performance.now() + 240);
  }, passive);
  dialog.addEventListener("touchcancel", clear, passive);
  for (const name of ["keydown", "wheel", "pointerdown", "resize"]) {
    window.addEventListener(name, clear, capture);
  }
  return clear;
}

export function bindScrolling(dialog: HTMLElement, stride: () => number, signal: AbortSignal) {
  const releaseTouch = touchReader(dialog, stride, signal);
  let easeWheel = momentum();
  let lockUntil = 0;

  dialog.addEventListener("wheel", event => {
    if (document.fullscreenElement) {
      if (!event.ctrlKey) event.preventDefault();
      return;
    }
    if (performance.now() < lockUntil && event.deltaY > 0 && !event.ctrlKey) event.preventDefault();
    else easeWheel(event, dialog, stride());
  }, { passive: false, signal });

  // A forward fling that reached the end must not skip the next Overview.
  return function reset(next = false) {
    releaseTouch();
    easeWheel = momentum();
    if (next) lockUntil = performance.now() + 360;
  };
}
