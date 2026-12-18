/**
 * Small pure helpers for the phone Health tab: drawing maths, draft sets and copy.
 * No data rules live here: levels, PRs, goals and Focus come from @stack/core.
 */
import {
  addDays,
  dateOf,
  fmtWeight,
  fromUnit,
  liftProgress,
  toUnit,
  type Muscle,
  type Unit,
  type Workout,
  type WorkoutExercise,
} from "@stack/core";
import { MONTHS } from "../../../format.js";

/* ---------- dates ---------- */

export const short = (key: string) => {
  const d = dateOf(key);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/** "Today", "Yesterday", "3 days ago", "Dec 7" */
export function ago(key: string, today: string): string {
  const n = Math.round((dateOf(today).getTime() - dateOf(key).getTime()) / 864e5);
  return n === 0 ? "Today" : n === 1 ? "Yesterday" : n > 1 && n < 7 ? `${n} days ago` : short(key);
}

/** "today", "2 days ago", "on Dec 7" */
export function lastAgo(key: string, today: string): string {
  const a = ago(key, today);
  return /^[A-Z][a-z]{2} \d/.test(a) ? `on ${a}` : a.toLowerCase();
}

/* ---------- segmented bars ---------- */

/** Ten segments for a 0-100 value; the last lit one fills partway. Each entry is 0-1. */
export const levelFills = (v: number, n = 10) =>
  Array.from({ length: n }, (_, i) => Math.max(0, Math.min(1, (v / 100) * n - i)));

/** A level's tier: full segments for each level in this ten, then `into` percent of the next. */
export const tierFills = (level: number, into: number) => {
  const lit = level >= 100 ? 10 : level % 10;
  return Array.from({ length: 10 }, (_, i) => (i < lit ? 1 : i === lit ? into / 100 : 0));
};

/** n segments, the first `lit` full. */
export const pipFills = (lit: number, n: number) =>
  Array.from({ length: n }, (_, i) => (i < lit ? 1 : 0));

/* ---------- the log sheet: sets as typed ---------- */

/** A set while editing, in the user's unit. Strings so a half-typed number doesn't jump. */
export interface DraftSet {
  weight: string;
  reps: string;
}
export interface DraftExercise {
  exercise: string;
  muscle?: Muscle;
  sets: DraftSet[];
}

export const toDraft = (e: WorkoutExercise, unit: Unit): DraftExercise => ({
  exercise: e.exercise,
  ...(e.muscle ? { muscle: e.muscle } : {}),
  sets: e.sets.map((s) => ({ weight: s.weight ? fmtWeight(s.weight, unit) : "", reps: String(s.reps) })),
});

/** Sets without reps are dropped, like on the Mac. */
export const fromDraft = (e: DraftExercise, unit: Unit): WorkoutExercise => ({
  exercise: e.exercise,
  ...(e.muscle ? { muscle: e.muscle } : {}),
  sets: e.sets
    .filter((s) => s.reps.trim() !== "" && Number(s.reps) > 0)
    .map((s) => ({ weight: fromUnit(Number(s.weight || 0), unit), reps: Number(s.reps) })),
});

/** One tap on a weight stepper: 5 lb or 2.5 kg. */
export const weightStep = (unit: Unit) => (unit === "kg" ? 2.5 : 5);

/** Step a typed number, never below 0, kept to one decimal. */
export function bump(v: string, by: number, max: number): string {
  const n = Math.max(0, Math.min(max, (Number(v) || 0) + by));
  const r = Math.round(n * 10) / 10;
  return r === 0 ? "" : String(r);
}

/** Keep digits (and one dot when allowed), up to `len` characters. */
export function cleanNum(v: string, decimals: boolean, len: number): string {
  let s = v.replace(decimals ? /[^\d.]/g : /\D/g, "");
  if (decimals) {
    const i = s.indexOf(".");
    if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, "");
  }
  return s.slice(0, len);
}

/** What you did last time for each exercise (oldest workouts first, so the newest wins). */
export function lastSets(workouts: Workout[], skipId?: number): Map<string, WorkoutExercise["sets"]> {
  const m = new Map<string, WorkoutExercise["sets"]>();
  for (const w of [...workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id))
    if (w.id !== skipId) for (const e of w.exercises) if (e.sets.length) m.set(e.exercise, e.sets);
  return m;
}

/* ---------- the workout report ---------- */

/** "7,350" */
export const thousands = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * For one exercise in a workout: the heaviest weight you had lifted on it before that workout
 * (null on its first session or with no weight), and which set in the workout was the top set.
 */
export function beforeAndTop(workouts: Workout[], w: Workout, exercise: string) {
  const p = liftProgress(workouts, exercise);
  const i = p.sessions.findIndex((s) => s.workoutId === w.id);
  const before = i > 0 ? Math.max(...p.sessions.slice(0, i).map((s) => s.weight)) : null;
  const sess = i >= 0 ? p.sessions[i]! : null;
  return { before: before ? before : null, top: sess, pr: sess?.pr ?? null };
}

/* ---------- focus ---------- */

/** Minute presets for an activity: four round numbers from its minimum up. */
export function focusPresets(minMinutes: number): number[] {
  const all = [5, 10, 20, 30, 45, 60, 90, 120];
  const from = all.filter((p) => p >= minMinutes);
  return (from.length >= 4 ? from : all.slice(-4)).slice(0, 4);
}

/** Focus can be logged for today or yesterday. */
export const focusDate = (day: "today" | "yesterday", today: string) =>
  day === "today" ? today : addDays(today, -1);

/* ---------- chart ---------- */

export function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-6))));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/** Round gridlines around some values (in the user's unit), about four of them. */
export function yScale(values: number[], opts: { tight?: boolean; floor0?: boolean } = {}) {
  const lo0 = Math.min(...values),
    hi0 = Math.max(...values);
  const pad = Math.max(opts.tight ? 2 : 5, (hi0 - lo0) * 0.15);
  const step = niceStep((hi0 - lo0 + pad * 2) / 4);
  const lo = opts.floor0 ? 0 : Math.max(0, Math.floor((lo0 - pad) / step) * step);
  const hi = Math.ceil((hi0 + pad) / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return { lo, hi, ticks };
}

/** The time axis: first point to today, at least two weeks; three labels for a phone. */
export function xRange(from: string, to: string) {
  const end = to > addDays(from, 14) ? to : addDays(from, 14);
  const t0 = dateOf(from).getTime(),
    t1 = dateOf(end).getTime();
  const mid = addDays(from, Math.round((t1 - t0) / 864e5 / 2));
  return { from, end, t0, t1, labels: [from, mid, end] };
}

/** Pounds shown in the user's unit to one decimal: 148.2, 160. */
export function fmtBw(lb: number, unit: Unit) {
  const v = Math.round(toUnit(lb, unit) * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** "+12", "−3.5", "0" in the user's unit */
export function delta(lb: number, unit: Unit) {
  const v = Math.round(toUnit(Math.abs(lb), unit) * 10) / 10;
  if (v === 0) return "0";
  return `${lb > 0 ? "+" : "−"}${Number.isInteger(v) ? v : v.toFixed(1)}`;
}
