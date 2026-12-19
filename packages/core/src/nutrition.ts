/**
 * Nutrition: meals, macros and water against daily targets.
 * Every grade, verdict, streak and average on the Nutrition page is worked out here. Pure functions, no I/O.
 * Nutrition never changes a day's W or L: it is Health only, like workouts and focus.
 */
import { addDays, weekStart } from "./dates.js";

/** What a day is measured on. Water is in millilitres, the rest in kcal or grams. */
export const NUTRIENTS = ["kcal", "protein", "carbs", "fat", "water"] as const;
export type Nutrient = (typeof NUTRIENTS)[number];
export type NutritionTargets = Record<Nutrient, number>;
export type DayTotals = Record<Nutrient, number>;

/** Starting targets for a lean gain from about 148 lb to 160 lb. Siddh can change any of them. */
export const DEFAULT_TARGETS: NutritionTargets = { kcal: 2500, protein: 160, carbs: 310, fat: 70, water: 3000 };

/**
 * How each target is hit. A band is hit inside target ± tol; a floor is hit at the target or above.
 * Calories and protein decide the day; the rest show their own grade only.
 */
export type Rule = { kind: "band"; tol: number } | { kind: "floor" };
export const NUTRITION_RULES: Record<Nutrient, Rule> = {
  kcal: { kind: "band", tol: 0.1 },
  protein: { kind: "floor" },
  carbs: { kind: "band", tol: 0.15 },
  fat: { kind: "band", tol: 0.15 },
  water: { kind: "floor" },
};
export const DECIDES: readonly Nutrient[] = ["kcal", "protein"];

/** Limits for what can be logged. */
export const MEAL_LIMITS = {
  maxName: 60,
  maxKcal: 5000,
  maxGrams: 500,
  maxWater: 10000,
  glass: 250,
  /** target ranges, so a typo can't set a 0 or 90,000 kcal goal */
  targets: {
    kcal: [800, 6000],
    protein: [20, 400],
    carbs: [20, 900],
    fat: [10, 300],
    water: [500, 8000],
  } satisfies Record<Nutrient, [number, number]>,
} as const;

export interface Meal {
  id: number;
  date: string;
  /** minutes from that day's midnight (2 AM the next morning = 1560) */
  at: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** a guess, not from a label */
  estimate: boolean;
}
export type MealInput = Omit<Meal, "id">;

/** on = hit, off = missed (or over, which can't be undone), open = can still get there today */
export type Grade = "on" | "off" | "open";
export type Verdict = Grade | "empty";

export function grade(n: Nutrient, value: number, target: number, closed: boolean): Grade {
  const r = NUTRITION_RULES[n];
  if (r.kind === "floor") return value >= target ? "on" : closed ? "off" : "open";
  if (value > target * (1 + r.tol)) return "off";
  if (value >= target * (1 - r.tol)) return "on";
  return closed ? "off" : "open";
}

/** The goal range a band target is hit in, e.g. 2,250 to 2,750 kcal. */
export function goalRange(n: Nutrient, target: number): [number, number] {
  const r = NUTRITION_RULES[n];
  return r.kind === "band" ? [Math.round(target * (1 - r.tol)), Math.round(target * (1 + r.tol))] : [target, Infinity];
}

export function dayTotals(meals: readonly Meal[], waterMl: number): DayTotals {
  const t: DayTotals = { kcal: 0, protein: 0, carbs: 0, fat: 0, water: waterMl };
  for (const m of meals) {
    t.kcal += m.kcal;
    t.protein += m.protein;
    t.carbs += m.carbs;
    t.fat += m.fat;
  }
  return t;
}

export interface NutritionDay {
  date: string;
  /** before today: the day is over and can't get there any more */
  closed: boolean;
  future: boolean;
  meals: Meal[];
  totals: DayTotals;
  grades: Record<Nutrient, Grade>;
  /** on target = calories and protein both hit */
  verdict: Verdict;
}

export function nutritionDay(
  date: string,
  meals: readonly Meal[],
  waterMl: number,
  targets: NutritionTargets,
  today: string,
): NutritionDay {
  const closed = date < today;
  const own = meals.filter((m) => m.date === date).sort((a, b) => a.at - b.at || a.id - b.id);
  const totals = dayTotals(own, waterMl);
  const grades = Object.fromEntries(
    NUTRIENTS.map((n) => [n, grade(n, totals[n], targets[n], closed)]),
  ) as Record<Nutrient, Grade>;
  const decide = DECIDES.map((n) => grades[n]);
  const verdict: Verdict = !own.length
    ? "empty"
    : decide.includes("off")
      ? "off"
      : decide.every((g) => g === "on")
        ? "on"
        : "open";
  return { date, closed, future: date > today, meals: own, totals, grades, verdict };
}

export interface NutritionWeek {
  /** Monday */
  start: string;
  days: NutritionDay[];
  /** closed days with meals this week, and how many were on target (today never counts) */
  logged: number;
  onTarget: number;
  /** averages over this week's closed days with meals; null when there are none yet */
  avg: DayTotals | null;
  /** on-target days in a row, ending yesterday (today can add to it once it's over) */
  streak: number;
  best: number;
}

export function nutritionWeek(
  meals: readonly Meal[],
  water: ReadonlyMap<string, number>,
  targets: NutritionTargets,
  today: string,
  /** any day of the week to show; defaults to this week */
  of: string = today,
): NutritionWeek {
  const start = weekStart(of);
  const day = (d: string) => nutritionDay(d, meals, water.get(d) ?? 0, targets, today);
  const days = Array.from({ length: 7 }, (_, i) => day(addDays(start, i)));
  const counted = days.filter((d) => d.closed && d.verdict !== "empty");
  const avg = counted.length
    ? (Object.fromEntries(
        NUTRIENTS.map((n) => [n, Math.round(counted.reduce((s, d) => s + d.totals[n], 0) / counted.length)]),
      ) as DayTotals)
    : null;
  return {
    start,
    days,
    logged: counted.length,
    onTarget: counted.filter((d) => d.verdict === "on").length,
    avg,
    ...streaks(meals, water, targets, today),
  };
}

/** Current and best runs of on-target days. Only closed days count; a day without meals breaks a run. */
export function streaks(
  meals: readonly Meal[],
  water: ReadonlyMap<string, number>,
  targets: NutritionTargets,
  today: string,
): { streak: number; best: number } {
  const first = meals.reduce<string | null>((a, m) => (a == null || m.date < a ? m.date : a), null);
  if (!first) return { streak: 0, best: 0 };
  let run = 0;
  let best = 0;
  for (let d = first; d < today; d = addDays(d, 1)) {
    const on = nutritionDay(d, meals, water.get(d) ?? 0, targets, today).verdict === "on";
    run = on ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { streak: run, best };
}

/** Meals to repeat in one tap: the ones you log most in the last 30 days, each with its latest numbers. */
export function savedMeals(meals: readonly Meal[], today: string, limit = 5): Omit<MealInput, "date" | "at">[] {
  const since = addDays(today, -30);
  const byName = new Map<string, { m: Meal; n: number }>();
  for (const m of meals) {
    if (m.date < since || m.date > today) continue;
    const k = m.name.trim().toLowerCase();
    const was = byName.get(k);
    const newer = !was || m.date > was.m.date || (m.date === was.m.date && m.at >= was.m.at);
    byName.set(k, { m: newer ? m : was!.m, n: (was?.n ?? 0) + 1 });
  }
  return [...byName.values()]
    .sort((a, b) => b.n - a.n || b.m.date.localeCompare(a.m.date) || b.m.at - a.m.at)
    .slice(0, limit)
    .map(({ m }) => ({ name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, estimate: m.estimate }));
}

/** Plain-words problem with a meal, or null when it's fine. */
export function mealProblem(m: MealInput): string | null {
  if (!m.name.trim()) return "Give the meal a name.";
  if (m.name.length > MEAL_LIMITS.maxName) return "That name is too long.";
  if (!Number.isInteger(m.at) || m.at < 0 || m.at >= 1560) return "That time doesn't look right.";
  if (m.kcal < 0 || m.kcal > MEAL_LIMITS.maxKcal) return "Calories look off for one meal.";
  for (const g of [m.protein, m.carbs, m.fat]) if (g < 0 || g > MEAL_LIMITS.maxGrams) return "Grams look off for one meal.";
  return null;
}

export function targetsProblem(t: NutritionTargets): string | null {
  for (const n of NUTRIENTS) {
    const [lo, hi] = MEAL_LIMITS.targets[n];
    if (!(t[n] >= lo && t[n] <= hi)) return `That ${n === "kcal" ? "calorie" : n} target looks off.`;
  }
  return null;
}
