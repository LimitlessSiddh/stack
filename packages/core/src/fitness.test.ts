import { describe, expect, it } from "vitest";
import {
  fmtSets,
  DEFAULT_PROFILE,
  autoName,
  bodyweightOn,
  e1rm,
  fitnessStats,
  fmtWeight,
  liftHistory,
  liftScore,
  levelOf,
  muscleXp,
  xpFor,
  massOf,
  nextGoals,
  rankOf,
  workoutProblem,
  EXERCISES,
  type Workout,
} from "./fitness.js";

const def = (id: string) => EXERCISES.find((e) => e.id === id)!;
const wk = (id: number, date: string, exercise: string, weight: number, reps: number, n = 3): Workout => ({
  id,
  date,
  name: "",
  minutes: 60,
  notes: "",
  exercises: [{ exercise, sets: Array.from({ length: n }, () => ({ weight, reps })) }],
});
const profile = { ...DEFAULT_PROFILE, height: 70 };

describe("maxes", () => {
  it("estimates a one-rep max", () => {
    expect(e1rm(200, 1)).toBe(200);
    expect(e1rm(150, 10)).toBe(200);
    expect(e1rm(0, 5)).toBe(0);
  });
  it("uses the last weigh-in on or before a day", () => {
    const w = [
      { date: "2026-01-05", weight: 170 },
      { date: "2026-01-01", weight: 168 },
    ];
    expect(bodyweightOn(w, "2026-01-03")).toBe(168);
    expect(bodyweightOn(w, "2026-01-09")).toBe(170);
    expect(bodyweightOn(w, "2025-12-01")).toBe(168);
    expect(bodyweightOn([], "2026-01-01")).toBeNull();
  });
  it("marks PRs and adds bodyweight to pull-ups", () => {
    const ws = [
      wk(1, "2026-01-01", "bench", 135, 5),
      wk(2, "2026-01-03", "bench", 135, 4),
      wk(3, "2026-01-05", "bench", 145, 5),
    ];
    expect(liftHistory(ws, "bench", []).map((p) => p.pr)).toEqual([true, false, true]);
    const pu = liftHistory([wk(1, "2026-01-01", "pull-up", 0, 1)], "pull-up", [
      { date: "2026-01-01", weight: 180 },
    ]);
    expect(pu[0]!.max).toBe(180);
  });
  it("ignores sets past 12 reps for the max", () => {
    const p = liftHistory([wk(1, "2026-01-01", "bench", 100, 20)], "bench", []);
    expect(p[0]!.max).toBe(100);
  });
});

describe("levels", () => {
  it("scores against bodyweight standards", () => {
    expect(liftScore(def("bench"), 180, 180, "m")).toBeCloseTo(45); // 1.0x = intermediate
    expect(liftScore(def("bench"), 360, 180, "m")).toBeCloseTo(95); // 2.0x = elite
    expect(liftScore(def("bench"), 1000, 180, "m")).toBe(100);
    expect(liftScore(def("lateral"), 50, 180, "m")).toBeNull();
    expect(rankOf(44)).toBe("Novice");
    expect(rankOf(70)).toBe("Advanced");
  });
  it("turns BMI into body mass", () => {
    expect(massOf(135, 70)).toBeLessThan(0);
    expect(massOf(240, 70)).toBeGreaterThan(0.5);
    expect(massOf(null, 70)).toBe(0);
  });
});

describe("fitnessStats", () => {
  const today = "2026-03-01";
  const weighIns = [{ date: "2026-01-01", weight: 180 }];
  it("finds fresh and cold muscles", () => {
    const ws = [
      wk(1, "2026-01-01", "squat", 225, 5),
      wk(2, "2026-01-10", "bench", 135, 5),
      wk(3, "2026-02-27", "bench", 185, 5),
    ];
    const s = fitnessStats(ws, weighIns, profile, today);
    const m = (k: string) => s.muscles.find((x) => x.muscle === k)!;
    expect(m("chest").fresh).toBe(true);
    expect(m("legs").cold).toBe(true);
    expect(m("legs").level).toBeGreaterThan(0);
    expect(m("arms").level).toBeGreaterThan(0); // bench works arms too
    expect(m("back").level).toBe(0);
    expect(m("core").level).toBeNull();
    expect(s.monthPrs).toBe(0); // March has no workouts yet
    expect(s.lifts[0]!.exercise).toBe("bench");
  });
  it("keeps earned levels forever and flags the muscle cold instead", () => {
    const s = fitnessStats([wk(1, "2025-11-01", "bench", 225, 5)], weighIns, profile, today);
    const chest = s.muscles.find((x) => x.muscle === "chest")!;
    expect(chest.level).toBeGreaterThan(0);
    expect(chest.cold).toBe(true);
  });
  it("counts week streaks against the target", () => {
    const ws: Workout[] = [];
    let id = 1;
    // four workouts in each of the 3 weeks before today's week (weeks start Sunday)
    for (const d of ["2026-02-08", "2026-02-15", "2026-02-22"])
      for (let i = 1; i <= 4; i++)
        ws.push(wk(id++, `2026-02-${String(Number(d.slice(8)) + i).padStart(2, "0")}`, "bench", 135, 5));
    const s = fitnessStats(ws, weighIns, profile, today);
    expect(s.weekStreak).toBe(3);
    expect(s.stamina).toBeGreaterThan(70);
  });
  it("compares day 1 with now", () => {
    const ws = [wk(1, "2026-01-01", "bench", 95, 5), wk(2, "2026-02-25", "bench", 185, 5)];
    const s = fitnessStats(ws, weighIns, profile, today);
    expect(s.start!.muscle.chest).toBeLessThan(s.now.muscle.chest);
  });
  it("suggests the next level-up", () => {
    const s = fitnessStats([wk(1, "2026-02-20", "bench", 135, 5)], weighIns, profile, today);
    const g = nextGoals(s, "m").find((x) => x.muscle === "chest")!;
    expect(g.rank).toBe("Intermediate");
    expect(g.weight % 5).toBe(0);
    expect(e1rm(g.weight, 5)).toBeGreaterThanOrEqual(180);
  });
});

describe("checks", () => {
  it("catches bad workouts", () => {
    const base = {
      name: "",
      minutes: 30,
      notes: "",
      exercises: [{ exercise: "bench", sets: [{ weight: 135, reps: 5 }] }],
    };
    expect(workoutProblem(base)).toBeNull();
    expect(workoutProblem({ ...base, exercises: [] })).toMatch(/at least one exercise/);
    expect(
      workoutProblem({ ...base, exercises: [{ exercise: "nope", sets: [{ weight: 1, reps: 1 }] }] }),
    ).toMatch(/Unknown/);
    expect(
      workoutProblem({ ...base, exercises: [{ exercise: "bench", sets: [{ weight: 135, reps: 0 }] }] }),
    ).toMatch(/reps/);
    expect(workoutProblem({ ...base, minutes: 999 })).toMatch(/Minutes/);
  });
  it("names and formats", () => {
    expect(
      autoName([
        {
          exercise: "squat",
          sets: [
            { weight: 1, reps: 1 },
            { weight: 1, reps: 1 },
          ],
        },
        { exercise: "curl", sets: [{ weight: 1, reps: 1 }] },
      ]),
    ).toBe("Legs + Arms");
    expect(fmtWeight(225, "lb")).toBe("225");
    expect(fmtWeight(225, "kg")).toBe("102");
    expect(fmtWeight(160, "kg")).toBe("72.5");
  });
});

describe("muscle XP", () => {
  const bw = [{ date: "2026-01-01", weight: 150 }];
  it("gives every set XP, typed-in exercises included", () => {
    const w: Workout = {
      id: 1,
      date: "2026-01-02",
      name: "",
      minutes: 60,
      notes: "",
      exercises: [
        { exercise: "c:cable curl", muscle: "arms", sets: [1, 2, 3].map(() => ({ weight: 70, reps: 10 })) },
        { exercise: "lateral", sets: [{ weight: 15, reps: 12 }] },
      ],
    };
    const xp = muscleXp([w], bw);
    expect(xp.get("arms")!.get("c:cable curl")).toBeCloseTo(30);
    expect(xp.get("shoulders")!.get("lateral")).toBeCloseTo(10);
  });
  it("counts lighter sets at part effort and floors warm-ups", () => {
    const xp = muscleXp(
      [
        {
          ...wk(1, "2026-01-02", "leg-press", 270, 10),
          exercises: [
            {
              exercise: "leg-press",
              sets: [
                { weight: 270, reps: 10 },
                { weight: 180, reps: 10 },
                { weight: 45, reps: 10 },
              ],
            },
          ],
        },
      ],
      bw,
    );
    // 10 + 10 x 180/270 + floor of 5
    expect(xp.get("legs")!.get("leg-press")).toBeCloseTo(10 + 10 * (180 / 270) + 5);
  });
  it("credits muscles a lift also works, and adds a bonus for a new best", () => {
    const xp = muscleXp([wk(1, "2026-01-02", "bench", 135, 5), wk(2, "2026-01-05", "bench", 145, 5)], bw);
    expect(xp.get("chest")!.get("bench")).toBeCloseTo(30 + 30 + 25);
    expect(xp.get("arms")!.get("bench")).toBeCloseTo((30 + 30 + 25) / 2);
  });
  it("maps XP to levels on a curve", () => {
    expect(levelOf(0)).toBe(0);
    expect(levelOf(xpFor(10))).toBe(10);
    expect(levelOf(xpFor(10) - 1)).toBe(9);
    expect(levelOf(1e9)).toBe(100);
    // about 12 hard sets a week for a year lands near level 50
    expect(levelOf(12 * 10 * 52)).toBeGreaterThanOrEqual(49);
  });
});

describe("fmtSets", () => {
  const set = (weight: number, reps: number) => ({ weight, reps });
  it("groups same sets and never multiplies the weight", () => {
    expect(fmtSets([set(135, 10), set(135, 10), set(135, 10)], "lb")).toBe("3×10 · 135 lb");
  });
  it("splits when the weight or reps change", () => {
    expect(fmtSets([set(180, 10), set(180, 10), set(270, 10), set(270, 10)], "lb")).toBe(
      "2×10 · 180 lb, 2×10 · 270 lb",
    );
    expect(fmtSets([set(185, 6), set(185, 6), set(185, 5)], "lb")).toBe("2×6 · 185 lb, 1×5 · 185 lb");
  });
  it("shows bodyweight sets as reps only, and converts to kg", () => {
    expect(fmtSets([set(0, 15), set(0, 15)], "lb")).toBe("2×15");
    expect(fmtSets([set(220.46, 5)], "kg")).toBe("1×5 · 100 kg");
  });
});
