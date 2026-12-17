import { bearings } from "./app/gestures";
import { bar } from "./app/header";
import { createIndexMenu } from "./app/index-menu";
import { place } from "./app/journey";
import { failLoading } from "./app/loader";
import { createSections } from "./app/sections";
import { linkIndex } from "./app/selection";
import { theme } from "./app/theme";
import { createTravel } from "./app/travel";
import { preview } from "./app/work";
import { mountTransport } from "./audio/transport";
import { documentElements, followPointer, loadFonts } from "./bootstrap/baseline";
import { enter, startClock } from "./bootstrap/entrance";
import { createFrame } from "./bootstrap/frame";
import { startGraphics } from "./bootstrap/graphics";
import { createNavigation } from "./bootstrap/navigation";
import { createDial } from "./cases/media/dial";
import { createReader } from "./cases/reader";
import terrainUrl from "./scene/assets/terrain.txt?url&no-inline";
import { cancelDecode } from "./shared/lettering";
import { Lifetime } from "./shared/lifetime";
import { disposeScrollEngine, startScrollEngine } from "./shared/page-scroll";
import { total } from "./shared/projects";
import { workAt } from "./shared/scene-stops";

async function start(lifetime: Lifetime) {
  const events = new AbortController();
  const { signal } = events;
  lifetime.defer(() => events.abort());
  const elements = documentElements();
  const { canvas, main, page, header, menu, dialog, file } = elements;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = motion.matches;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const pointer = followPointer(signal);
  const fonts = loadFonts(signal).catch((error) => console.warn("Using fallback type", error));
  const graphics = lifetime.own(startGraphics(canvas, fonts, reduced));

  const travel = createTravel(main, reduced, signal);
  travel.resize();
  startScrollEngine(motion, signal);
  lifetime.defer(disposeScrollEngine);
  const sections = createSections(page, header, terrainUrl);
  lifetime.defer(sections.text.stop);
  const gallery = lifetime.own(preview(page, reduced, coarse));
  const index = lifetime.own(createIndexMenu(menu));
  const selection = reduced ? undefined : lifetime.own(linkIndex(menu));

  const transport = lifetime.own(mountTransport());
  const attach = (root: HTMLElement) => transport.attach(root, reduced);
  const reader = lifetime.own(createReader({ dialog, file, reduced, coarse, attach, pulse: travel.pulse }));
  const dial = lifetime.own(createDial(file, () => reader.state.pick, reader.step));
  bar(header, -1, attach);
  const navigation = lifetime.own(
    createNavigation({
      ...elements,
      sections,
      index,
      gallery,
      reader,
      travel,
      attach,
    }),
  );

  function tap(x: number, y: number) {
    const { active, viewPage } = reader.state;
    if (active < 0) {
      if (sections.lastScene === "work") navigation.openSelected();
      else frame.press(x, y);
    } else if (viewPage === 0) reader.readChapter(1);
    else if (viewPage === 3) navigation.next();
    else {
      reader.turn(1);
      travel.pulse();
    }
  }

  const gestures = lifetime.own(bearings(tap, pointer, reduced, coarse));
  const frame = createFrame({
    ...elements,
    sections,
    index,
    selection,
    gallery,
    dial,
    gestures,
    transport,
    reader,
    navigation,
    travel,
    graphics,
    pointer,
    reduced,
  });
  lifetime.defer(cancelDecode);

  function resize() {
    if (innerHeight <= 0) return;
    travel.resize();
    reader.resize(innerHeight);
  }

  window.addEventListener("resize", resize, { signal });
  window.addEventListener(
    "pagehide",
    (event) => {
      if (!event.persisted) lifetime.dispose();
    },
    { signal },
  );
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) resize();
    },
    { signal },
  );
  document.fonts.addEventListener("loadingdone", reader.settleLeaf, { signal });

  navigation.restore();
  await enter(
    fonts,
    graphics.ready,
    signal,
    () => {
      if (reader.state.active >= 0) reader.settleLeaf();
      else {
        const position = travel.position();
        const id = Math.round(Math.max(0, Math.min(total - 1, position - workAt)));
        sections.paintPage(place(position), id, position);
      }
      frame.update(0, 0);
      startClock(signal, reduced, frame.update, stop);
    },
    () => {
      resize();
      theme();
      frame.update(performance.now(), 0);
    },
  );
  if (!signal.aborted) navigation.activate();
}

const lifetime = new Lifetime();
import.meta.hot?.dispose(() => lifetime.dispose());

function stop(error: unknown) {
  lifetime.rollback();
  failLoading();
  console.error("Portfolio stopped", error);
}

void start(lifetime).catch(stop);
