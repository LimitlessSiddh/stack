/**
 * The workout report: what one workout earned. Every number comes from muscleXp in fitness.ts,
 * so the report always agrees with the levels on the Health page.
 */
import {
  SCORED,
  exerciseInfo,
  fmtWeight,
  levelOf,
  muscleXp,
  xpFor,
  type Muscle,
  type Unit,
  type WeighIn,
  type Workout,
} from "./fitness.js";

export interface ReportLine {
  exercise: string;
  name: string;
  muscle: Muscle;
  /** "4 × 8 · 90 lb", runs of the same weight and reps grouped */
  sets: string;
  /** XP to the muscle it trains */
  xp: number;
}
export interface ReportLevel {
  muscle: Muscle;
  xp: number;
  from: number;
  to: number;
  /** XP still needed for the next level (0 at the cap) */
  toNext: number;
  /** 0-100: how far into the next level */
  into: number;
}
export interface WorkoutReport {
  workoutId: number;
  date: string;
  name: string;
  minutes: number;
  sets: number;
  xp: number;
  levelUps: number;
  lines: ReportLine[];
  /** scored muscles that earned XP, most first */
  levels: ReportLevel[];
}

/** "2 × 10 · 180 lb, 2 × 10 · 270 lb" */
export function setsText(sets: Workout["exercises"][number]["sets"], unit: Unit): string {
  const runs: { weight: number; reps: number; n: number }[] = [];
  for (const s of sets) {
    const last = runs[runs.length - 1];
    if (last && last.weight === s.weight && last.reps === s.reps) last.n++;
    else runs.push({ ...s, n: 1 });
  }
  return runs
    .map((r) => `${r.n} × ${r.reps}${r.weight > 0 ? ` · ${fmtWeight(r.weight, unit)} ${unit}` : ""}`)
    .join(", ");
}

const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
const order = (a: Workout, b: Workout) => a.date.localeCompare(b.date) || a.id - b.id;

/** Reports for every workout on a date, in the order they were logged. */
export function workoutReports(
  workouts: Workout[],
  weighIns: WeighIn[],
  date: string,
  unit: Unit = "lb",
): WorkoutReport[] {
  const sorted = [...workouts].sort(order);
  return sorted
    .filter((w) => w.date === date)
    .map((w) => {
      const upTo = sorted.slice(0, sorted.indexOf(w));
      const before = muscleXp(upTo, weighIns);
      const after = muscleXp([...upTo, w], weighIns);
      const gained = (m: Muscle, id?: string) =>
        id != null
          ? (after.get(m)!.get(id) ?? 0) - (before.get(m)!.get(id) ?? 0)
          : total(after.get(m)!) - total(before.get(m)!);
      const lines = w.exercises.map((e) => {
        const info = exerciseInfo(e.exercise, e.muscle);
        return {
          exercise: e.exercise,
          name: info.name,
          muscle: info.muscle,
          sets: setsText(e.sets, unit),
          xp: Math.round(gained(info.muscle, e.exercise)),
        };
      });
      const levels = SCORED.map((m) => {
        const was = Math.round(total(before.get(m)!));
        const now = Math.round(total(after.get(m)!));
        const to = levelOf(now);
        const span = xpFor(to + 1) - xpFor(to);
        return {
          muscle: m,
          xp: now - was,
          from: levelOf(was),
          to,
          toNext: to >= 100 ? 0 : Math.ceil(xpFor(to + 1) - now),
          into: to >= 100 ? 100 : Math.floor(((now - xpFor(to)) / span) * 100),
        };
      })
        .filter((l) => l.xp > 0 && gained(l.muscle) > 0)
        .sort((a, b) => b.xp - a.xp);
      return {
        workoutId: w.id,
        date: w.date,
        name: w.name,
        minutes: w.minutes,
        sets: w.exercises.reduce((n, e) => n + e.sets.length, 0),
        xp: Math.round(levels.reduce((n, l) => n + l.xp, 0)),
        levelUps: levels.filter((l) => l.to > l.from).length,
        lines,
        levels,
      };
    });
}
