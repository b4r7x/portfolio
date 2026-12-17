import type { Shot } from "./choreography";
import type { SceneFrame, Vec } from "./frame";
import { Scene } from "./geometry/coordinates";
import { ease, limit, mix } from "./geometry/field";
import { kickMotion } from "./shaders/audio";

const { min, max, abs, sin, cos, exp } = Math;

export interface Lens {
  cx: number;
  cy: number;
  mag: number;
  yaw: number;
  tilt: number;
  zoom: number;
  chapter: number;
  tall: boolean;
}

// A drag on the scenery moves the camera independently of a turn applied
// to the project. Buttons and media retain their own pointer gestures.
function controls(signal: AbortSignal) {
  const hand = {
    drag: -1, turn: 0, pitch: 0,
    sx: -1000, sy: -1000, press: -8,
  };
  let startX = 0, startY = 0;
  window.addEventListener("pointerdown", event => {
    if (event.button || !event.isPrimary || !(event.target instanceof Element)) return;
    if (event.target.closest("a,button,input,video,#index,#exhibit,.bezel,#player")) return;
    hand.sx = startX = event.clientX;
    hand.sy = startY = event.clientY;
    hand.press = performance.now() / 1000;
    hand.drag = event.pointerId;
  }, { passive: true, signal });

  window.addEventListener("pointermove", event => {
    if (event.pointerId !== hand.drag) return;
    hand.turn = min(0.459, max(-0.459, (event.clientX - startX) / window.innerWidth * 1.63));
    hand.pitch = min(0.086, max(-0.107, (event.clientY - startY) / window.innerHeight * 0.41));
  }, { passive: true, signal });

  function release() {
    hand.drag = -1;
    hand.turn = 0;
  }
  for (const name of ["pointercancel", "pointerup", "blur"]) window.addEventListener(name, release, { signal });

  return hand;
}

function framing(id: Scene) {
  switch (id) {
    case Scene.Forest: return 0.922;
    case Scene.Tram: return 0.936;
    case Scene.Wave: return 0.978;
    case Scene.Choir: return 0.956;
    default: return 1;
  }
}

function portraitHeight({ scene, width, height, detail }: SceneFrame, compactBook: boolean) {
  if (compactBook) return min(0.365, max(58, height - 263) / height);
  // The six 44px Index rows and heading leave a shorter strip on phones.
  if (scene === "index") return min(0.361, max(100, height - 280) / height);
  if (detail) return 0.39;
  if (width <= height && height < 646 && scene !== "top") {
    if (scene === "work") return 0.4 + 0.08 * ease(360, 418, height);
    return scene === "contact" ? 0.461 : 0.48;
  }
  if (scene === "work") return 0.552 - 0.039 * ease(0.481, 0.678, width / height);
  return scene === "top" ? 0.545 : 0.495;
}

// Top moves the image below the fixed controls. Crop shortens its projected
// height by that many pixels. Water can run farther into the bottom fade.
function marginsFor({ scene, detail, height: h, width: w }: SceneFrame, id: Scene, short: number) {
  if (short) {
    const top = (id === Scene.Wave ? 0 : scene === "top" ? 6 : 16) * short;
    return { top, crop: top, coast: id === Scene.Wave ? short : 0 };
  }
  if (w > h) return { top: 0, crop: 0, coast: 0 };
  if (detail) {
    const compact = 1 - ease(568, 646, h);
    const top = (id === Scene.Beacon ? 48 : 41) * compact;
    return { top, crop: top, coast: id === Scene.Wave ? compact : 0 };
  }
  if (scene === "top") {
    const top = max(0, 60 - 0.071 * h) * (1 - ease(680, 760, h));
    return { top, crop: top * (1 - ease(315, 470, h)), coast: 0 };
  }
  if (scene === "work" && id === Scene.Beacon) {
    const top = (62 - 0.036 * h) * (1 - ease(800, 940, h));
    return { top, crop: top * (1 - ease(460, 780, h)), coast: 0 };
  }
  const top = (scene === "work" || scene === "index" ? 42 : 36) * (1 - ease(550, 760, h));
  return { top, crop: top, coast: id === Scene.Wave ? 1 - ease(568, 760, h) : 0 };
}

function perspective({ score, phrase }: SceneFrame["music"]) {
  const [response, , pan, spread] = phrase;
  switch (score[0]) {
    case 1: return response * (0.039 * pan);
    case 2: return response * (0.028 * pan);
    case 4: return response * (-0.024 * spread);
    case 5: return response * (0.016 * pan);
    default: return 0;
  }
}

export function createCamera(reduced: boolean, dry: boolean, signal: AbortSignal) {
  const hand = controls(signal);
  let prior = -1, visit = -1;
  let previousTall: boolean | undefined;
  let px = 0, py = 0, x = -500, y = -500, warm = 0;
  let chapter = 0, yaw = 0, slide = 0, iris = 0, echo = 0;
  let heightRatio = 0, widthRatio = 0, drift = 0, glide = 0;
  let headroom = 0, crop = 0, coast = 0;
  const windowBox: Vec = [0, 0, 1, 1];

  return (frame: SceneFrame, { cut, id, menu, passage }: Shot) => {
    const { width: w, height: h, t, detail, part, page, pointer, music, motion } = frame;
    const tall = (h >= 500 || w <= h) && (w < 760 || w < 576 + h * 0.525);
    const low = h < 500 && !tall;
    const dt = max(0, min(0.065, t - prior));
    prior = t;
    const clock = reduced ? 0 : t;
    const approach = (value: number, target: number, rate: number) =>
      reduced || dry || dt === 0 ? target : mix(value, target, 1 - exp(-dt * rate));

    if (frame.press && !menu && !detail) {
      [hand.sx, hand.sy] = frame.press;
      hand.press = t;
    }
    const active = !reduced && pointer.active;
    if (active && (x !== pointer.x || y !== pointer.y)) {
      x = pointer.x;
      y = pointer.y;
      visit = t;
    }
    const power = active ? 0.228 + 0.772 * (1 - ease(0.071, 0.538, t - visit)) : 0;
    warm = approach(warm, power, 17);
    px = approach(px, active ? pointer.x / w - 0.5 : 0, 4.36);
    py = approach(py, active ? pointer.y / h - 0.5 : 0, 4.36);
    if (hand.drag < 0) hand.pitch = approach(hand.pitch, 0, 4.23);
    chapter = approach(chapter, detail && !menu ? 1 - ease(2.24, 3.54, frame.travel) : 0, 6.83);
    slide = approach(slide, Number(menu), 5.32);

    // Keep the last aperture in CSS coordinates while it closes. It can
    // fade over the same subject, but must never cut into a different one.
    const reading = part === 1 && detail && !menu;
    const compactBook = tall && h < 478 && reading && (id === Scene.Wave || id === Scene.Forest);
    const exhibit = reading && !compactBook ? frame.exhibit : null;
    if (exhibit) {
      windowBox[0] = exhibit.x + exhibit.width * 0.5;
      windowBox[1] = exhibit.y + exhibit.height * 0.5;
      windowBox[2] = exhibit.width * 0.5;
      windowBox[3] = exhibit.height * 0.5;
    }
    iris = approach(iris, Number(!!exhibit), exhibit ? 12.369 : 7.8);
    if (exhibit) echo = id;
    else if (iris < 0.001 || echo !== id) iris = 0;

    const aim = tall ? portraitHeight(frame, compactBook) : 1;
    const short = low ? (1 - ease(420, 760, w)) * (1 - slide) : 0;
    const reduction = frame.scene === "top" ? 0.115 : id === Scene.Wave ? 0.397 : 0.26;
    const span = tall ? 1 : mix(framing(cut.a), framing(cut.b), cut.u) * (1 - short * reduction);
    const margins = marginsFor(frame, id, short);
    // Text switches columns on the first frame after rotation. Easing from
    // the old layout would briefly draw the scenery over the new column.
    const reframe = (value: number, target: number, rate = 7.631) =>
      previousTall === tall ? approach(value, target, rate) : target;
    headroom = reframe(headroom, margins.top);
    crop = reframe(crop, margins.crop);
    coast = reframe(coast, margins.coast);
    heightRatio = reframe(heightRatio, aim);
    widthRatio = reframe(widthRatio, span, 5.837);
    previousTall = tall;
    const area = h * heightRatio;
    const field = area - min(crop, area * 0.4);
    const broad = limit((w / h - 1.42) * 2.1);
    // The breaker lies left of the hub and the eastern ridge far to its
    // right. Frame their combined span and offset, in world coordinates.
    const mag = tall
      ? min(w / mix(775, 2040, coast), field / 892)
      : min(h / 897, w / 1388) * 0.974 * widthRatio * (1 - 0.067 * slide);
    const cx = tall ? w * 0.508 - mag * 337 * coast
      : w * (0.276 - 0.037 * slide - 0.02 * short) - w * chapter * 0.008 + mag * 126 * coast;

    // Recoil shifts the optical center and dolly together. Text remains
    // in page space as the sound moves the image behind it.
    const [kick, crack] = music.transients;
    const phase = music.beat[3];
    const loft = music.score[1] * 0.62;
    const recoil = kickMotion * (kick - 0.126 * sin(Math.PI * limit((phase - 0.235) / 0.58)) * music.score[2]);
    const cy = min(headroom, area * 0.4) + field * (tall ? 0.513 : 0.505 + 0.012 * broad - 0.011 * chapter + 0.023 * slide)
      - mag * (11 * recoil + 3 * crack + 17 * loft);

    const strength = Number(!reduced);
    glide = approach(glide, detail || menu ? 0 : sin(page * 1.934), 6.712);
    const arc = strength * (0.036 * sin(clock * 0.177) + 0.118 * glide + 0.184 * px + 0.032 * chapter
      + hand.turn - 0.096 * drift + perspective(music));
    const gesture = menu ? 0 : frame.spin;
    const handle = frame.scene === "work" ? 0.27 * sin(gesture) : 0.483 * gesture;
    yaw = approach(yaw, arc + strength * handle, hand.drag >= 0 || abs(gesture) > 0.113 ? 15.57 : 6.741);
    drift = approach(drift, Number(menu), 4.28);
    const tilt = strength * (-0.031 + 0.072 * py + 0.013 * cos(0.259 * clock) + hand.pitch
      + 0.024 * glide + 0.019 * drift - 0.128 * (menu ? 0 : frame.activeTilt) + 0.057 * loft);
    const zoom = 17 + strength * (21 * sin(0.214 * clock) + 13 * glide - 87 * drift) + chapter * 76 + 91 * recoil + 44 * loft;
    const lens: Lens = { cx, cy, mag, yaw: -yaw, tilt, zoom, chapter, tall };

    const radius = min(w, h) * (tall ? 0.279 : 0.191);
    const age = reduced ? 1 : limit((t - hand.press) / 1.613);
    const peak = 1 - ease(0.56, 1, age);
    // Keep the registration shift tied to page motion. Pointer separation
    // follows the cursor independently, including over the drag surface.
    const energy = min(1, abs(motion) ** 0.789) * 0.051;
    const u = page * 0.717 + frame.travel;
    const band: Vec = reduced ? [0, 0, 0, 0] : [
      min(h / 848, 1.31),
      area * (0.472 + 0.341 * sin(3.14159 * u)),
      Math.floor(t * 13.72),
      Math.sign(motion) * energy,
    ];
    const blink = 1 - 0.958 * sin(Math.PI * limit((clock % 4.36 - 1.42) / 0.221));
    const actor: Vec = [px * 1.94, yaw, blink, py];
    const pen: Vec = [x, y, radius, warm];
    const shock: Vec = [hand.sx, hand.sy, ease(0, 0.592, age) * min(445, w * 0.721), peak];
    const quiet = !menu && hand.drag < 0 && cut.a === cut.b && abs(motion) < 0.014 && peak === 0
      && frame.pressure < 0.01 && warm < 0.36 && passage[0] >= 1 && iris < 0.02;

    return { lens, area, low, clock, slide, iris, windowBox, quiet, actor, pen, shock, band };
  };
}
