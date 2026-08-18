import { describe, expect, test } from "vitest";
import { moduleText } from "./module-source";

describe("cross-domain contract ownership", () => {
  test("owned GSAP handles are killed", () => {
    const ledger = [
      ["src/cases/controller/presentation.ts", [
        "printTweens.add(tween)",
        "...tweens.map((tween) => () => tween.kill())",
        "printTweens.clear()",
        "dispose(): void {",
        "stopTransientMotion();",
      ]],
      ["src/cases/transition.ts", ["timeline = current", "timeline?.kill()", "dispose()", "cancel();"]],
      ["src/cases/handoff.ts", ["tween = gsap.to", "tween?.kill()", "asyncGeneration += 1", "stopAsync();", "reset();"]],
      ["src/cases/content/registry.ts", ["printTween = gsap.fromTo", "printTween?.kill()", "stopMotion();"]],
      ["src/scene/experience.ts", ["loaderTween = gsap.to", "completeExperienceDisposal({", "dispose(): void"]],
      ["src/scene/experience/disposal-plan.ts", ["options.loaderTween?.kill()", "completeCleanup(["]],
      ["src/scene/intro.ts", ["timeline = gsap.timeline", "timeline?.kill()", "settle();", "removeInputs();"]],
      ["src/cases/content/system-steps.ts", [
        "element.animate(", "for (const animation of carriage) animation.cancel();",
        "tick = setInterval(", "clearInterval(tick)", "stopMotion();",
      ]],
    ] as const;

    for (const [path, ownershipChain] of ledger) {
      const owner = moduleText(path);
      for (const step of ownershipChain) expect(owner, `${path} ownership chain includes ${step}`).toContain(step);
    }
  });

  test("owned DOM handles are removed", () => {
    const ledger = [
      ["src/cases/controller/listeners.ts", [
        'document.addEventListener("click", options.onDocumentClick)',
        'document.removeEventListener("click", options.onDocumentClick)',
        'window.addEventListener("resize", options.onResize',
        'window.removeEventListener("resize", options.onResize)',
        'options.reducedMotion.addEventListener("change", options.onReducedMotionChange)',
        'options.reducedMotion.removeEventListener("change", options.onReducedMotionChange)',
        'options.closeButton.addEventListener("click", options.onCloseClick)',
        'options.closeButton.removeEventListener("click", options.onCloseClick)',
        'window.removeEventListener("popstate", options.onPopState)',
        'options.view.removeEventListener("keydown", options.onDialogKeydown)',
        'options.view.removeEventListener("scroll", options.onViewScroll)',
        'document.removeEventListener("pointerover", options.onTriggerIntent)',
        'document.removeEventListener("pointerout", options.onTriggerIntentEnd)',
        'document.removeEventListener("focusin", options.onTriggerIntent)',
      ]],
      ["src/cases/controller/input.ts", [
        "let prepareTimer = 0",
        "window.clearTimeout(prepareTimer)",
        "prepareTimer = window.setTimeout",
        "dispose(): void {",
      ]],
      ["src/cases/content/controller.ts", [
        "hunkObserver?.disconnect()",
        "orientObserver?.disconnect()",
      ]],
      ["src/cases/content/rail.ts", [
        'options.ticks.addEventListener("click", onClick)',
        'options.ticks.removeEventListener("click", onClick)',
        "resize?.disconnect()",
        "disposed = true",
      ]],
      ["src/cases/content/registry.ts", [
        'nav.removeEventListener("click", onNav)',
        'list.removeEventListener("keydown", onKeyDown)',
        'list.removeEventListener("click", onClick)',
      ]],
      ["src/cases/content/system-steps.ts", [
        'nav.removeEventListener("click", onNav)',
        'list.removeEventListener("keydown", onKeyDown)',
        'list.removeEventListener("click", onClick)',
      ]],
      ["src/cases/enhancement/controller.ts", [
        "ambient.dispose()",
        "drain.dispose()",
      ]],
      ["src/cases/enhancement/media-lifecycle.ts", [
        "mediaObserver?.disconnect()",
        "node.removeEventListener(event, listener)",
        "media?.destroy()",
        "mediaLens?.remove()",
      ]],
      ["src/cases/media/controller.ts", [
        "video.removeEventListener(type, listener)",
        'toggleButton.removeEventListener("click", toggleListener)',
        "video.pause()",
        'source.removeAttribute("src")',
        "video.load()",
        "cancelAnimationFrame(startFrame)",
        "mapFrame = requestAnimationFrame(tick)",
        "cancelAnimationFrame(mapFrame)",
        "stopMap()",
        "options.stage.replaceChildren()",
      ]],
      ["src/cases/handoff.ts", [
        'options.root.removeEventListener("click", onTap)',
        'options.view.removeEventListener("touchend", onTouchEnd)',
        'options.view.removeEventListener("touchmove", onTouchMove)',
        'options.view.removeEventListener("touchstart", onTouchStart)',
        'options.view.removeEventListener("wheel", onWheel)',
        "window.clearTimeout(releaseTimer)",
        "window.clearInterval(scrambleTimer)",
        'restoreProperty(options.root, "--case-handoff", rootHandoffBaseline)',
        'restoreProperty(options.view, "--case-fade", viewFadeBaseline)',
      ]],
      ["src/scene/experience/disposal-plan.ts", [
        "cancelAnimationFrame(options.frameRequest)",
        "window.clearTimeout(options.ambientTimer)",
        "options.events.dispose()",
        "options.diagnostics.dispose()",
        "options.context.dispose()",
      ]],
      ["src/scene/experience/events.ts", [
        'window.addEventListener("resize", this.options.resize',
        'window.removeEventListener("resize", this.options.resize)',
        'window.addEventListener("scroll", this.handleScroll',
        'window.removeEventListener("scroll", this.handleScroll)',
        'window.addEventListener("pointermove", this.handlePointerMove',
        'window.removeEventListener("pointermove", this.handlePointerMove)',
        'document.documentElement.addEventListener("pointerleave", this.handlePointerLeave)',
        'document.documentElement.removeEventListener("pointerleave", this.handlePointerLeave)',
        'this.options.reducedMotion.addEventListener("change", this.handleMotionPreferenceChange)',
        'this.options.reducedMotion.removeEventListener("change", this.handleMotionPreferenceChange)',
        'this.options.finePointer.addEventListener("change", this.handleTrailCapabilityChange)',
        'this.options.finePointer.removeEventListener("change", this.handleTrailCapabilityChange)',
        'this.options.hoverPointer.addEventListener("change", this.handleTrailCapabilityChange)',
        'this.options.hoverPointer.removeEventListener("change", this.handleTrailCapabilityChange)',
        'this.options.canvas.addEventListener("webglcontextlost", this.options.loseContext)',
        'this.options.canvas.removeEventListener("webglcontextlost", this.options.loseContext)',
        'document.addEventListener("visibilitychange", this.handleVisibilityChange)',
        'document.removeEventListener("visibilitychange", this.handleVisibilityChange)',
      ]],
      ["src/scene/experience/webgl-copy-preparation.ts", [
        'this.mobileProfile.addEventListener("change", this.restart)',
        'this.mobileProfile.removeEventListener("change", this.restart)',
        "this.deadline = window.setTimeout(", "window.clearTimeout(this.deadline)",
      ]],
      ["src/scene/intro.ts", [
        'options.inputTarget.removeEventListener("wheel", skip)',
        'options.inputTarget.removeEventListener("touchstart", skip)',
      ]],
      ["src/scene/ending/controller.ts", [
        'options.eventTarget.removeEventListener("b4r7x:ending-band-measure", onBandMeasure)',
      ]],
      ["src/scene/journey/material-instrument.ts", [
        'this.controls.addEventListener("pointerover", this.handlePointerOver)',
        'this.controls.removeEventListener("pointerover", this.handlePointerOver)',
        'this.controls.addEventListener("pointerleave", this.handlePointerLeave)',
        'this.controls.removeEventListener("pointerleave", this.handlePointerLeave)',
        'this.controls.addEventListener("focusin", this.handleFocusIn)',
        'this.controls.removeEventListener("focusin", this.handleFocusIn)',
        'this.controls.addEventListener("focusout", this.handleFocusOut)',
        'this.controls.removeEventListener("focusout", this.handleFocusOut)',
        'this.controls.removeEventListener("click", this.handleClick)',
        'this.controls.removeEventListener("keydown", this.handleKeydown)',
        'window.removeEventListener("b4r7x:webgl-fallback", this.handleWebGLFallback)',
        "this.observer.disconnect()",
      ]],
      ["src/app/chrome/menu-field.ts", [
        "dispose(): void {",
        "completeCleanup([",
        "this.mutationObserver?.disconnect()",
        "this.resizeObserver?.disconnect()",
        'this.overlay.removeEventListener("pointermove", this.handlePointerMove)',
        'this.overlay.removeEventListener("pointerleave", this.handlePointerLeave)',
        'document.removeEventListener("visibilitychange", this.sync)',
        'this.reducedMotion.removeEventListener("change", this.sync)',
        'this.desktopMotion.removeEventListener("change", this.sync)',
        "() => this.cancelFrame()",
      ]],
      ["src/app/work/controller.ts", [
        "const workDirectory = createWorkDirectory", "const beatScrub = createBeatScrub",
        "beatScrub.dispose()", "workDirectory.dispose()",
        'index.removeEventListener("focusin", onIndexFocus)', 'directory.removeEventListener("click", onDirectoryClick)',
      ]],
      ["src/app/work/directory.ts", [
        'directory.addEventListener("focusin", onFocusIn)', 'directory.removeEventListener("focusin", onFocusIn)',
        'directory.addEventListener("focusout", onFocusOut)', 'directory.removeEventListener("focusout", onFocusOut)',
        "decodeFrame = requestAnimationFrame(render)", "cancelAnimationFrame(decodeFrame)",
        "entry.decode.stop()", "column.decode.stop()",
      ]],
      ["src/app/work/beat-scrub.ts", [
        'window.addEventListener("scroll", onScroll', 'window.removeEventListener("scroll", onScroll)',
        'reducedMotion.addEventListener("change", onReducedMotionChange)', 'reducedMotion.removeEventListener("change", onReducedMotionChange)',
        "frame = requestAnimationFrame(apply)", "cancelAnimationFrame(frame)", "stop();",
      ]],
      ["src/app/chrome/controller.ts", [
        "footerResize.observe(footer)", "footerResize.disconnect()",
        'window.addEventListener("scroll", requestUpdate', 'window.removeEventListener("scroll", requestUpdate)',
        'window.addEventListener("resize", onResize)', 'window.removeEventListener("resize", onResize)',
        'reducedMotion.addEventListener("change", requestUpdate)', 'reducedMotion.removeEventListener("change", requestUpdate)',
        'window.addEventListener("b4r7x:material-preview", onMaterialPreview)', 'window.removeEventListener("b4r7x:material-preview", onMaterialPreview)',
        'canvas.addEventListener("webglcontextlost", onContextLost)', 'canvas.removeEventListener("webglcontextlost", onContextLost)',
        "frameRequest = requestAnimationFrame(update)", "cancelAnimationFrame(frameRequest)",
        "hashNavigation.dispose()",
        "indexMenu.dispose()",
        "caseScroll.dispose()",
        "endingFooter.dispose()",
        "journeyState.dispose()",
      ]],
      ["src/app/chrome/controller/case-scroll.ts", [
        'caseView.addEventListener("scroll", onCaseScroll', 'caseView.removeEventListener("scroll", onCaseScroll)',
        "caseResize.observe(caseContent)", "caseResize.disconnect()",
        'strip.addEventListener("scroll", sync', 'owner.strip.removeEventListener("scroll", owner.sync)',
        "observer.observe(strip", "owner.observer.disconnect()",
        "rootMutation.observe(root", "rootMutation.disconnect()",
        "caseRail.dispose()",
      ]],
      ["src/app/chrome/controller/hash-navigation.ts", [
        "focusFrame = requestAnimationFrame", "cancelAnimationFrame(focusFrame)",
        "landingFrame = requestAnimationFrame", "cancelAnimationFrame(landingFrame)",
        'skipLink.addEventListener("click", onSkipLinkClick)', 'skipLink.removeEventListener("click", onSkipLinkClick)',
        'document.addEventListener("click", onDocumentClick)', 'document.removeEventListener("click", onDocumentClick)',
        'window.addEventListener("scroll", correctHashLanding', 'hashLanding?.abort()',
        'for (const gesture of ["wheel", "touchstart", "keydown", "pointerdown"]',
      ]],
      ["src/app/chrome/controller/index-menu.ts", [
        "closeTimeout = window.setTimeout", "window.clearTimeout(closeTimeout)",
        'indexToggle.addEventListener("click", onIndexToggleClick)', 'indexToggle.removeEventListener("click", onIndexToggleClick)',
        'index.addEventListener("keydown", onIndexKeyDown)', 'index.removeEventListener("keydown", onIndexKeyDown)',
        'index.addEventListener("toggle", onIndexToggle)', 'index.removeEventListener("toggle", onIndexToggle)',
        'link.addEventListener("click", close)', 'owner.link.removeEventListener("click", owner.close)',
        'link.addEventListener("pointerenter", preview)', 'owner.link.removeEventListener("pointerenter", owner.preview)',
        'link.addEventListener("focus", preview)', 'owner.link.removeEventListener("focus", owner.preview)',
        'indexNav.addEventListener("pointerleave", onIndexNavLeave)', 'indexNav.removeEventListener("pointerleave", onIndexNavLeave)',
        'indexOverlay.addEventListener("click", onIndexOverlayClick)', 'indexOverlay.removeEventListener("click", onIndexOverlayClick)',
        'index.addEventListener("focusout", onIndexFocusOut)', 'index.removeEventListener("focusout", onIndexFocusOut)',
        'document.addEventListener("pointerdown", onDocumentPointerDown)', 'document.removeEventListener("pointerdown", onDocumentPointerDown)',
        "indexReveal.dispose()", "menuField.dispose()",
      ]],
      ["src/app/chrome/controller/ending-footer.ts", [
        'window.addEventListener("b4r7x:ending-progress", onEndingProgress)', 'window.removeEventListener("b4r7x:ending-progress", onEndingProgress)',
        "copyInk.observe(contactCopy", "copyInk.disconnect()",
        "label.decode.stop()", "label.roll?.dispose()",
        "statusDecode.dispose()", "glyphTitle.dispose()",
      ]],
      ["src/app/chrome/contact-title.ts", [
        "frame = requestAnimationFrame(draw)", "cancelAnimationFrame(frame)",
      ]],
      ["src/app/chrome/controller/section-rail.ts", [
        'narrow.addEventListener("change", syncNarrow)', 'narrow.removeEventListener("change", syncNarrow)',
        "rail.remove()",
      ]],
      ["src/app/chrome/scroll-rail.ts", [
        'rail.addEventListener("pointerdown", onPointerDown)', 'rail.removeEventListener("pointerdown", onPointerDown)',
        'rail.addEventListener("pointermove", onPointerMove)', 'rail.removeEventListener("pointermove", onPointerMove)',
        'rail.addEventListener("pointerup", release)', 'rail.removeEventListener("pointerup", release)',
        'rail.addEventListener("pointercancel", release)', 'rail.removeEventListener("pointercancel", release)',
        'rail.addEventListener("pointerenter", onPointerEnter)', 'rail.removeEventListener("pointerenter", onPointerEnter)',
        'rail.addEventListener("pointerleave", onPointerLeave)', 'rail.removeEventListener("pointerleave", onPointerLeave)',
        "rail.remove()",
      ]],
      ["src/scene/journey/controller.ts", [
        "clearStyles()", "anchors.length = 0", "holds.clear()",
        "setJourneyPinWindows(new Map())", "setJourneyPageWindows(new Map())", "syncWorkBandTop(null)", "this.reset()",
      ]],
      ["src/cases/enhancement/ambient.ts", [
        "requestAnimationFrame(tick)", "cancelAnimationFrame(this.raf)", "this.stop()",
      ]],
      ["src/cases/enhancement/media-develop.ts", [
        "state.raf = requestAnimationFrame(frame)", "cancelAnimationFrame(state.raf)",
        "resizeObserver.disconnect()", "gl.deleteTexture(atlasTex)", "gl.deleteTexture(srcTex)",
        "gl.deleteBuffer(quad)", "gl.deleteProgram(program)", "canvas.remove()",
      ]],
      ["src/shared/page-scroll.ts", [
        'media.addEventListener("change", handleMotionChange)',
        'media?.removeEventListener("change", handleMotionChange)',
        "frame = requestAnimationFrame(tick)", "cancelAnimationFrame(frame)", "lenis?.destroy()",
      ]],
      ["src/shared/text-motion.ts", [
        'owner?.addEventListener("pointerenter", play)', 'owner?.removeEventListener("pointerenter", play)',
        'owner?.addEventListener("focus", play)', 'owner?.removeEventListener("focus", play)',
        "frame = requestAnimationFrame(draw)", "cancelAnimationFrame(frame)", "stop();",
      ]],
    ] as const;

    for (const [path, cleanups] of ledger) {
      const owner = moduleText(path);
      for (const cleanup of cleanups) {
        expect(owner, `${path} must release ${cleanup}`).toContain(cleanup);
      }
    }

    expect(moduleText("src/cases/controller/input.ts").match(
      /window\.clearTimeout\(prepareTimer\)/gu,
    )).toHaveLength(3);
  });

});
