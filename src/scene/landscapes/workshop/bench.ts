import { type Field, Kind, cos, sin, sqrt, ease } from "../../geometry/field";
import { backboard, loupe } from "./lamp";
import { Press, flat, upright, outline, tau, bezier, type Space } from "./print";
import { scope, supply } from "./scope";
import { instruments } from "./tools";

// The bench is cut away at the left. The nearer edge runs towards the
// viewer, then returns underneath the writing as a thick wooden rail.
function desk(press: Press) {
  press.kind = Kind.Film;
  const top = flat([0, 0, 0]);
  press.cover([top(611, -408), top(1665, -408), top(1665, 421), top(665, 421), top(665, 153)], 0);
  press.cover([top(-70, 388), top(503, 310), top(665, 310), top(665, 421), top(-70, 421)], 0);
  press.cover([top(503, 310), top(665, 153), top(665, 310)], 0);
  for (const [x0, d0, x1, d1] of [
    [-70, 388, 503, 310],
    [503, 310, 665, 153],
    [665, 153, 611, -408],
    [611, -408, 1665, -408],
    [-70, 421, 1665, 421],
  ]) {
    const a = top(x0, d0),
      b = top(x1, d1);
    const rear = d0 === -408,
      side = d1 === -408;
    press.line(a, b, rear ? 0.326 : side ? 0.361 : 0.748, 0.864, rear || side ? 0.733 : 0.921);
    press.line(top(x0, d0, -4), top(x1, d1, -4), side ? 0.201 : 0.413, 0.823, 0.744);
    if (d0 === 421) {
      press.quad(a, b, top(x1, d1, -39), top(x0, d0, -39), 0.443, 0.093);
      for (let j = 0; j < 124; j++) {
        const d = 10 + 25 * press.rnd(),
          x = 155 + 1156 * press.rnd(),
          l = 20 + 74 * press.rnd();
        press.line(top(x, 422, -d), top(x + l, 422, -d - 1.42 * press.rnd()), 0.499, 0.84, 0.583, "-");
      }
      for (const x of [259, 532, 889, 1241]) {
        const face = upright([x, -20, 423]);
        press.circle(face, 0, 0, 0, 5, 0.794, 0.766, 1.08);
        press.line(face(-3, 1), face(3, -1), 0.861, 0.821, 1.13);
      }
      press.line(top(x0, d0, -8), top(x1, d1, -8), 0.682, 0.862, 1.147, "-");
    }
  }
  for (let i = 0; i < 13424; i++) {
    const x = -12 + press.rnd() * 1526;
    const front = x < 503 ? 388 - (x + 70) * 0.136 : x < 665 ? 310 - (x - 503) * 0.971 : -412;
    const d = front + (421 - front) * press.rnd();
    const grain =
      0.217 * sin(d * 0.073 + x * 0.014) + 0.14 * sin(d * 0.128 - x * 0.069) + 0.157 * cos(d * 0.373);
    const ink = (0.37 + grain + 0.17 * press.rnd()) * (0.63 + 0.27 * ease(-300, 350, d));
    press.mark(top(x, d, 0.1), ink, 0.741 + 0.42 * press.rnd(), press.rnd() < 0.716 ? "-" : undefined);
  }
  // Accumulated nicks, pencil strokes and the grain of the wood lose
  // definition as they reach the empty far end of the bench.
  for (let i = 0; i < 187; i++) {
    const x = 238 + press.rnd() * 1193;
    const low = x < 503 ? 388 - (x + 70) * 0.136 : x < 665 ? 310 - (x - 503) * 0.971 : 202;
    const d = low + (418 - low) * press.rnd(),
      w = 9 + 96 * press.rnd() ** 2;
    press.path(
      bezier(
        top(x, d, 0.51),
        top(x + w * 0.24, d - 5, 0.51),
        top(x + w * 0.62, d - 4, 0.51),
        top(x + w, d - 2, 0.51),
      ),
      w * 0.41,
      0.316 + 0.334 * press.rnd(),
      0.79,
      "-",
    );
  }
}

function mat(press: Press) {
  const s = flat([1024, 6, 66], 0.045);
  const w = 503,
    h = 431;
  press.kind = Kind.Film;
  press.bridge(outline(s, 0, 0, w, h, 18, -6), outline(s, 0, 0, w, h, 18, 0), 0.761, 0.218);
  press.plate(s, 0, 0, w, h, 18, 0, 0.201, 0.723, 0.062);
  press.rim(outline(s, 0, 0, w - 13, h - 13, 12, 0.87), 0.651, 0.769, 0.937);
  press.rim(outline(s, 0, 0, w - 19, h - 19, 9, 0.7), 0.437, 0.779, 0.672);
  // Low relief channels along the back of a silicone soldering mat.
  for (let i = 0; i < 9; i++) {
    const x = -207 + i * 52;
    press.plate(s, x, -174, 47, 37, 5, 0.31, 0.334, 0.538, 0.093);
    press.line(s(x - 17, -188, 0.92), s(x + 17, -188, 0.92), 0.673, 0.803, 0.788, "-");
  }
  // Foreshortened cutting grid, a ruler and the shallow screw trays.
  for (let i = 0; i <= 15; i++) {
    const x = -197 + 23 * i;
    press.line(s(x, -119, 0.6), s(x, 129, 0.6), i % 5 ? 0.299 : 0.431, 0.793, 0.591, "|");
  }
  for (let i = 0; i <= 11; i++) {
    const v = -119 + i * 22.48;
    press.line(s(-197, v, 0.6), s(148, v, 0.6), i % 5 ? 0.271 : 0.472, 0.819, 0.617, "-");
  }
  for (let i = 0; i <= 83; i++) {
    const x = -194 + 5 * i;
    press.line(
      s(x, 193, 0.8),
      s(x, 193 - (i % 10 === 0 ? 13 : i % 5 === 0 ? 9 : 5), 0.8),
      0.679,
      0.79,
      0.991,
    );
    if (i % 10 === 0) press.mark(s(x, 171, 0.72), 0.841, 1.048, String(i / 10));
  }
  for (const [x, y, a, b] of [
    [-217, -7, 26, 261],
    [-18, 148, 355, 19],
    [195, 84, 59, 135],
    [195, -63, 60, 123],
  ]) {
    press.plate(s, x, y, a, b, 6, 0.45, 0.258, 0.667, 0.107);
    press.rim(outline(s, x, y, a - 5, b - 5, 4, 0.8), 0.384, 0.789, 0.554);
  }
  for (let i = 0; i < 13; i++) {
    const y = 37 + i * 7.26;
    press.line(s(171, y, 1), s(218, y, 1), 0.612, 0.882, 0.721, "-");
  }
}

function shade(press: Press, s: Space, a: number, b: number, n: number, tone: number) {
  for (let i = 0; i < n; i++) {
    const t = tau * press.rnd(),
      r = sqrt(press.rnd());
    press.mark(
      s(a * r * cos(t), b * r * sin(t), 0.1),
      tone * (1 - r * r),
      0.878 + 0.327 * press.rnd(),
      press.rnd() < 0.43 ? "-" : undefined,
    );
  }
}

function housing(press: Press) {
  // At (1020,475) × 435 the housing is 125 wide. Its bottom edge is
  // at 626, with two runners extending a further five units below it.
  press.kind = Kind.Film;
  shade(press, flat([1041, 7, 9], -0.211), 129, 68, 2877, 0.897);
  shade(press, flat([1099, 7, 41], 0.311), 126, 54, 2132, 0.562);
  const pad = flat([1020, 12, 5]);
  press.box(pad, 0, 0, 163, 70, 6, -6, 0, 0.625, 0.821, 0.882);
  press.rim(outline(pad, 0, 0, 149, 58, 4, 0.59), 0.887, 0.845, 0.932);
  press.kind = Kind.Cross;
  // Only the front edge and the two rubber jaws pass over the case.
  const rail = upright([1020, 5, 39]);
  press.box(rail, 0, 5.51, 153, 11.02, 1.7, -3, 3, 0.632, 0.731, 0.935);
  for (const side of [-1, 1]) {
    press.box(rail, side * 54, 11, 22, 18, 3, -8, 4, 0.531, 0.746, 0.981);
    press.circle(rail, side * 54, 10, 4.24, 3.8, 0.89, 0.857, 0.991);
    press.line(rail(side * 54 - 2, 9, 4.4), rail(side * 54 + 2, 11, 4.4), 0.771, 0.721, 1.14);
  }
  press.kind = Kind.Film;
}

export function repair(field: Field) {
  const press = new Press();
  desk(press);
  mat(press);
  housing(press);
  backboard(press);
  loupe(press);
  scope(press);
  supply(press);
  instruments(press);
  press.print(field);
}
