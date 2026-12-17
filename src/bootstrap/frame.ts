import { createCrossing } from "../app/crossing";
import { showSamples } from "../app/form";
import type { bearings } from "../app/gestures";
import type { createIndexMenu } from "../app/index-menu";
import { end, place } from "../app/journey";
import { alignMoon } from "../app/loader";
import { type createSections, stamp } from "../app/sections";
import type { linkIndex } from "../app/selection";
import type { Travel } from "../app/travel";
import { frameBox, landscape, upright } from "../app/viewport";
import type { preview } from "../app/work";
import type { mountTransport } from "../audio/transport";
import type { createDial } from "../cases/media/dial";
import type { Reader } from "../cases/reader";
import type { SceneFrame } from "../scene/frame";
import { decode, drawDecode } from "../shared/lettering";
import { scroll } from "../shared/page-scroll";
import { projects, total } from "../shared/projects";
import type { Graphics } from "./graphics";
import type { Navigation } from "./navigation";
import { workAt } from "../shared/scene-stops";

type FrameInputs = {
  page: HTMLElement;
  file: HTMLElement;
  menu: HTMLElement;
  sections: ReturnType<typeof createSections>;
  index: ReturnType<typeof createIndexMenu>;
  selection?: ReturnType<typeof linkIndex>;
  gallery: ReturnType<typeof preview>;
  dial: ReturnType<typeof createDial>;
  gestures: ReturnType<typeof bearings>;
  transport: ReturnType<typeof mountTransport>;
  reader: Reader;
  navigation: Navigation;
  travel: Travel;
  graphics: Graphics;
  pointer: SceneFrame["pointer"];
  reduced: boolean;
};

export function createFrame({
  page,
  file,
  menu,
  sections,
  index,
  gallery,
  selection,
  gestures,
  dial,
  transport,
  reader,
  navigation,
  travel,
  graphics,
  pointer,
  reduced,
}: FrameInputs) {
  const root = document.documentElement;
  const { state, media } = reader;
  const crossing = createCrossing(reduced);
  const plate = frameBox("work", false);
  let press: SceneFrame["press"];
  let spin = 0;
  let activeTilt = 0;
  let exposure = 100;

  function expose(host: HTMLElement, amount: number, interrupted: boolean) {
    if (exposure === amount) return;
    root.style.setProperty("--exposure", String(amount / 100));
    page.classList.toggle("unprinted", amount < 3);
    if (exposure < 3 && amount >= 3 && interrupted) decode(host);
    exposure = amount;
  }

  function update(now: number, dt: number) {
    const t = now / 1000;
    const dark = root.dataset.theme === "black";
    const detail = state.active >= 0;
    const loading = !root.dataset.ready;

    reader.sample();
    transport.react(
      t,
      detail ? state.position : travel.position() / end,
      detail ? state.carrying : scroll.env,
      dark,
      reduced,
    );
    drawDecode(now);
    if (!menu.hidden || detail) sections.text.stop();

    const base = {
      t: reduced ? 0 : t,
      dark,
      width: innerWidth,
      height: innerHeight,
      dpr: devicePixelRatio,
      loading,
      pointer,
      currentSites: media.currentSites,
      music: transport.needle,
      disc: transport.signal,
    };
    if (!menu.hidden) {
      const row = index.indexFrame();
      graphics.draw({
        ...base,
        scene: "index",
        id: row.id,
        crossing: row.crossing,
        page: travel.position(),
        part: -1,
        piece: 0,
        detail: false,
        motion: 0,
        spin,
        activeTilt,
        pressure: 0,
        travel: 0,
        exhibit: null,
      });
      return;
    }

    const { position, leg, energy } = travel.advance();
    const scene = detail ? "work" : place(position);
    const host = detail ? file : page;
    // The page transitions its outgoing and incoming type together. Only
    // the reader still waits for its exhibit to settle on a direct jump.
    const pause = detail && !!leg && upright() && leg.u < 0.418;
    if (host.classList.contains("registering") !== pause) {
      host.classList.toggle("registering", pause);
      if (!pause) decode(host);
    }
    // Let the new scenery form before its text appears on a long trip.
    // An interrupted flight has no reveal frame, so restart its decode.
    const start = upright() ? 0.2 : 0.57;
    const finish = upright() ? 0.64 : 0.905;
    const u = detail && leg ? Math.min(1, Math.max(0, (leg.u - start) / (finish - start))) : 1;
    expose(host, Math.round(100 * u * u * (3 - 2 * u)), !leg && !detail && sections.lastScene === scene);
    const work = Math.min(total - 1, Math.max(0, position - workAt));
    const choice = gallery.sample(t, work, scene === "work", state.active);
    const { id, bridge } = choice;
    if (detail) {
      if (reader.update(dt)) return navigation.next();
    } else {
      sections.paintPage(scene, id, position, !!leg);
      sections.text.update();
      if (scene === "form") showSamples(position, reduced);
      if (scene === "contact") stamp(position, reduced);
    }
    const cut = crossing(choice, work, detail ? state.advance : null, dt, scroll.jumped);
    if (scene === "work") gallery.present(cut.a, cut.b, cut.u);
    const strength = Math.max(
      energy,
      detail ? state.carrying : scroll.env,
      bridge ? 1.24 * bridge.mix * (1 - bridge.mix) : 0,
      leg ? 0.42 * Math.sin(Math.PI * leg.u) : 0,
    );
    const motion = reduced ? 0 : strength * (detail ? state.direction : scroll.dir);
    const box = frameBox(scene, detail, id);
    const follow = reduced || t === 0 || (scroll.jumped && !leg) ? 1 : 1 - Math.exp(-dt * (leg ? 5.5 : 12));
    for (const key of ["x", "y", "w", "h"] as const) {
      const delta = box[key] - plate[key];
      plate[key] = Math.abs(delta) < 0.1 ? box[key] : plate[key] + delta * follow;
    }

    const project = projects[id];
    const showing = detail && state.viewPage === 1;
    const video = project.media.kind === "video";
    media.approachMap(dt, showing && project.media.kind === "map", reduced);
    media.lens(scene === "work" && video ? dt : 1, showing && video, reduced);
    const gesture = gestures.rotate(dt, plate, scene, id, detail, showing && project.media.kind !== "figure");
    spin = gesture.azimuth;
    activeTilt = gesture.altitude;
    const projection = graphics.draw({
      ...base,
      scene,
      detail,
      id,
      page: detail ? workAt + id : position,
      crossing: cut,
      leg,
      motion,
      spin,
      activeTilt,
      press,
      pressure: gesture.touch.depth,
      part: detail ? state.viewPage : -1,
      piece: state.piece,
      travel: detail ? state.passage : 0,
      exhibit: showing ? media.exhibitRect() : null,
    });
    press = undefined;
    if (loading && projection) alignMoon(projection.moon);
    if (projection?.film || (!projection && showing && video)) media.printFilm(dark);
    const dialVisible = showing && project.slug === "nuke-skills" && !landscape.matches;
    dial.update(dialVisible && projection ? projection.rim : null, dt, reduced);
    // Submit the scene before painting the Index transfer. Its CSS writes
    // should not force another layout while we are measuring the exhibit.
    selection?.update(now);
  }

  return {
    update,
    press(x: number, y: number) {
      press = [x, y];
    },
  };
}
