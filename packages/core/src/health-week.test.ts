import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROFILE,
  DEFAULT_TARGETS,
  bodyGoal,
  fitnessStats,
  focusStats,
  healthWeeks,
  nutritionWeek,
  type DayLog,
  type HealthInput,
  type Meal,
  type Workout,
} from "./index.js";

const START = "2026-12-07"; // a Monday
const TODAY = "2026-12-22"; // the Tuesday of week 3

const day = (date: string, hours: number, rest: string | null = null): [string, DayLog] => [
  date,
  {
    date,
    entries: [{ pillar: "work", label: "Flow", amount: hours }],
    diary: "",
    rest,
    workoutOff: null,
    editedAt: null,
    summary: null,
    summaryAt: null,
    summaryHash: null,
  },
];
const lift = (id: number, date: string, weight: number): Workout => ({
  id,
  date,
  name: "Push",
  minutes: 45,
  notes: "",
  exercises: [
    { exercise: "bench", muscle: "chest", sets: Array.from({ length: 4 }, () => ({ weight, reps: 8 })) },
  ],
});
const meal = (id: number, date: string, kcal: number, protein = 160): Meal => ({
  id,
  date,
  at: 720,
  name: "Bowl",
  kcal,
  protein,
  carbs: 310,
  fat: 70,
  estimate: false,
});
const input = (x: Partial<HealthInput> = {}): HealthInput => ({
  logs: new Map([
    day("2026-12-08", 5),
    day("2026-12-09", 2),
    day("2026-12-15", 4),
    day("2026-12-16", 6, "Sick"),
  ]),
  workouts: [lift(1, "2026-12-07", 100), lift(2, "2026-12-15", 120), lift(3, "2026-12-22", 125)],
  weighIns: [
    { date: "2026-12-08", weight: 148.2 },
    { date: "2026-12-17", weight: 149.4 },
  ],
  profile: { ...DEFAULT_PROFILE, goalWeight: 160, goalKind: "gain", goalSince: "2026-12-08" },
  meals: [meal(1, "2026-12-14", 2500), meal(2, "2026-12-15", 1000), meal(3, "2026-12-22", 800)],
  water: new Map([["2026-12-14", 3000]]),
  targets: DEFAULT_TARGETS,
  sessions: [{ id: 1, date: "2026-12-16", activity: "reading", minutes: 30 }],
  activities: [],
  ...x,
});

describe("healthWeeks", () => {
  const h = input();
  const weeks = healthWeeks(h, START, TODAY);
  const [w3, w2, w1] = weeks as [(typeof weeks)[0], (typeof weeks)[0], (typeof weeks)[0]];

  it("covers every week, newest first, as of its Sunday or today", () => {
    expect(weeks.map((w) => [w.week, w.asOf])).toEqual([
      ["2026-12-21", "2026-12-22"],
      ["2026-12-14", "2026-12-20"],
      ["2026-12-07", "2026-12-13"],
    ]);
  });

  it("gives the Health page's own numbers for the same date", () => {
    for (const w of weeks) {
      const fit = fitnessStats(h.workouts, h.weighIns, h.profile, w.asOf);
      expect(w.body.level).toBe(fit.level);
      for (const m of w.body.muscles)
        expect(m.level).toBe(fit.muscles.find((x) => x.muscle === m.muscle)!.level);
      expect(w.body.goal).toEqual(bodyGoal(h.profile, h.weighIns, w.asOf));
      expect(w.focus.level).toBe(focusStats(h.logs.values(), START, w.asOf, h.sessions).level);
      const n = nutritionWeek(h.meals, h.water, h.targets, TODAY, w.week);
      expect(w.food).toMatchObject({ logged: n.logged, onTarget: n.onTarget, avg: n.avg });
    }
  });

  it("counts what each week added, and the gains add up to the level", () => {
    expect(w1.body.level).toBe(w1.body.gain);
    const chest = weeks.map((w) => w.body.muscles.find((m) => m.muscle === "chest")!);
    expect(chest[0]!.level).toBe(chest.reduce((t, m) => t + m.gain, 0));
    expect(weeks.reduce((t, w) => t + w.focus.gain, 0)).toBe(w3.focus.level);
  });

  it("lists new bests, never a lift's first session", () => {
    expect(w1.body.bests).toEqual([]);
    expect(w2.body.bests).toEqual([{ name: "Bench press", weight: 120, reps: 8 }]);
    expect([w1, w2, w3].map((w) => w.body.gymDays)).toEqual([1, 1, 1]);
  });

  it("shows a weight change only in a week with a weigh-in and one before it", () => {
    expect([w1, w2, w3].map((w) => w.body.weightChange)).toEqual([null, 1.2, null]);
  });

  it("averages finished days with meals and leaves empty weeks empty", () => {
    expect(w1.food).toMatchObject({ logged: 0, avg: null, grades: null });
    expect(w2.food).toMatchObject({ logged: 2, onTarget: 1, avg: { kcal: 1750, protein: 160 } });
    expect(w2.food.grades).toMatchObject({ kcal: "off", protein: "on" });
    // today is still going, so there is nothing to average yet
    expect(w3.food).toMatchObject({ logged: 0, avg: null });
    expect(w3.food.days[1]).toMatchObject({ kcal: 800, verdict: "open" });
  });

  it("marks 4-hour days and skips rest days", () => {
    expect(w2.focus.days.map((d) => d.hours)).toEqual([0, 4, 0, 0, 0, 0, 0]);
    expect(w2.focus).toMatchObject({ hits: 1, training: 30 });
    expect(w3.focus.days.map((d) => d.future)).toEqual([false, false, true, true, true, true, true]);
  });

  it("starts from zero with nothing logged", () => {
    const [w] = healthWeeks(
      input({ logs: new Map(), workouts: [], weighIns: [], meals: [], water: new Map(), sessions: [] }),
      START,
      START,
    );
    expect(w!.body).toMatchObject({ level: 0, gain: 0, goal: null, bests: [], gymDays: 0 });
    expect(w!.focus).toMatchObject({ level: 0, hits: 0, training: 0 });
    expect(healthWeeks(input(), "2026-12-30", TODAY)).toEqual([]);
  });
});
