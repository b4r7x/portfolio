import { type Rig, Fur, bell, offset } from "./model";
import { sin, cos, abs, ease, min, type V } from "../geometry/field";
import { torso } from "./stance";

export function pelt(rig: Rig) {
  const { wolf, body, rand, bodyDirection, mark, light, world } = rig;
  const clay = torso(wolf);
  const region = (x: number, y: number) => {
    if (wolf ? x > 51 && y > 136 - x * 1.6 : x > 69 && y > 92) return Fur.Brush;
    if (y < (wolf ? 7.46 : 8.3)) return Fur.Hoof;
    if (y > (wolf ? 40 : 89) && x < (wolf ? -34 : -38)) return Fur.Neck;
    return Fur.Coat;
  };

  clay.skin(
    wolf ? 70681 : 50362,
    rand,
    (x, y, z, nx, ny, nz) => {
      if (y < 0) return;
      const n = bodyDirection([nx, ny, nz]);
      if (n[2] < -0.39 && rand() < 0.96) return;
      const tag = region(x, y);
      const key = light(n);
      const edge = (1 - abs(n[2])) ** 2;
      const neck = wolf ? ease(32, 59, y) * ease(-12, -34, x) : ease(83, 144, y) * ease(-17, -41, x);
      const leg = wolf ? ease(44, 23, y) : ease(72, 49, y);
      const tail = tag === Fur.Brush;
      const down = wolf ? bell((x + 44) / 16, (y - 55) / 15) : bell((x + 53) / 17, (y - 128) / 27);
      const grain = sin(x * 1.88 + y * 0.494 + cos(0.188 * y + 0.04 * x)) + 0.31 * sin(0.47 * z - 2.71 * x);
      const lightness = key * (0.719 + 0.234 * rand()) + 0.139 * edge;
      const side = abs(z);
      const fold = x + (wolf ? 28 : 32) - 0.39 * (y - (wolf ? 62 : 93));
      const fall = bell(fold / 4.7, (y - (wolf ? 62 : 93)) / 19);
      const blade = bell((fold + 6.6) / 6.94, (y - (wolf ? 62 : 93)) / 22);
      const rump = bell((x - 46.1) / 11.34, (y - (wolf ? 59 : 96)) / 13.8);
      const mass = bell((x - 2.1) / 24.3, (y - (wolf ? 56 : 101)) / 17.5);

      let brightness: number, hair: number;
      if (wolf) {
        const cream =
          bell((x + 49.91) / 7.31, (y - 55.6) / 21.34) + 0.74 * bell((x + 18) / 11, (y - 42.72) / 7.91);
        const saddle = ease(54, 73, y - 4.1 * sin(x * 0.112) - 3.36 * sin(0.73 * z));
        const face = bell((x + 52.1) / 9.91, (y - 66) / 7.92);
        const cape = bell((y - 53.81 - 0.337 * (x + 48) + 0.22 * z) / 7.32, (x + 33) / 18.67);
        const mane = bell((x + 44.21) / 10.54, (y - 70.3) / 10.47);
        brightness =
          0.118 +
          0.243 * cream +
          0.141 * mass +
          0.218 * face -
          0.224 * saddle -
          0.193 * fall +
          0.108 * blade +
          0.088 * rump;
        brightness += 0.591 * leg + 0.093 * grain + 0.609 * lightness - 0.161 * cape - 0.116 * mane;
        brightness *= 1 - 0.523 * ease(58, 77, x);
        hair = 2.14 + 2.98 * neck + 3.983 * down + 0.869 * rand() + (tail ? 2.61 : 0);
      } else {
        const pale = bell((x - 68) / 9.8, (y - 103) / 14);
        const under = bell((y - 85) / 14, (x - 8) / 29);
        const ribs = sin(x * 0.849 - 0.37 * y + 0.006 * (y - 98) ** 2);
        brightness =
          0.171 +
          0.32 * pale +
          0.053 * under +
          0.066 * grain +
          0.227 * rump +
          mass * (0.139 + 0.067 * ribs) -
          0.261 * fall +
          0.149 * blade;
        brightness += 0.621 * lightness + 0.184 * leg;
        brightness *= 1 - 0.411 * neck;
        hair = 0.611 + neck * 3.86 + down * 4.76 + 0.421 * rand();
      }

      const front = ease(43, -31, x);
      brightness *= 0.669 + 0.347 * front;
      brightness *= 1 - 0.476 * ease(0, 12, -z) * leg;
      if (tag === Fur.Hoof) {
        if (!wolf) brightness = 0.137 + 0.357 * key;
        else brightness *= 0.718 + 0.27 * sin(side * 2.7 + 0.3 * x);
      }
      if (leg > 0.046) brightness *= 1 - 0.31 * leg * bell((z - 10.6) / 2.16) * ease(0.66, 1, nz);
      hair *= 1 - 0.812 * leg;

      const p: V = [x, y, z];
      const normal: V = [nx, ny, nz];
      const strand = rand();
      const natural = wolf ? 1 - 0.336 * neck : 1 - 0.137 * neck;
      const shade = brightness * (0.579 + 0.739 * rand()) * natural;
      const fuzz = rand() ** 3 * hair * 0.64;
      const axis = Math.sign(z);
      const thickness = 0.659 + 0.302 * rand() + (wolf ? 0.163 : 0.084) * leg;
      mark(
        tag,
        body(offset(p, normal, fuzz + 0.23)),
        shade,
        thickness,
        undefined,
        axis * (0.32 + 0.275 * nx),
      );

      if (hair > 1.3 && strand < min(0.352, 0.072 * hair + edge * 0.09)) {
        const length = hair * (0.52 + 0.854 * rand());
        const strays = 0.22 * (rand() - 0.49);
        const lift = 0.712 + 0.709 * rand();
        const vx = tail ? 0.789 : wolf ? 0.674 + 0.38 * ny : 0.43 - 0.7 * neck + 0.451 * ny;
        const vy = tail ? -0.784 : -1 + 0.827 * ease(0.24, 0.91, ny) - 0.234 * neck;
        const comb: V = [vx + nx * lift + strays, vy + 0.68 * ny, axis * 0.257 + nz * 0.393 + strays];
        const ink = shade * (0.488 + 0.729 * rand()) * (0.764 + 0.341 * edge);
        const angle = Math.atan2(-comb[1], bodyDirection(comb)[0]) + (rand() - 0.5) * 0.32;
        const segments = min(7, Math.ceil(length * 0.86) + 1);
        for (let i = 1; i <= segments; i++) {
          const u = (i - rand() * 0.35) / segments;
          const at = offset(p, comb, u * length);
          at[1] -= length * 0.079 * u * u;
          mark(tag, body(at), ink * (1.12 - 0.43 * u), 0.557 + 0.23 * rand(), i % 3 ? "-" : "/", angle);
        }
      }
    },
    (vertices, faces) => {
      // Face indices are offsets into interleaved positions and normals.
      // Offset zero is reserved for empty cells in the surface net.
      const points: V[] = [];
      for (let i = 6; i < vertices.length; i += 6) {
        points[i / 6] = body([vertices[i], vertices[i + 1], vertices[i + 2]]);
      }
      for (let i = 0; i < faces.length; i += 4) {
        const a = faces[i + 1],
          b = faces[i + 2],
          c = faces[i + 3];
        world.triangle(region(vertices[a], vertices[a + 1]), points[a / 6], points[b / 6], points[c / 6]);
      }
    },
  );
}
