/**
 * Health on the Journey page: where the body, nutrition and focus stood at the end of each week, and
 * what that week added. Every number comes from the same functions the Health page uses, asked about
 * the week's last day (today while the week is still going), so the two pages can't disagree.
 * Read-only: nothing here changes a day's result.
 */
import { addDays, weekStart } from "./dates.js";
import {
  MUSCLE_NAMES,
  SCORED,
  bodyGoal,
  fitnessStats,
  type BodyGoal,
  type FitnessProfile,
  type Muscle,
  type WeighIn,
  type Workout,
} from "./fitness.js";
import { focusStats, isFocusDay, type FocusActivity, type FocusSession } from "./focus.js";
import {
  NUTRIENTS,
  grade,
  nutritionWeek,
  type DayTotals,
  type Grade,
  type Meal,
  type Nutrient,
  type NutritionTargets,
  type Verdict,
} from "./nutrition.js";
import { totals } from "./rules.js";
import type { DayLog } from "./types.js";

export interface WeekMuscle {
  muscle: Muscle;
  name: string;
  level: number;
  /** levels added this week */
  gain: number;
}

/** A lift that beat its old best this week. */
export interface WeekBest {
  name: string;
  /** lb; 0 for bodyweight only */
  weight: number;
  reps: number;
}

export interface HealthWeek {
  /** the week's Monday */
  week: string;
  /** the day the numbers are as of: the week's Sunday, or today */
  asOf: string;
  body: {
    level: number;
    gain: number;
    muscles: WeekMuscle[];
    /** days with a logged workout, against the weekly aim */
    gymDays: number;
    aim: number;
    bests: WeekBest[];
    /** weight against the goal, as of the week's end; null without a goal or a weigh-in by then */
    goal: BodyGoal | null;
    /** lb since the week before; null without a weigh-in both this week and before it */
    weightChange: number | null;
  };
  food: {
    /** calories and result for each day, Monday to Sunday */
    days: { date: string; kcal: number; verdict: Verdict; future: boolean }[];
    /** finished days with meals, and how many were on target */
    logged: number;
    onTarget: number;
    /** a day's average over the finished days with meals; null without any */
    avg: DayTotals | null;
    /** how that average grades against the targets */
    grades: Record<Nutrient, Grade> | null;
  };
  focus: {
    level: number;
    gain: number;
    /** work hours each day, Monday to Sunday, and whether the day earned a level */
    days: { date: string; hours: number; hit: boolean; future: boolean }[];
    hits: number;
    /** minutes of focus training */
    training: number;
  };
}

export interface HealthInput {
  logs: ReadonlyMap<string, DayLog>;
  workouts: Workout[];
  weighIns: WeighIn[];
  profile: FitnessProfile;
  meals: readonly Meal[];
  water: ReadonlyMap<string, number>;
  targets: NutritionTargets;
  sessions: readonly FocusSession[];
  activities: readonly FocusActivity[];
}

/** Every week of the journey, newest first, the same weeks as journeyWeeks. */
export function healthWeeks(h: HealthInput, start: string, today: string): HealthWeek[] {
  const first = weekStart(start);
  const last = weekStart(today);
  const logs = [...h.logs.values()];
  const at = (day: string) => ({
    fit: fitnessStats(h.workouts, h.weighIns, h.profile, day),
    focus: focusStats(logs, start, day, h.sessions, h.activities).level,
  });
  const out: HealthWeek[] = [];
  // where things stood the day before the journey's first week
  let before = at(addDays(first, -1));
  for (let week = first; week <= last; week = addDays(week, 7)) {
    const end = addDays(week, 6);
    const asOf = end < today ? end : today;
    const now = at(asOf);
    const within = (d: string) => d >= week && d <= asOf;
    const dates = Array.from({ length: 7 }, (_, i) => addDays(week, i));

    const levels = new Map(before.fit.muscles.map((m) => [m.muscle, m.level ?? 0]));
    const goal = bodyGoal(h.profile, h.weighIns, asOf);
    const earlier = h.weighIns.filter((w) => w.date < week).sort((a, b) => a.date.localeCompare(b.date));
    const weighed = goal && within(goal.now.date) && earlier.length > 0;

    const n = nutritionWeek(h.meals, h.water, h.targets, today, week);
    const work = dates.map((date) => {
      const log = h.logs.get(date);
      const counts = !!log && date >= start && date <= today;
      return {
        date,
        hours: counts && !log.rest ? totals(log.entries).workHours : 0,
        hit: counts && isFocusDay(log),
        future: date > today,
      };
    });

    out.push({
      week,
      asOf,
      body: {
        level: now.fit.level,
        gain: now.fit.level - before.fit.level,
        muscles: SCORED.map((m) => {
          const level = now.fit.muscles.find((x) => x.muscle === m)?.level ?? 0;
          return { muscle: m, name: MUSCLE_NAMES[m], level, gain: level - (levels.get(m) ?? 0) };
        }),
        gymDays: new Set(h.workouts.filter((w) => within(w.date)).map((w) => w.date)).size,
        aim: Math.max(1, h.profile.weeklyTarget),
        bests: now.fit.lifts.flatMap((l) => {
          // the first session of a lift isn't a best, the same as on the Health page
          const p = l.points.filter((x, i) => i > 0 && x.pr && within(x.date)).at(-1);
          return p ? [{ name: l.name, weight: p.weight, reps: p.reps }] : [];
        }),
        goal,
        weightChange: weighed ? Math.round((goal.now.weight - earlier.at(-1)!.weight) * 10) / 10 : null,
      },
      food: {
        days: n.days.map((d) => ({
          date: d.date,
          kcal: d.totals.kcal,
          verdict: d.verdict,
          future: d.future,
        })),
        logged: n.logged,
        onTarget: n.onTarget,
        avg: n.avg,
        grades: n.avg
          ? (Object.fromEntries(NUTRIENTS.map((k) => [k, grade(k, n.avg![k], h.targets[k], true)])) as Record<
              Nutrient,
              Grade
            >)
          : null,
      },
      focus: {
        level: now.focus,
        gain: now.focus - before.focus,
        days: work,
        hits: work.filter((d) => d.hit).length,
        training: h.sessions
          .filter((s) => within(s.date) && s.date >= start)
          .reduce((t, s) => t + s.minutes, 0),
      },
    });
    before = now;
  }
  return out.reverse();
}
