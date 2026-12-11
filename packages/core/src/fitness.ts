/**
 * Health: workouts, lifts, bodyweight and the character that grows with them.
 * Every number on the Health page (maxes, PRs, levels, the body's shape) is worked out here,
 * from what you logged. Pure functions, no I/O. Weights are stored in pounds.
 */
import { addDays, weekStart } from "./dates.js";

export const MUSCLES = ["chest", "back", "legs", "shoulders", "arms", "core"] as const;
export type Muscle = (typeof MUSCLES)[number];
/** the five that get a strength level (core has no fair strength standard) */
export const SCORED: readonly Muscle[] = ["chest", "back", "legs", "shoulders", "arms"];
export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: "Chest",
  back: "Back",
  legs: "Legs",
  shoulders: "Shoulders",
  arms: "Arms",
  core: "Core",
};

export type Frame = "m" | "f";
export type Unit = "lb" | "kg";
export const LB_PER_KG = 2.2046226218;

/**
 * Strength standards as a multiple of bodyweight for a one-rep max:
 * [novice, intermediate, advanced, elite]. Bodyweight moves (pull-up, dip) count bodyweight plus added weight.
 */
type Std = readonly [number, number, number, number];
export interface ExerciseDef {
  id: string;
  name: string;
  muscle: Muscle;
  /** bodyweight moves: the weight you type is added weight (belt, vest) */
  bodyweight?: boolean;
  std?: { m: Std; f: Std };
  /** muscles that also work, at half credit (bench works arms and shoulders too) */
  also?: readonly Muscle[];
}

export const EXERCISES: readonly ExerciseDef[] = [
  {
    id: "bench",
    name: "Bench press",
    muscle: "chest",
    also: ["arms", "shoulders"],
    std: { m: [0.75, 1, 1.5, 2], f: [0.5, 0.75, 1, 1.5] },
  },
  {
    id: "incline",
    name: "Incline bench",
    muscle: "chest",
    also: ["shoulders", "arms"],
    std: { m: [0.6, 0.85, 1.25, 1.7], f: [0.4, 0.6, 0.85, 1.25] },
  },
  {
    id: "db-bench",
    name: "Dumbbell press",
    muscle: "chest",
    also: ["arms", "shoulders"],
    std: { m: [0.25, 0.4, 0.55, 0.75], f: [0.15, 0.25, 0.35, 0.5] },
  },
  {
    id: "dip",
    name: "Dip",
    muscle: "chest",
    also: ["arms"],
    bodyweight: true,
    std: { m: [1, 1.35, 1.7, 2.1], f: [0.8, 1, 1.3, 1.6] },
  },
  { id: "push-up", name: "Push-up", muscle: "chest", also: ["arms"], bodyweight: true },
  { id: "fly", name: "Chest fly", muscle: "chest" },
  {
    id: "deadlift",
    name: "Deadlift",
    muscle: "back",
    also: ["legs"],
    std: { m: [1.25, 1.75, 2.5, 3], f: [1, 1.25, 1.75, 2.5] },
  },
  {
    id: "row",
    name: "Barbell row",
    muscle: "back",
    also: ["arms"],
    std: { m: [0.6, 0.9, 1.2, 1.6], f: [0.4, 0.6, 0.85, 1.1] },
  },
  {
    id: "pull-up",
    name: "Pull-up",
    muscle: "back",
    also: ["arms"],
    bodyweight: true,
    std: { m: [1, 1.25, 1.5, 1.85], f: [0.85, 1, 1.2, 1.5] },
  },
  {
    id: "pulldown",
    name: "Lat pulldown",
    muscle: "back",
    also: ["arms"],
    std: { m: [0.6, 0.85, 1.15, 1.45], f: [0.4, 0.6, 0.85, 1.1] },
  },
  { id: "cable-row", name: "Cable row", muscle: "back", also: ["arms"] },
  {
    id: "squat",
    name: "Squat",
    muscle: "legs",
    also: ["core"],
    std: { m: [1, 1.5, 2, 2.75], f: [0.75, 1.25, 1.5, 2] },
  },
  {
    id: "leg-press",
    name: "Leg press",
    muscle: "legs",
    std: { m: [1.5, 2.5, 3.5, 4.5], f: [1, 1.75, 2.75, 3.75] },
  },
  {
    id: "rdl",
    name: "Romanian deadlift",
    muscle: "legs",
    also: ["back"],
    std: { m: [0.9, 1.35, 1.9, 2.4], f: [0.6, 1, 1.4, 1.9] },
  },
  { id: "lunge", name: "Lunge", muscle: "legs", also: ["core"] },
  { id: "calf", name: "Calf raise", muscle: "legs" },
  {
    id: "ohp",
    name: "Overhead press",
    muscle: "shoulders",
    also: ["arms"],
    std: { m: [0.5, 0.75, 1, 1.35], f: [0.35, 0.5, 0.75, 1] },
  },
  {
    id: "db-ohp",
    name: "Dumbbell shoulder press",
    muscle: "shoulders",
    also: ["arms"],
    std: { m: [0.2, 0.32, 0.45, 0.6], f: [0.12, 0.2, 0.3, 0.42] },
  },
  { id: "lateral", name: "Lateral raise", muscle: "shoulders" },
  {
    id: "curl",
    name: "Barbell curl",
    muscle: "arms",
    std: { m: [0.35, 0.5, 0.75, 0.95], f: [0.2, 0.35, 0.5, 0.65] },
  },
  {
    id: "db-curl",
    name: "Dumbbell curl",
    muscle: "arms",
    std: { m: [0.15, 0.25, 0.37, 0.5], f: [0.08, 0.15, 0.24, 0.33] },
  },
  {
    id: "pushdown",
    name: "Tricep pushdown",
    muscle: "arms",
    std: { m: [0.3, 0.5, 0.75, 1], f: [0.2, 0.33, 0.5, 0.7] },
  },
  { id: "skull", name: "Skull crusher", muscle: "arms" },
  { id: "plank", name: "Plank", muscle: "core", bodyweight: true },
  { id: "leg-raise", name: "Hanging leg raise", muscle: "core", bodyweight: true },
  { id: "crunch", name: "Cable crunch", muscle: "core" },
];
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

export const FITNESS_RULES = {
  maxExercises: 20,
  maxSetsPerExercise: 20,
  maxReps: 100,
  /** lb; a world record deadlift is about 1,100 */
  maxWeight: 2000,
  maxMinutes: 600,
  maxName: 40,
  maxNotes: 500,
  minBodyweight: 60,
  maxBodyweight: 700,
  /** maxes are estimated only from sets of this many reps or fewer */
  maxRepsForMax: 12,
  /** XP for one full-effort working set on the muscle it trains */
  setXp: 10,
  /** a set counts at least this much of full effort (warm-ups, back-off sets) */
  minEffort: 0.5,
  /** muscles a lift also works get this share */
  alsoShare: 0.5,
  /** XP for beating your best on a lift (not on the first session) */
  prXp: 25,
  /**
   * XP for a level: level L needs levelCurve x L^2 in total. About 12 hard sets a week
   * (a solid program) reaches level 50 in a year and 100 in about four.
   */
  levelCurve: 2.4,
  /** trained before but not for this long: going cold */
  coldAfter: 21,
  /** a PR this recent lights the muscle green */
  freshPr: 7,
} as const;

export interface WorkoutSet {
  /** pounds; for bodyweight moves the added weight (0 = bodyweight only) */
  weight: number;
  reps: number;
}
export interface WorkoutExercise {
  /** a catalogue id, or "c:<name>" for one you typed */
  exercise: string;
  /** muscle for exercises you typed (catalogue ones know their own) */
  muscle?: Muscle;
  sets: WorkoutSet[];
}
export interface Workout {
  id: number;
  date: string;
  name: string;
  minutes: number;
  notes: string;
  exercises: WorkoutExercise[];
}
export interface WeighIn {
  date: string;
  weight: number;
}
export interface FitnessProfile {
  /** inches; null until set up */
  height: number | null;
  frame: Frame;
  unit: Unit;
  goalWeight: number | null;
  /** lose, gain or hold your weight; null = worked out from the goal and your weight when set */
  goalKind: GoalKind | null;
  /** the day the goal was set (progress counts from your weight that day) */
  goalSince: string | null;
  /** workouts a week you're aiming for */
  weeklyTarget: number;
}
export type GoalKind = "lose" | "gain" | "maintain";
export const DEFAULT_PROFILE: FitnessProfile = {
  height: null,
  frame: "m",
  unit: "lb",
  goalWeight: null,
  goalKind: null,
  goalSince: null,
  weeklyTarget: 4,
};

/* ---------- exercises ---------- */

export const customId = (name: string) => `c:${name.trim().replace(/\s+/g, " ").toLowerCase()}`;
export function exerciseInfo(
  id: string,
  muscle?: Muscle,
): { name: string; muscle: Muscle; def?: ExerciseDef } {
  const def = BY_ID.get(id);
  if (def) return { name: def.name, muscle: def.muscle, def };
  const raw = id.startsWith("c:") ? id.slice(2) : id;
  return { name: raw.charAt(0).toUpperCase() + raw.slice(1), muscle: muscle ?? "core" };
}

/* ---------- units ---------- */

export const toUnit = (lb: number, unit: Unit) => (unit === "kg" ? lb / LB_PER_KG : lb);
export const fromUnit = (v: number, unit: Unit) => (unit === "kg" ? v * LB_PER_KG : v);
/** 225 -> "225", 102.06 -> "102", 72.57 -> "72.5" (to the nearest half) */
export function fmtWeight(lb: number, unit: Unit): string {
  const v = Math.round(toUnit(lb, unit) * 2) / 2;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/**
 * One lift's sets the way you'd say them, never multiplied:
 * 3 sets of 10 at 135 -> "3×10 · 135 lb"; a weight change -> "2×10 · 180 lb, 2×10 · 270 lb"; bodyweight -> "5×15".
 * Back-to-back sets with the same weight and reps are grouped.
 */
export function fmtSets(sets: WorkoutSet[], unit: Unit): string {
  const groups: { n: number; weight: number; reps: number }[] = [];
  for (const s of sets) {
    const last = groups.at(-1);
    if (last && last.weight === s.weight && last.reps === s.reps) last.n++;
    else groups.push({ n: 1, weight: s.weight, reps: s.reps });
  }
  return groups
    .map((g) => `${g.n}×${g.reps}${g.weight ? ` · ${fmtWeight(g.weight, unit)} ${unit}` : ""}`)
    .join(", ");
}

/* ---------- maxes ---------- */

/** Estimated one-rep max (Epley). A single is the weight itself. */
export function e1rm(load: number, reps: number): number {
  if (reps <= 0 || load <= 0) return 0;
  return reps === 1 ? load : load * (1 + reps / 30);
}

/** The total load a set moved: bodyweight moves add your bodyweight. */
export const setLoad = (def: ExerciseDef | undefined, s: WorkoutSet, bw: number) =>
  def?.bodyweight ? bw + s.weight : s.weight;

/** Bodyweight on a date: the last weigh-in on or before it, else the first one after. */
export function bodyweightOn(weighIns: WeighIn[], date: string): number | null {
  if (!weighIns.length) return null;
  const sorted = [...weighIns].sort((a, b) => a.date.localeCompare(b.date));
  let best: WeighIn | undefined;
  for (const w of sorted) if (w.date <= date) best = w;
  return (best ?? sorted[0]!).weight;
}

export interface LiftPoint {
  date: string;
  workoutId: number;
  /** best estimated max that day (lb) */
  max: number;
  /** the set that made it */
  weight: number;
  reps: number;
  /** a new best when it happened */
  pr: boolean;
}

/**
 * One point per session for an exercise: the best estimated max that day, with PRs marked.
 * Sets over 12 reps don't estimate a max (too loose), but a high-rep set still counts as a PR
 * point when it's the only kind you do (push-ups, planks) by reps.
 */
export function liftHistory(workouts: Workout[], exercise: string, weighIns: WeighIn[]): LiftPoint[] {
  const def = BY_ID.get(exercise);
  const out: LiftPoint[] = [];
  const sorted = [...workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  let best = 0;
  for (const w of sorted) {
    const ex = w.exercises.filter((e) => e.exercise === exercise);
    if (!ex.length) continue;
    const bw = bodyweightOn(weighIns, w.date) ?? 0;
    let top: { max: number; weight: number; reps: number } | null = null;
    for (const e of ex)
      for (const s of e.sets) {
        const load = setLoad(def, s, bw);
        const m = s.reps <= FITNESS_RULES.maxRepsForMax ? e1rm(load, s.reps) : load > 0 ? load : 0;
        // reps-only moves with no bodyweight known: rank by reps
        const score = m > 0 ? m : s.reps;
        if (!top || score > top.max) top = { max: score, weight: s.weight, reps: s.reps };
      }
    if (!top) continue;
    const pr = top.max > best + 1e-9;
    if (pr) best = top.max;
    out.push({ date: w.date, workoutId: w.id, ...top, pr });
  }
  return out;
}

/* ---------- levels ---------- */

/** Rank names for a lift's strength, by the standards above. */
export const RANKS = ["Starter", "Novice", "Intermediate", "Advanced", "Elite"] as const;
export type Rank = (typeof RANKS)[number];

/**
 * 0-100 score for a max at a bodyweight. Novice = 20, intermediate = 45, advanced = 70, elite = 95,
 * straight lines between, capped at 100.
 */
export function liftScore(
  def: ExerciseDef | undefined,
  max: number,
  bw: number,
  frame: Frame,
): number | null {
  if (!def?.std || bw <= 0 || max <= 0) return null;
  const s = def.std[frame];
  const r = max / bw;
  const pts = [0, 20, 45, 70, 95];
  const at = [0, ...s];
  for (let i = 1; i < at.length; i++)
    if (r <= at[i]!)
      return pts[i - 1]! + ((r - at[i - 1]!) / (at[i]! - at[i - 1]!)) * (pts[i]! - pts[i - 1]!);
  // past elite: 5 more points per extra 10% of the elite ratio
  return Math.min(100, 95 + ((r - s[3]) / s[3]) * 50);
}
export function rankOf(score: number | null): Rank {
  if (score == null || score < 20) return "Starter";
  if (score < 45) return "Novice";
  if (score < 70) return "Intermediate";
  if (score < 95) return "Advanced";
  return "Elite";
}

export interface MuscleState {
  muscle: Muscle;
  /** 0-100, earned by every set you log (null for core) */
  level: number | null;
  /** total XP earned, never lost */
  xp: number;
  /** XP still needed for the next level (0 at the cap) */
  toNext: number;
  /** the lift that earned this muscle the most XP */
  from: string | null;
  lastTrained: string | null;
  /** a PR in the last week */
  fresh: boolean;
  /** trained before, but not in three weeks */
  cold: boolean;
  /** sets in the last 7 days */
  weekSets: number;
}

export interface LiftSummary {
  exercise: string;
  name: string;
  muscle: Muscle;
  best: LiftPoint;
  last: LiftPoint;
  /** change in estimated max over 30 days (lb), null without a session 30+ days back */
  change30: number | null;
  score: number | null;
  rank: Rank;
  sessions: number;
  points: LiftPoint[];
}

export interface Character {
  /** inputs to the drawing: 0-1 muscle per group and a body-mass factor */
  muscle: Record<Muscle, number>;
  /** -1 (very lean) .. 0 (average) .. 1 (heavy), from BMI */
  mass: number;
  frame: Frame;
}

export interface FitnessStats {
  level: number;
  level30: number | null;
  bodyweight: number | null;
  bodyweight30: number | null;
  /** toward goal (+), away (-), or 0 when there's no goal / no change */
  bodyweightTrend: -1 | 0 | 1;
  monthWorkouts: number;
  monthPrs: number;
  /** weeks in a row (this week counts once it's hit) that met the weekly target */
  weekStreak: number;
  bestWeekStreak: number;
  /** 0-100: last 28 days of workouts against the target */
  stamina: number;
  muscles: MuscleState[];
  lifts: LiftSummary[];
  now: Character;
  start: Character | null;
}

/** BMI-based body mass: 21.5 is average (0), 16 is -1, 33 is +1. */
export function massOf(bw: number | null, heightIn: number | null): number {
  if (!bw || !heightIn) return 0;
  const bmi = (703 * bw) / (heightIn * heightIn);
  return bmi >= 21.5 ? Math.min(1, (bmi - 21.5) / 11.5) : Math.max(-1, (bmi - 21.5) / 5.5);
}

/** Level for an XP total: level L needs levelCurve x L^2. Capped at 100. */
export const levelOf = (xp: number) => Math.min(100, Math.floor(Math.sqrt(xp / FITNESS_RULES.levelCurve)));
export const xpFor = (level: number) => FITNESS_RULES.levelCurve * level * level;

/**
 * XP per muscle, per exercise. Every working set is a ticket: a full-effort set is worth setXp to the
 * muscle it trains and half that to the muscles it also works. Effort is the set's estimated max
 * against your best on that lift so far, so lifting heavier than before earns full credit and warm-ups
 * still count for something. A new best on a lift adds prXp.
 */
export function muscleXp(workouts: Workout[], weighIns: WeighIn[]): Map<Muscle, Map<string, number>> {
  const R = FITNESS_RULES;
  const out = new Map<Muscle, Map<string, number>>(MUSCLES.map((m) => [m, new Map()]));
  const give = (m: Muscle, id: string, xp: number) => out.get(m)!.set(id, (out.get(m)!.get(id) ?? 0) + xp);
  const best = new Map<string, number>();
  const sorted = [...workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  for (const w of sorted) {
    const bw = bodyweightOn(weighIns, w.date) ?? 0;
    for (const e of w.exercises) {
      const info = exerciseInfo(e.exercise, e.muscle);
      const before = best.get(e.exercise);
      const strength = (s: WorkoutSet) => {
        const load = setLoad(info.def, s, bw);
        return s.reps <= R.maxRepsForMax ? e1rm(load, s.reps) : load;
      };
      const top = Math.max(before ?? 0, ...e.sets.map(strength));
      let xp = 0;
      for (const s of e.sets) xp += R.setXp * (top > 0 ? Math.max(R.minEffort, strength(s) / top) : 1);
      if (before != null && top > before + 1e-9) xp += R.prXp;
      best.set(e.exercise, top);
      give(info.muscle, e.exercise, xp);
      for (const m of info.def?.also ?? []) give(m, e.exercise, xp * R.alsoShare);
    }
  }
  return out;
}

/** Muscle levels and states as of a date. */
export function musclesOn(
  workouts: Workout[],
  weighIns: WeighIn[],
  _profile: FitnessProfile,
  today: string,
): MuscleState[] {
  const done = workouts.filter((w) => w.date <= today);
  const ids = new Set(done.flatMap((w) => w.exercises.map((e) => e.exercise)));
  const histories = new Map([...ids].map((id) => [id, liftHistory(done, id, weighIns)]));
  const xpBy = muscleXp(done, weighIns);
  return MUSCLES.map((m) => {
    const byLift = xpBy.get(m)!;
    const xp = Math.round([...byLift.values()].reduce((a, b) => a + b, 0));
    const scored = SCORED.includes(m);
    const level = scored ? levelOf(xp) : null;
    const src = [...byLift].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    let fresh = false;
    for (const [id, pts] of histories) {
      const info = exerciseInfo(id, done.flatMap((w) => w.exercises).find((e) => e.exercise === id)?.muscle);
      if (info.muscle !== m) continue;
      if (pts.some((p) => p.pr && p.date > addDays(today, -FITNESS_RULES.freshPr) && pts[0] !== p))
        fresh = true;
    }
    let last: string | null = null;
    let weekSets = 0;
    for (const w of done)
      for (const e of w.exercises) {
        if (exerciseInfo(e.exercise, e.muscle).muscle !== m) continue;
        if (!last || w.date > last) last = w.date;
        if (w.date > addDays(today, -7)) weekSets += e.sets.length;
      }
    return {
      muscle: m,
      level,
      xp,
      toNext: level == null || level >= 100 ? 0 : Math.ceil(xpFor(level + 1) - xp),
      from: src,
      lastTrained: last,
      fresh,
      cold: !!last && last <= addDays(today, -FITNESS_RULES.coldAfter),
      weekSets,
    };
  });
}

const overall = (ms: MuscleState[]) =>
  Math.round(ms.filter((m) => m.level != null).reduce((s, m) => s + m.level!, 0) / SCORED.length);

function character(ms: MuscleState[], bw: number | null, p: FitnessProfile): Character {
  const muscle = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const s of ms) muscle[s.muscle] = s.level == null ? Math.min(1, s.weekSets / 12) : s.level / 100;
  // strong people carry more weight as muscle: take that share out of BMI before it shows as body mass
  const strength = SCORED.reduce((t, m) => t + muscle[m], 0) / SCORED.length;
  const mass = Math.max(-1, Math.min(1, massOf(bw, p.height) - strength * 0.6));
  return { muscle, mass, frame: p.frame };
}

/** Did the week starting `ws` meet the target? */
const weekCount = (workouts: Workout[], ws: string) => {
  const end = addDays(ws, 6);
  return new Set(workouts.filter((w) => w.date >= ws && w.date <= end).map((w) => w.date)).size;
};

export function fitnessStats(
  workouts: Workout[],
  weighIns: WeighIn[],
  profile: FitnessProfile,
  today: string,
): FitnessStats {
  const done = workouts.filter((w) => w.date <= today);
  const muscles = musclesOn(done, weighIns, profile, today);
  const level = overall(muscles);
  const ago = addDays(today, -30);
  const hadThen = done.some((w) => w.date <= ago);
  const level30 = hadThen ? overall(musclesOn(done, weighIns, profile, ago)) : null;

  const bodyweight = bodyweightOn(weighIns, today);
  const olderW = weighIns.filter((w) => w.date <= ago);
  const bodyweight30 = olderW.length ? bodyweightOn(olderW, ago) : null;
  let bodyweightTrend: -1 | 0 | 1 = 0;
  if (
    profile.goalWeight != null &&
    bodyweight != null &&
    bodyweight30 != null &&
    bodyweight !== bodyweight30
  ) {
    const closer = Math.abs(profile.goalWeight - bodyweight) < Math.abs(profile.goalWeight - bodyweight30);
    bodyweightTrend = closer ? 1 : -1;
  }

  const month = today.slice(0, 7);
  const monthW = done.filter((w) => w.date.startsWith(month));
  const ids = new Set(done.flatMap((w) => w.exercises.map((e) => e.exercise)));
  const lifts: LiftSummary[] = [];
  let monthPrs = 0;
  for (const id of ids) {
    const pts = liftHistory(done, id, weighIns);
    if (!pts.length) continue;
    // a first-ever session isn't a PR worth celebrating
    monthPrs += pts.filter((p, i) => i > 0 && p.pr && p.date.startsWith(month)).length;
    const best = pts.reduce((a, b) => (b.max > a.max ? b : a));
    const last = pts[pts.length - 1]!;
    const then = pts.filter((p) => p.date <= ago);
    const muscle = done.flatMap((w) => w.exercises).find((e) => e.exercise === id)?.muscle;
    const info = exerciseInfo(id, muscle);
    const score = liftScore(info.def, best.max, bodyweight ?? 0, profile.frame);
    lifts.push({
      exercise: id,
      name: info.name,
      muscle: info.muscle,
      best,
      last,
      change30: then.length ? Math.max(...pts.map((p) => p.max)) - Math.max(...then.map((p) => p.max)) : null,
      score: score == null ? null : Math.round(score),
      rank: rankOf(score),
      sessions: pts.length,
      points: pts,
    });
  }
  lifts.sort((a, b) => b.last.date.localeCompare(a.last.date) || b.sessions - a.sessions);

  // week streak: count back from last week; this week joins once it's met
  const thisWeek = weekStart(today);
  const target = Math.max(1, profile.weeklyTarget);
  const met = (ws: string) => weekCount(done, ws) >= target;
  let weekStreak = met(thisWeek) ? 1 : 0;
  for (let ws = addDays(thisWeek, -7); met(ws); ws = addDays(ws, -7)) weekStreak++;
  let bestWeekStreak = weekStreak;
  const first = done.reduce<string | null>((a, w) => (!a || w.date < a ? w.date : a), null);
  if (first) {
    let run = 0;
    for (let ws = weekStart(first); ws <= thisWeek; ws = addDays(ws, 7)) {
      run = met(ws) ? run + 1 : 0;
      bestWeekStreak = Math.max(bestWeekStreak, run);
    }
  }

  const days28 = new Set(done.filter((w) => w.date > addDays(today, -28)).map((w) => w.date)).size;
  const stamina = Math.min(100, Math.round((days28 / (target * 4)) * 100));

  // the character on your first week, to compare with now
  let start: Character | null = null;
  if (first && first <= addDays(today, -14)) {
    const firstWeek = addDays(first, 6);
    const msStart = musclesOn(done, weighIns, profile, firstWeek);
    start = character(msStart, bodyweightOn(weighIns, first), profile);
  }

  return {
    level,
    level30,
    bodyweight,
    bodyweight30,
    bodyweightTrend,
    monthWorkouts: new Set(monthW.map((w) => w.id)).size,
    monthPrs,
    weekStreak,
    bestWeekStreak,
    stamina,
    muscles,
    lifts,
    now: character(muscles, bodyweight, profile),
    start,
  };
}

/* ---------- checks ---------- */

/** What's wrong with a workout, in plain words, or null. */
export function workoutProblem(w: Pick<Workout, "name" | "minutes" | "notes" | "exercises">): string | null {
  const R = FITNESS_RULES;
  if (w.name.trim().length > R.maxName) return `Names can be up to ${R.maxName} characters.`;
  if (w.notes.length > R.maxNotes) return `Notes can be up to ${R.maxNotes} characters.`;
  if (!Number.isFinite(w.minutes) || w.minutes < 0 || w.minutes > R.maxMinutes)
    return `Minutes go from 0 to ${R.maxMinutes}.`;
  if (!w.exercises.length) return "Add at least one exercise.";
  if (w.exercises.length > R.maxExercises) return `Up to ${R.maxExercises} exercises a workout.`;
  for (const e of w.exercises) {
    const { name } = exerciseInfo(e.exercise, e.muscle);
    if (!e.exercise.startsWith("c:") && !BY_ID.has(e.exercise)) return "Unknown exercise.";
    if (e.exercise.startsWith("c:") && e.exercise.length < 3) return "Name the exercise.";
    if (!e.sets.length) return `${name} needs at least one set.`;
    if (e.sets.length > R.maxSetsPerExercise) return `Up to ${R.maxSetsPerExercise} sets an exercise.`;
    for (const s of e.sets) {
      if (!Number.isInteger(s.reps) || s.reps < 1 || s.reps > R.maxReps)
        return `${name}: reps go from 1 to ${R.maxReps}.`;
      if (!Number.isFinite(s.weight) || s.weight < 0 || s.weight > R.maxWeight)
        return `${name}: that weight looks off.`;
    }
  }
  return null;
}

export function bodyweightProblem(lb: number): string | null {
  if (!Number.isFinite(lb) || lb < FITNESS_RULES.minBodyweight || lb > FITNESS_RULES.maxBodyweight)
    return "That bodyweight looks off.";
  return null;
}

/** A name from what was trained: "Chest + Arms", "Legs". */
export function autoName(exercises: WorkoutExercise[]): string {
  const counts = new Map<Muscle, number>();
  for (const e of exercises) {
    const m = exerciseInfo(e.exercise, e.muscle).muscle;
    counts.set(m, (counts.get(m) ?? 0) + e.sets.length);
  }
  const top = [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([m]) => MUSCLE_NAMES[m]);
  return top.join(" + ") || "Workout";
}

/** Total weight moved (lb x reps), bodyweight moves counted at their added weight only. */
export const volume = (w: Workout) =>
  w.exercises.reduce((s, e) => s + e.sets.reduce((t, x) => t + x.weight * x.reps, 0), 0);

/* ---------- next goals ---------- */

const MAIN_LIFT: Record<Muscle, string | null> = {
  chest: "bench",
  back: "deadlift",
  legs: "squat",
  shoulders: "ohp",
  arms: "curl",
  core: null,
};

export interface NextGoal {
  muscle: Muscle;
  exercise: string;
  name: string;
  /** the rank this gets you */
  rank: Rank;
  /** working weight for `reps` that reaches it (lb, rounded up to 5; added weight for bodyweight moves) */
  weight: number;
  reps: number;
  /** how far your best is from it, 0-1 */
  gap: number;
}

/**
 * What to lift next: for each muscle, the set of 5 that takes its lift to the next rank.
 * Closest first, so the top one is the nearest level-up.
 */
export function nextGoals(
  s: Pick<FitnessStats, "muscles" | "lifts" | "bodyweight">,
  frame: Frame,
  reps = 5,
): NextGoal[] {
  const bw = s.bodyweight;
  if (!bw) return [];
  const out: NextGoal[] = [];
  for (const m of s.muscles) {
    if (m.level == null) continue;
    // goals are about strength: the muscle's best-scored lift, else its main lift
    const top = s.lifts
      .filter((l) => l.muscle === m.muscle && l.score != null)
      .sort((a, b) => b.score! - a.score!)[0];
    const strength = top?.score ?? 0;
    if (strength >= 95) continue;
    const id = top?.exercise ?? MAIN_LIFT[m.muscle];
    const def = id ? BY_ID.get(id) : undefined;
    if (!def?.std) continue;
    const marks = [20, 45, 70, 95];
    const i = marks.findIndex((x) => x > strength);
    const ratio = def.std[frame][i]!;
    const load = ratio * bw;
    const best = s.lifts.find((l) => l.exercise === def.id)?.best.max ?? 0;
    let w = load / (1 + reps / 30) - (def.bodyweight ? bw : 0);
    w = Math.max(0, Math.ceil(w / 5) * 5);
    out.push({
      muscle: m.muscle,
      exercise: def.id,
      name: def.name,
      rank: RANKS[i + 1]!,
      weight: w,
      reps,
      gap: Math.max(0, 1 - best / load),
    });
  }
  return out.sort((a, b) => a.gap - b.gap);
}

/* ---------- progress: the big three and your body goal ---------- */

/** The lifts the Progress chart is built around. */
export const BIG_THREE = ["squat", "bench", "deadlift"] as const;

/** Your heaviest set in one session: the real weight and reps you logged, never an estimate. */
export interface TopSet {
  date: string;
  workoutId: number;
  /** lb on the bar (added weight for bodyweight moves) */
  weight: number;
  reps: number;
  /** how many sets you did at exactly this weight and reps that day */
  sets: number;
  /** "weight": heavier than ever; "reps": your heaviest weight, for more reps. Never on the first session. */
  pr: "weight" | "reps" | null;
}

export interface LiftProgress {
  exercise: string;
  name: string;
  /** one per session, oldest first */
  sessions: TopSet[];
  /** your heaviest set ever (most reps breaks a tie) */
  best: TopSet | null;
  first: TopSet | null;
  last: TopSet | null;
  /** best weight minus first session's top weight (lb); null under two sessions */
  gain: number | null;
}

const heavier = (a: { weight: number; reps: number }, b: { weight: number; reps: number }) =>
  a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps);

/**
 * One point per session for a lift: the heaviest weight you lifted, with its reps.
 * Ties on weight go to the set with more reps. A PR is a heavier weight than ever,
 * or your heaviest weight for more reps than before.
 */
export function liftProgress(workouts: Workout[], exercise: string): LiftProgress {
  const sorted = [...workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const sessions: TopSet[] = [];
  let best: TopSet | null = null;
  for (const w of sorted) {
    const sets = w.exercises.filter((e) => e.exercise === exercise).flatMap((e) => e.sets);
    const real = sets.filter((s) => s.reps > 0);
    if (!real.length) continue;
    let top = real[0]!;
    for (const s of real) if (heavier(s, top)) top = s;
    const n = real.filter((s) => s.weight === top.weight && s.reps === top.reps).length;
    let pr: TopSet["pr"] = null;
    if (best) {
      if (top.weight > best.weight) pr = "weight";
      else if (top.weight === best.weight && top.reps > best.reps) pr = "reps";
    }
    const point: TopSet = { date: w.date, workoutId: w.id, weight: top.weight, reps: top.reps, sets: n, pr };
    sessions.push(point);
    if (!best || heavier(point, best)) best = point;
  }
  const first = sessions[0] ?? null;
  return {
    exercise,
    name: exerciseInfo(exercise).name,
    sessions,
    best,
    first,
    last: sessions.at(-1) ?? null,
    gain: best && first && sessions.length > 1 ? best.weight - first.weight : null,
  };
}

/** Within this many lb of the target counts as holding it (maintain), or as reached. */
export const GOAL_BAND = 2;

export interface BodyGoal {
  kind: GoalKind;
  /** lb */
  target: number;
  /** your weight when the goal was set */
  start: WeighIn;
  /** your latest weigh-in */
  now: WeighIn;
  /** lb moved toward the target since the start (negative = moved away) */
  done: number;
  /** lb from start to target (0 for maintain) */
  total: number;
  /** lb still to go (0 once reached); for maintain, lb outside the band */
  left: number;
  /** 0-1 share of the way there (maintain: 1 in the band, else 0) */
  share: number;
  reached: boolean;
  /** weight change over the last 30 days (lb), null without a weigh-in 30+ days back */
  change30: number | null;
}

/** Lose, gain or maintain, from the target and your weight when it was set. */
export function goalKindFor(target: number, start: number): GoalKind {
  if (target < start - GOAL_BAND / 2) return "lose";
  if (target > start + GOAL_BAND / 2) return "gain";
  return "maintain";
}

/** A message when a goal doesn't fit your weight, else null. */
export function goalProblem(kind: GoalKind, target: number, bw: number | null): string | null {
  if (
    !Number.isFinite(target) ||
    target < FITNESS_RULES.minBodyweight ||
    target > FITNESS_RULES.maxBodyweight
  )
    return "That goal weight looks off.";
  if (bw == null) return "Log your weight first.";
  if (kind === "lose" && target >= bw) return "To lose, pick a weight under what you weigh now.";
  if (kind === "gain" && target <= bw) return "To gain, pick a weight over what you weigh now.";
  return null;
}

/** Progress toward your body goal, all from real weigh-ins. Null without a goal or a weigh-in. */
export function bodyGoal(p: FitnessProfile, weighIns: WeighIn[], today: string): BodyGoal | null {
  if (p.goalWeight == null || !weighIns.length) return null;
  const sorted = [...weighIns].filter((w) => w.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return null;
  const since = p.goalSince ?? sorted[0]!.date;
  // your weight the day the goal was set: the last weigh-in on or before it, else the first after
  const start = [...sorted].reverse().find((w) => w.date <= since) ?? sorted.find((w) => w.date >= since)!;
  const now = sorted.at(-1)!;
  const target = p.goalWeight;
  const kind = p.goalKind ?? goalKindFor(target, start.weight);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const ago = addDays(today, -30);
  const then = [...sorted].reverse().find((w) => w.date <= ago);
  const change30 = then ? r1(now.weight - then.weight) : null;
  if (kind === "maintain") {
    const off = Math.max(0, Math.abs(now.weight - target) - GOAL_BAND);
    return {
      kind,
      target,
      start,
      now,
      done: 0,
      total: 0,
      left: r1(off),
      share: off === 0 ? 1 : 0,
      reached: off === 0,
      change30,
    };
  }
  const dir = kind === "lose" ? -1 : 1;
  const total = Math.max(0, dir * (target - start.weight));
  const done = dir * (now.weight - start.weight);
  const left = Math.max(0, dir * (target - now.weight));
  return {
    kind,
    target,
    start,
    now,
    done: r1(done),
    total: r1(total),
    left: r1(left),
    share: total > 0 ? Math.min(1, Math.max(0, done / total)) : left === 0 ? 1 : 0,
    reached: left === 0,
    change30,
  };
}
