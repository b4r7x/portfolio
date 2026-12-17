// These numbers are also used by the point, depth and transition shaders.
export const enum Scene {
  Wave = 0,
  Peaks = 1,
  Choir = 2,
  Beacon = 3,
  Hollow = 4,
  Tracks = 5,
  Tram = 6,
  Lake = 7,
  Forest = 8,
  Form = 9,
  Return = 10,
}

export const focal = 1860;
export const water = 687;
export const pitchAngle = 1.179;
export const axle: [number, number, number] = [1005, 659, 238];

// CPU registration and the vertex shaders use the same two ranges when
// matching marks across a transition.
export const landscapeMarks = 161280;
export const subjectMarks = 43008;

// The first three components locate the subject. The fourth sets its span.
export type Pin = [number, number, number, number];
export const foundations: Record<Scene, Pin> = {
  [Scene.Wave]: [857, 505, 52, 365],
  [Scene.Peaks]: [997, 496, 75, 431],
  [Scene.Choir]: [1015, 346, -27, 366],
  [Scene.Beacon]: [1022, 249, 0, 254],
  [Scene.Hollow]: [1020, 475, 0, 435],
  [Scene.Tracks]: [1030, 726, 0, 625],
  [Scene.Tram]: [...axle, 451],
  [Scene.Lake]: [1047, 677, 0, 494],
  [Scene.Forest]: [1008, 723, 0, 618],
  [Scene.Form]: [1000, 480, 0, 400],
  [Scene.Return]: [1030, 726, 0, 538],
};
