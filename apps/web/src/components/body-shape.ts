/**
 * The character's shape: a front-on figure drawn from a few numbers (muscle per group, body mass, frame).
 * Pure drawing math, no data rules: the numbers themselves come from @stack/core (fitnessStats).
 */
import type { Character, Muscle } from "@stack/core";

type P = [number, number];
const CX = 100;

/** Closed smooth path through points (Catmull-Rom turned into cubic Béziers). */
function smooth(pts: P[], tension = 1): string {
  const n = pts.length;
  const at = (i: number) => pts[(i + n) % n]!;
  let d = `M${at(0)[0].toFixed(1)},${at(0)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1),
      p1 = at(i),
      p2 = at(i + 1),
      p3 = at(i + 2);
    const c1: P = [p1[0] + ((p2[0] - p0[0]) / 6) * tension, p1[1] + ((p2[1] - p0[1]) / 6) * tension];
    const c2: P = [p2[0] - ((p3[0] - p1[0]) / 6) * tension, p2[1] - ((p3[1] - p1[1]) / 6) * tension];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [2 * CX - x, y] as P);
/** left half (top to bottom) + its mirror (bottom to top) */
const sym = (left: P[]): P[] => [...left, ...mirror(left).reverse()];

/**
 * A limb from a to b. `w` gives half-widths along it (outer side, inner side) at evenly spaced stations.
 * Outer side is to the left of the a->b direction.
 */
function limb(a: P, b: P, outer: number[], inner: number[], capA = 0.6, capB = 0.8): P[] {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const ux = dx / len,
    uy = dy / len;
  // normal pointing to the left of travel (outer side for the left limbs)
  const nx = uy,
    ny = -ux;
  const k = outer.length - 1;
  const st = (i: number): P => [a[0] + dx * (i / k), a[1] + dy * (i / k)];
  const left = outer.map((w, i) => [st(i)[0] + nx * w, st(i)[1] + ny * w] as P);
  const right = inner.map((w, i) => [st(i)[0] - nx * w, st(i)[1] - ny * w] as P);
  const endB: P = [
    b[0] + ux * (outer[k]! + inner[k]!) * 0.5 * capB,
    b[1] + uy * (outer[k]! + inner[k]!) * 0.5 * capB,
  ];
  const endA: P = [
    a[0] - ux * (outer[0]! + inner[0]!) * 0.5 * capA,
    a[1] - uy * (outer[0]! + inner[0]!) * 0.5 * capA,
  ];
  return [endA, ...left, endB, ...right.reverse()];
}

export interface Shape {
  /** the whole silhouette, one path per part, drawn in the same fill */
  parts: string[];
  /** muscle zones drawn on top, toned by level */
  zones: Record<Exclude<Muscle, "core"> | "core", string[]>;
  /** fine lines (center line, ab lines) */
  lines: string[];
  viewBox: string;
}

export function bodyShape(c: Character): Shape {
  const m = c.muscle;
  const fat = Math.max(0, c.mass); // extra mass
  const lean = Math.max(0, -c.mass); // under average
  const f = c.frame === "f";

  // key half-widths
  const sw = (f ? 34 : 37) + m.shoulders * 14 + m.back * 4 + fat * 3 - lean * 2; // shoulder line
  const cw = (f ? 26 : 29) + m.chest * 8 + m.back * 5 + fat * 6 - lean * 2; // under the armpit
  const lw = (f ? 23 : 26) + m.back * 12 + fat * 10 - lean * 2; // lats, mid torso
  const ww = (f ? 19 : 22) + fat * 18 - lean * 2 - m.core * 1; // waist
  const hw = (f ? 30 : 25.5) + fat * 11 - lean * 1.5; // hips
  const neck = (f ? 7 : 8.5) + m.back * 2.5 + fat * 2;

  const torso = sym([
    [CX - neck, 60],
    [CX - neck - 2, 70],
    [CX - sw + 10, 78],
    [CX - sw + 2, 86],
    [CX - cw, 108],
    [CX - lw, 132],
    [CX - ww, 166],
    [CX - ww - 1, 178],
    [CX - hw, 202],
    [CX - hw + 2, 216],
    [CX - 6, 228],
  ]);

  const head = smooth(
    sym([
      [CX - 4, 13],
      [CX - 11 - fat * 1.5, 17],
      [CX - 15 - fat * 1.5, 27],
      [CX - 15 - fat * 2, 38],
      [CX - 13 - fat * 3, 52],
      [CX - 6 - fat * 2, 63],
    ]),
  );

  // arms hang slightly out from the body
  const delt = 7 + m.shoulders * 10 + fat * 2;
  const shoulderJ: P = [CX - sw + 4, 90];
  const elbow: P = [CX - sw - 7 - fat * 4 - m.arms * 2, 160];
  const wrist: P = [CX - sw - 13 - fat * 5 - m.arms * 2, 224];
  const ua = 7 + m.arms * 9 + fat * 5 - lean * 1.2; // upper arm
  const fa = 6 + m.arms * 4.5 + fat * 3 - lean * 0.8; // forearm
  const upper = limb(
    shoulderJ,
    elbow,
    [delt + 2, ua + 1, ua * 0.95, ua * 0.72],
    [ua * 0.6, ua * 0.95, ua * 0.85, ua * 0.7],
    0.2,
    0.2,
  );
  const fore = limb(
    elbow,
    wrist,
    [ua * 0.72, fa + 1.5, fa, fa * 0.62],
    [ua * 0.7, fa * 0.95, fa * 0.75, fa * 0.6],
    0.1,
    0.5,
  );
  const handC: P = [wrist[0] - 1.5, wrist[1] + 13];
  const hand = smooth([
    [handC[0] - 6, handC[1] - 12],
    [handC[0] - 7.5, handC[1]],
    [handC[0] - 3, handC[1] + 10],
    [handC[0] + 3, handC[1] + 10],
    [handC[0] + 6.5, handC[1] - 1],
    [handC[0] + 5, handC[1] - 12],
  ]);

  // legs
  const th = 14 + m.legs * 10 + fat * 9 - lean * 1.5; // thigh
  const cf = 8.5 + m.legs * 5.5 + fat * 4 - lean; // calf
  const hip: P = [CX - hw * 0.52, 214];
  const knee: P = [CX - 15 - fat * 3, 304];
  const ankle: P = [CX - 14 - fat * 2, 404];
  const thigh = limb(
    hip,
    knee,
    [hw * 0.5, th + 1, th * 0.92, th * 0.62],
    [hw * 0.46, th * 0.92, th * 0.75, th * 0.55],
    0.1,
    0.25,
  );
  const shin = limb(
    knee,
    ankle,
    [th * 0.6, cf + 2.5, cf * 0.82, 4.6],
    [th * 0.55, cf + 1, cf * 0.62, 4],
    0.05,
    0.3,
  );
  const foot = smooth([
    [ankle[0] - 5.5, ankle[1] - 2],
    [ankle[0] - 8, ankle[1] + 12],
    [ankle[0] - 6, ankle[1] + 18],
    [ankle[0] + 5, ankle[1] + 18],
    [ankle[0] + 7.5, ankle[1] + 13],
    [ankle[0] + 5, ankle[1] - 2],
  ]);

  const both = (pts: P[]) => [smooth(pts), smooth(mirror(pts))];
  const bothPath = (d: (s: 1 | -1) => string) => [d(1), d(-1)];

  // ---- muscle zones ----
  const pecW = cw - 4;
  const pec = (s: 1 | -1) => {
    const x = (v: number) => CX - s * v;
    return smooth([
      [x(1.5), 84],
      [x(pecW * 0.55), 81],
      [x(pecW - 1), 88],
      [x(pecW - 2), 104 + m.chest * 2],
      [x(pecW * 0.55), 113 + m.chest * 3],
      [x(2), 110 + m.chest * 2],
    ]);
  };
  const deltZ = (s: 1 | -1) => {
    const x = (v: number) => CX - s * v;
    const o = sw - 2;
    return smooth([
      [x(o - 10), 79],
      [x(o + 1), 82],
      [x(o + delt * 0.75), 94],
      [x(o + delt * 0.55), 112],
      [x(o - 3), 104],
      [x(o - 6), 88],
    ]);
  };
  const trap = (s: 1 | -1) => {
    const x = (v: number) => CX - s * v;
    return smooth(
      [
        [x(neck + 0.5), 63],
        [x(neck + 2.5), 70],
        [x(sw - 11), 77.5],
        [x(neck + 3), 78],
      ],
      0.8,
    );
  };
  const lat = (s: 1 | -1) => {
    const x = (v: number) => CX - s * v;
    return smooth([
      [x(cw - 1), 112],
      [x(lw - 0.5), 132],
      [x(ww + 1), 160],
      [x(ww - 4), 152],
      [x(cw - 8), 122],
    ]);
  };
  // limb zones: the limb itself, inset, so every muscle sits in its part with an even gap
  const inset = (w: number[], by: number) => w.map((v) => Math.max(1.5, v - by));
  const bi = limb(
    [shoulderJ[0] - 2, shoulderJ[1] + 16],
    [elbow[0] + 0.5, elbow[1] - 5],
    inset([ua * 0.8, ua + 1, ua * 0.95, ua * 0.72], 2.6),
    inset([ua * 0.6, ua * 0.95, ua * 0.85, ua * 0.7], 2.6),
    0.5,
    0.5,
  );
  const foreZ = limb(
    [elbow[0] - 0.6, elbow[1] + 5],
    [wrist[0] + 0.4, wrist[1] - 9],
    inset([ua * 0.72, fa + 1.5, fa, fa * 0.62], 2.4),
    inset([ua * 0.7, fa * 0.95, fa * 0.75, fa * 0.6], 2.4),
    0.5,
    0.5,
  );
  const quad = limb(
    [hip[0] + 0.5, hip[1] + 9],
    [knee[0] + 0.5, knee[1] - 7],
    inset([hw * 0.5, th + 1, th * 0.92, th * 0.62], 2.8),
    inset([hw * 0.46, th * 0.92, th * 0.75, th * 0.55], 2.8),
    0.5,
    0.6,
  );
  const calfZ = limb(
    [knee[0], knee[1] + 9],
    [ankle[0], ankle[1] - 26],
    inset([th * 0.6, cf + 2.5, cf * 0.82], 2.6),
    inset([th * 0.55, cf + 1, cf * 0.62], 2.6),
    0.5,
    0.7,
  );

  // abs: a 2 x 3 grid that shows more when lean
  const abs: string[] = [];
  const abW = ww * 0.52 + m.core * 1.5 - fat * 3;
  for (let r = 0; r < 4; r++)
    for (const s of [1, -1] as const) {
      const y0 = 119 + r * 15.5;
      const x0 = CX - s * 1.6;
      const x1 = CX - s * (abW + 1.6);
      abs.push(
        smooth(
          [
            [x0, y0],
            [x1, y0 + 0.5],
            [x1 - s * (0.5 + r * 0.6), y0 + 13.5],
            [x0, y0 + 14],
          ],
          0.6,
        ),
      );
    }

  const lines = [`M${CX},${84}L${CX},${168 + fat * 4}`];

  return {
    viewBox: "0 0 200 432",
    parts: [
      head,
      smooth(torso),
      ...both(upper),
      ...both(fore),
      ...both(thigh),
      ...both(shin),
      hand,
      smooth(mirror(handPts(handC))),
      foot,
      smooth(mirror(footPts(ankle))),
    ],
    zones: {
      chest: bothPath(pec),
      shoulders: bothPath(deltZ),
      back: [...bothPath(lat), ...bothPath(trap)],
      arms: [...both(bi), ...both(foreZ)],
      legs: [...both(quad), ...both(calfZ)],
      core: abs,
    },
    lines,
  };
}

function handPts(h: P): P[] {
  return [
    [h[0] - 6, h[1] - 12],
    [h[0] - 7.5, h[1]],
    [h[0] - 3, h[1] + 10],
    [h[0] + 3, h[1] + 10],
    [h[0] + 6.5, h[1] - 1],
    [h[0] + 5, h[1] - 12],
  ];
}
function footPts(a: P): P[] {
  return [
    [a[0] - 5.5, a[1] - 2],
    [a[0] - 8, a[1] + 12],
    [a[0] - 6, a[1] + 18],
    [a[0] + 5, a[1] + 18],
    [a[0] + 7.5, a[1] + 13],
    [a[0] + 5, a[1] - 2],
  ];
}

/** Ease between two characters (for Start / Now). */
export function mixCharacter(a: Character, b: Character, t: number): Character {
  const muscle = { ...b.muscle };
  for (const k of Object.keys(muscle) as Muscle[]) muscle[k] = a.muscle[k] + (b.muscle[k] - a.muscle[k]) * t;
  return { frame: b.frame, mass: a.mass + (b.mass - a.mass) * t, muscle };
}
