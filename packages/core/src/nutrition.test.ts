import { describe, expect, it } from "vitest";
import {
  DEFAULT_TARGETS,
  goalRange,
  grade,
  mealProblem,
  nutritionDay,
  nutritionWeek,
  savedMeals,
  targetsProblem,
  type Meal,
} from "./index.js";

const T = DEFAULT_TARGETS;
let id = 0;
const meal = (date: string, kcal: number, protein: number, extra: Partial<Meal> = {}): Meal => ({
  id: ++id,
  date,
  at: 720,
  name: "Chicken rice bowl",
  kcal,
  protein,
  carbs: 0,
  fat: 0,
  estimate: false,
  ...extra,
});
const TODAY = "2026-12-18"; // a Friday
const none = new Map<string, number>();

describe("grade", () => {
  it("hits calories anywhere inside 10% of the target, edges included", () => {
    expect(grade("kcal", 2250, 2500, true)).toBe("on");
    expect(grade("kcal", 2750, 2500, true)).toBe("on");
    expect(grade("kcal", 2249, 2500, true)).toBe("off");
    expect(grade("kcal", 2751, 2500, true)).toBe("off");
  });
  it("keeps an under-target day open until it's over, but over the range is final", () => {
    expect(grade("kcal", 1500, 2500, false)).toBe("open");
    expect(grade("kcal", 1500, 2500, true)).toBe("off");
    expect(grade("kcal", 2900, 2500, false)).toBe("off");
  });
  it("treats protein and water as floors: more is never a miss", () => {
    expect(grade("protein", 160, 160, true)).toBe("on");
    expect(grade("protein", 400, 160, true)).toBe("on");
    expect(grade("protein", 159, 160, true)).toBe("off");
    expect(grade("protein", 159, 160, false)).toBe("open");
    expect(grade("water", 3000, 3000, true)).toBe("on");
  });
  it("gives carbs and fat a 15% band", () => {
    expect(grade("fat", 80, 70, true)).toBe("on");
    expect(grade("fat", 81, 70, true)).toBe("off");
    expect(goalRange("carbs", 310)).toEqual([264, 357]);
    expect(goalRange("kcal", 2500)).toEqual([2250, 2750]);
  });
});

describe("a day", () => {
  it("is on target only when calories and protein both hit", () => {
    const meals = [meal("2026-12-14", 2480, 165)];
    expect(nutritionDay("2026-12-14", meals, 0, T, TODAY).verdict).toBe("on");
    // water, carbs and fat missing don't change it
    expect(nutritionDay("2026-12-14", meals, 0, T, TODAY).grades.water).toBe("off");
  });
  it("is missed when either one misses once the day is over", () => {
    expect(nutritionDay("2026-12-15", [meal("2026-12-15", 2110, 170)], 0, T, TODAY).verdict).toBe("off");
    expect(nutritionDay("2026-12-15", [meal("2026-12-15", 2500, 150)], 0, T, TODAY).verdict).toBe("off");
  });
  it("is in progress today, and missed today once calories go over the range", () => {
    expect(nutritionDay(TODAY, [meal(TODAY, 1560, 112)], 1500, T, TODAY).verdict).toBe("open");
    expect(nutritionDay(TODAY, [meal(TODAY, 3200, 112)], 0, T, TODAY).verdict).toBe("off");
    expect(nutritionDay(TODAY, [meal(TODAY, 2500, 170)], 0, T, TODAY).verdict).toBe("on");
  });
  it("is empty with no meals, even with water logged", () => {
    expect(nutritionDay("2026-12-16", [], 2000, T, TODAY).verdict).toBe("empty");
  });
  it("adds up its own meals only, in time order, and counts water", () => {
    const meals = [
      meal("2026-12-17", 500, 40, { at: 900, carbs: 50, fat: 10 }),
      meal("2026-12-17", 700, 50, { at: 600, carbs: 80, fat: 20 }),
      meal("2026-12-16", 999, 99),
    ];
    const d = nutritionDay("2026-12-17", meals, 2750, T, TODAY);
    expect(d.totals).toEqual({ kcal: 1200, protein: 90, carbs: 130, fat: 30, water: 2750 });
    expect(d.meals.map((m) => m.at)).toEqual([600, 900]);
  });
});

describe("a week", () => {
  const meals = [
    meal("2026-12-14", 2480, 190),
    meal("2026-12-15", 2110, 150),
    meal("2026-12-16", 2620, 168),
    meal("2026-12-17", 2390, 162),
    meal(TODAY, 1560, 112),
  ];
  const water = new Map([
    ["2026-12-14", 3000],
    ["2026-12-15", 2250],
    ["2026-12-16", 3250],
    ["2026-12-17", 2750],
  ]);
  const w = nutritionWeek(meals, water, T, TODAY);

  it("runs Monday to Sunday", () => {
    expect(w.start).toBe("2026-12-14");
    expect(w.days.map((d) => d.date)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(w.days[6]!.future).toBe(true);
  });
  it("counts closed days only: today is never in the score", () => {
    expect(w.logged).toBe(4);
    expect(w.onTarget).toBe(3);
  });
  it("averages over the closed days with meals", () => {
    expect(w.avg).toMatchObject({ kcal: 2400, protein: 168, water: 2813 });
  });
  it("has no averages before a closed day is logged", () => {
    expect(nutritionWeek([meal(TODAY, 900, 50)], none, T, TODAY).avg).toBeNull();
  });
  it("streaks on-target days in a row up to yesterday", () => {
    expect(w.streak).toBe(2);
    expect(w.best).toBe(2);
  });
  it("breaks a streak on a day with no meals", () => {
    const gap = [meal("2026-12-14", 2500, 170), meal("2026-12-16", 2500, 170), meal("2026-12-17", 2500, 170)];
    const s = nutritionWeek(gap, none, T, TODAY);
    expect(s.streak).toBe(2);
    expect(s.best).toBe(2);
  });
  it("keeps the best run from earlier weeks", () => {
    const old = ["2026-12-07", "2026-12-08", "2026-12-09"].map((d) => meal(d, 2500, 170));
    const s = nutritionWeek([...old, meal("2026-12-17", 2500, 170)], none, T, TODAY);
    expect(s.best).toBe(3);
    expect(s.streak).toBe(1);
  });
  it("shows another week when asked", () => {
    expect(nutritionWeek(meals, water, T, TODAY, "2026-12-09").start).toBe("2026-12-07");
  });
});

describe("saved meals", () => {
  it("puts the most-logged first, with its latest numbers, ignoring case", () => {
    const meals = [
      meal("2026-12-10", 500, 30, { name: "Oats + whey" }),
      meal("2026-12-11", 520, 38, { name: "oats + whey" }),
      meal("2026-12-12", 780, 52, { name: "Chicken rice bowl" }),
      meal("2026-12-13", 240, 40, { name: "Protein shake" }),
      meal("2026-12-14", 240, 40, { name: "Protein shake" }),
      meal("2026-12-15", 240, 40, { name: "Protein shake" }),
      meal("2026-10-01", 900, 10, { name: "Old pizza" }),
    ];
    const s = savedMeals(meals, TODAY);
    expect(s.map((m) => m.name)).toEqual(["Protein shake", "oats + whey", "Chicken rice bowl"]);
    expect(s[1]!.kcal).toBe(520);
  });
});

describe("checks", () => {
  const ok = { date: TODAY, at: 600, name: "Eggs", kcal: 300, protein: 20, carbs: 2, fat: 20, estimate: false };
  it("accepts a normal meal and refuses broken ones", () => {
    expect(mealProblem(ok)).toBeNull();
    expect(mealProblem({ ...ok, name: "  " })).toMatch(/name/);
    expect(mealProblem({ ...ok, kcal: 9000 })).toMatch(/Calories/);
    expect(mealProblem({ ...ok, protein: -1 })).toMatch(/Grams/);
    expect(mealProblem({ ...ok, at: 2000 })).toMatch(/time/);
  });
  it("refuses targets out of range", () => {
    expect(targetsProblem(T)).toBeNull();
    expect(targetsProblem({ ...T, kcal: 0 })).toMatch(/calorie/);
  });
});
