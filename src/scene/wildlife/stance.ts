import { Clay, type Station } from "./anatomy";

// Cross sections of the pelvis, rib cage, neck and legs. The near
// foreleg takes the weight while the other one is further up the bank.
export function torso(wolf: boolean) {
  const clay = new Clay(wolf);
  const back = (blend: number, ...profile: Station[]) => clay.loft(false, blend, profile);
  const joint = (blend: number, ...profile: Station[]) => clay.loft(true, blend, profile);
  if (wolf) {
    back(
      5,
      [-50, 50, 59, 5],
      [-44, 40, 69, 11],
      [-35, 36, 77, 14.4],
      [-28, 36, 79, 15.46],
      [-12, 38, 77, 15.3],
      [1, 43, 76, 13.2],
      [15, 48, 75.2, 12.41],
      [25, 48.76, 75, 12.65],
      [38, 48, 76, 14.3],
      [45, 51, 74, 13.4],
      [52, 55, 69, 9.7],
      [55, 60, 65, 4.4],
    );
    back(
      6.7,
      [-57, 63, 74, 6, 2],
      [-54, 53, 79, 13, 2],
      [-49, 47.41, 81, 16.36, 1.56],
      [-40, 41, 83, 17.29, 1.09],
      [-28, 42, 82.5, 16.3],
      [-18, 45, 79, 13.6],
      [-8, 61, 72, 5.6],
    );
    // Brush hanging below the hock, its tip curving towards the far leg.
    back(
      2.15,
      [42, 63, 72, 5],
      [49, 59, 69, 6.1],
      [55, 49, 65, 7.23],
      [61, 37, 59, 8.35, 1],
      [67, 24, 49, 8.26, 4],
      [73, 15, 37, 7.82, 8],
      [77, 12, 24, 5.86, 14],
      [80, 11, 18, 3.8, 19.4],
      [82, 12, 15, 1.86, 21],
    );
  } else {
    back(
      6.37,
      [-58, 93, 105, 4],
      [-52, 78, 117, 13.53],
      [-39, 72, 128, 19.9],
      [-30, 71, 128.6, 21.46],
      [-14, 72, 125, 22.84],
      [2, 74.3, 124, 22.16],
      [23, 79, 122, 19.2],
      [40, 78, 124.4, 20.07],
      [53, 81, 124.9, 19.58],
      [64, 87, 122.46, 15.8],
      [71, 94, 115, 10.06],
      [74, 99, 110, 4.91],
    );
    joint(
      9.12,
      [78, -55, -28, 13],
      [89, -62, -21, 18],
      [102, -68.5, -17, 22],
      [116, -68, -16, 22.29],
      [125, -68, -21, 21.6, 1],
      [138, -67, -33, 17.02, 1.69],
      [147, -65, -41, 13.92, 2.38],
      [158, -62, -43, 10.84, 3.41],
      [165, -58, -49, 6.63, 3.9],
    );
    joint(
      2.81,
      [92, 67, 70, 2],
      [97, 65, 74.6, 4.51],
      [106, 64.9, 75, 5.29],
      [116, 60.9, 70.54, 4.3],
      [121, 61, 64, 2],
    );
  }

  for (const side of [-1, 1]) {
    const leading = side > 0;
    const z = side * (wolf ? 11.33 : 14.37);
    if (wolf) {
      const front = leading ? -41 : -28,
        carpus = leading ? -39 : -28,
        elbow = leading ? -33 : -28;
      joint(
        5,
        [32, elbow - 4, elbow + 6, 3.6, z * 0.91],
        [42, elbow - 10.8, elbow + 8.2, 7, z * 0.82],
        [54, -45, -18, 9.39, z * 0.83],
        [67, -41, -17, 7.04, z * 0.86],
        [76, -34, -23, 5.41, z * 0.76],
      );
      joint(
        1.7,
        [5, front - 3.1, front + 2.6, 2.61, z],
        [10, front - 2.54, front + 3.46, 2.89, z],
        [15, carpus - 3.58, carpus + 3.7, 3.08, z],
        [20, carpus - 3.65, carpus + 3.72, 2.96, z],
        [29, elbow - 5.7, elbow + 3.89, 3.61, z * 0.96],
        [38, elbow - 6.64, elbow + 5.88, 5.39, z * 0.92],
        [46, elbow - 6.41, elbow + 2.9, 4.39, z * 0.88],
      );
      const stifle = leading ? 24 : 29,
        hock = leading ? 53 : 47,
        rear = leading ? 59 : 36;
      joint(
        4.4,
        [31, stifle + 4, stifle + 13, 3.91, z],
        [38, stifle - 2, stifle + 18, 5.46, z * 0.94],
        [49, stifle - 5, 49, 8.1, z * 0.91],
        [60, 21, 54, 9.76, z * 0.84],
        [67, 24, 53, 8.89, z * 0.77],
        [74, 32, 46, 5.6, z * 0.73],
      );
      joint(
        1.6,
        [5, rear - 3.51, rear + 3.01, 2.78, z],
        [14, (rear + hock) / 2 - 2.41, (rear + hock) / 2 + 3.18, 2.32, z],
        [21, hock - 4.91, hock + 3.91, 3.22, z],
        [26, hock - 7, hock + 2.66, 3.06, z],
        [32, stifle + 6, hock - 2.42, 4.46, z],
        [38, stifle + 0.91, stifle + 15.2, 5.83, z],
        [46, stifle + 2, stifle + 14.2, 4.15, z * 0.93],
      );
      for (const at of [front, rear]) {
        joint(
          0.81,
          [-1, at - 8, at + 1.6, 4.17, z],
          [2, at - 9.16, at + 3.46, 4.09, z],
          [4.1, at - 7.9, at + 3.05, 3.81, z],
          [7.51, at - 3.66, at + 2.39, 3.08, z],
          [9.1, at - 1, at + 1.6, 1.9, z],
        );
        for (const q of [-3, -1, 1, 3]) {
          const tip = at - (Math.abs(q) > 2 ? 8.8 : 11.45),
            w = z + q * 1.13;
          joint(
            0.43,
            [-1, tip + 0.61, at - 4, 1.11, w],
            [1, tip, at - 3, 1.49, w],
            [3, tip + 0.4, at - 3, 1.38, w],
            [4.3, tip + 2.73, at - 4, 0.93, w],
          );
        }
      }
    } else {
      const front = leading ? -34 : -43,
        knee = leading ? -34 : -42;
      joint(
        6,
        [65, knee - 3, knee + 6.32, 4.36, z * 0.86],
        [74, knee - 10, knee + 11, 7.89, z * 0.82],
        [85, -52, -20, 11.38, z * 0.82],
        [103, -51, -20, 12.1, z * 0.78],
        [118, -41, -18, 8.31, z * 0.77],
        [125, -35, -25, 4.9, z * 0.78],
      );
      joint(
        2.2,
        [5, front - 2.12, front + 3.16, 2.22, z],
        [12, front - 2.2, front + 4.4, 3.89, z],
        [21, front - 2.61, front + 2.75, 2.63, z],
        [37, knee - 2.9, knee + 2.83, 2.73, z],
        [43, knee - 3.8, knee + 4.26, 3.54, z],
        [49, knee - 3.68, knee + 5.33, 3.31, z],
        [56, knee - 3.26, knee + 5.04, 3.92, z],
        [67, knee - 5.1, knee + 7.13, 5.38, z * 0.94],
        [74, knee - 5.7, knee + 9.6, 6.61, z * 0.83],
      );
      const rear = leading ? 59 : 39,
        hock = leading ? 63 : 49,
        stifle = leading ? 43 : 29;
      joint(
        6,
        [60, stifle, stifle + 12, 4, z * 0.89],
        [67, stifle - 5.14, stifle + 17, 7.36, z * 0.85],
        [78, stifle - 9.2, stifle + 22, 9.86, z * 0.83],
        [93, 27, 70, 11.35, z * 0.79],
        [108, 33, 69, 11.13, z * 0.75],
        [117, 38, 63, 7.63, z * 0.72],
        [122, 46, 54, 4, z * 0.68],
      );
      joint(
        1.74,
        [7, rear - 2.39, rear + 4, 2.71, z],
        [12, rear - 2.96, rear + 4.3, 3.41, z],
        [16, rear - 2.31, rear + 4.36, 2.93, z],
        [25, (rear + hock) / 2 - 2.55, (rear + hock) / 2 + 3.5, 2.88, z],
        [37, hock - 4.27, hock + 3.26, 3.39, z * 0.96],
        [43, hock - 6.52, hock + 4.81, 3.96, z * 0.94],
        [48, hock - 9.29, hock + 4.13, 3.96, z * 0.91],
        [54, hock - 13.6, hock - 1.6, 4.01, z * 0.9],
        [61, stifle + 0.26, hock - 3.2, 5.17, z * 0.87],
        [68, stifle - 3.33, hock - 2, 6.9, z * 0.86],
        [77, stifle + 2, hock - 6, 5.8, z * 0.82],
      );
      for (const foot of [front, rear]) {
        for (const q of [-1, 1]) {
          const w = z + q * 1.78;
          joint(
            0.82,
            [-1.4, foot - 7.8, foot + 2, 1.56, w],
            [0.5, foot - 8.14, foot + 2.24, 1.76, w],
            [2, foot - 7.83, foot + 2.77, 1.79, w],
            [5, foot - 5.4, foot + 3.03, 1.61, w],
            [8.46, foot - 2.9, foot + 2, 1.5, z + q],
          );
        }
      }
    }
  }
  return clay;
}
