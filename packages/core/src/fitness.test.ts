import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROFILE,
  autoName,
  bodyweightOn,
  e1rm,
  fitnessStats,
  fmtWeight,
  liftHistory,
  liftScore,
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
    expect(m("arms").level).toBe(0);
    expect(m("core").level).toBeNull();
    expect(s.monthPrs).toBe(0); // March has no workouts yet
    expect(s.lifts[0]!.exercise).toBe("bench");
  });
  it("drops a level once the lift is older than 90 days", () => {
    const s = fitnessStats([wk(1, "2025-11-01", "bench", 225, 5)], weighIns, profile, today);
    expect(s.muscles.find((x) => x.muscle === "chest")!.level).toBe(0);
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
