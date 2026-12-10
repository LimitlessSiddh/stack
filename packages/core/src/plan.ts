/**
 * The daily plan: a list of time blocks from 9 AM to 2 AM, with lunch and dinner always blocked.
 * Siddh sends Claude a to-do list; Claude turns it into blocks and saves them. Pure functions, no I/O.
 *
 * A plan never decides a win or a loss. It only says whether the plan, if done, would cover all
 * three pillars. Results still come from the log (rules.ts).
 */
import { RULES } from "./rules.js";

/** Minutes are counted from the plan day's midnight, so 2 AM the next morning is 26 * 60. */
export const PLAN_RULES = {
  /** 9 AM */
  dayStart: 9 * 60,
  /** 2 AM the next morning */
  dayEnd: 26 * 60,
  /** blocks start and end on 5-minute marks */
  step: 5,
  minMinutes: 5,
  maxBlocks: 40,
  maxTitle: 80,
  maxDump: 4000,
  /** Top 3 */
  maxPriority: 3,
  /** how many days ahead a plan can be made */
  daysAhead: 14,
} as const;

/** Always blocked, every day. */
export const MEALS = [
  { start: 13 * 60, end: 13 * 60 + 30, title: "Lunch" },
  { start: 19 * 60 + 45, end: 20 * 60 + 30, title: "Dinner" },
] as const;

/** work, workout and gratitude count toward the pillars; task is anything else; free is open time */
export const PLAN_KINDS = ["work", "ex", "grat", "task", "free"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];

export interface PlanBlock {
  id?: number;
  start: number;
  end: number;
  title: string;
  kind: PlanKind;
  /** 1, 2 or 3 for the day's Top 3 */
  priority: number | null;
  done: boolean;
}

/** A block as the page shows it: the plan's own blocks plus the meals. */
export interface PlanItem extends Omit<PlanBlock, "kind"> {
  kind: PlanKind | "meal";
}

export interface Plan {
  date: string;
  /** what Siddh sent, word for word */
  dump: string;
  blocks: PlanBlock[];
  updatedAt: string;
}

const clock = (m: number) => {
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${h % 12 === 0 ? 12 : h % 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};
export { clock as planClock };

/** Why a plan can't be saved, in plain words, or null when it's fine. */
export function planProblem(blocks: readonly Omit<PlanBlock, "id" | "done">[]): string | null {
  const R = PLAN_RULES;
  if (blocks.length > R.maxBlocks) return `A day can hold up to ${R.maxBlocks} blocks.`;
  for (const b of blocks) {
    const name = b.title.trim() || "A block";
    if (!b.title.trim()) return "Every block needs a title.";
    if (b.title.trim().length > R.maxTitle) return `Titles can be up to ${R.maxTitle} characters.`;
    if (!Number.isInteger(b.start) || !Number.isInteger(b.end) || b.start % R.step || b.end % R.step)
      return `${name}: times go in ${R.step}-minute steps.`;
    if (b.start < R.dayStart || b.end > R.dayEnd) return `${name}: the day runs 9 AM to 2 AM.`;
    if (b.end - b.start < R.minMinutes) return `${name} needs to end after it starts.`;
    const meal = MEALS.find((m) => b.start < m.end && m.start < b.end);
    if (meal)
      return `${name} runs into ${meal.title.toLowerCase()} (${clock(meal.start)} to ${clock(meal.end)}).`;
    if (
      b.priority !== null &&
      (!Number.isInteger(b.priority) || b.priority < 1 || b.priority > R.maxPriority)
    )
      return "Priorities are 1, 2 or 3.";
  }
  const sorted = [...blocks].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i]!.start < sorted[i - 1]!.end)
      return `${sorted[i - 1]!.title.trim()} and ${sorted[i]!.title.trim()} overlap.`;
  const ps = blocks.map((b) => b.priority).filter((p) => p !== null);
  if (new Set(ps).size !== ps.length) return "Each priority (1, 2, 3) can be used once.";
  return null;
}

/** The plan's blocks plus lunch and dinner, in time order. */
export function planItems(blocks: readonly PlanBlock[]): PlanItem[] {
  const meals: PlanItem[] = MEALS.map((m) => ({ ...m, kind: "meal", priority: null, done: false }));
  return [...blocks, ...meals].sort((a, b) => a.start - b.start);
}

/**
 * Where `now` sits on the plan for `date`, in plan minutes. Before 4 AM it is still the day before,
 * so 1 AM on the 11th is minute 1500 of the 10th. Days before or after give -Infinity / Infinity.
 */
export function planMinute(now: Date, date: string, cutoffHour: number = RULES.cutoffHour): number {
  const [y, m, d] = date.split("-").map(Number);
  const midnight = new Date(y!, m! - 1, d!).getTime();
  const next = new Date(y!, m! - 1, d! + 1, cutoffHour).getTime();
  const t = now.getTime();
  if (t < midnight) return -Infinity;
  if (t >= next) return Infinity;
  // count wall-clock minutes so a daylight-saving night doesn't shift the plan
  const days = now.getDate() === d ? 0 : 1;
  return days * 1440 + now.getHours() * 60 + now.getMinutes();
}

export interface PlanFocus {
  /** the block to work on: the one under way, or the next one not done */
  current: PlanItem | null;
  /** started already (false means "up next") */
  live: boolean;
  /** minutes left when live, minutes until it starts when not */
  minutes: number;
  /** 0-100 through the current block */
  pct: number;
  /** the block after it */
  next: PlanItem | null;
}

const counts = (b: PlanItem) => b.kind !== "free";

/**
 * What to do now. Meals count (it's lunch, go eat). Free time and finished blocks are skipped,
 * so marking a block done moves you to the next one.
 */
export function planFocus(items: readonly PlanItem[], minute: number): PlanFocus {
  const open = items.filter((b) => counts(b) && !b.done && b.end > minute);
  const current = open[0] ?? null;
  if (!current) return { current: null, live: false, minutes: 0, pct: 0, next: null };
  const live = current.start <= minute;
  const next = open[1] ?? null;
  return {
    current,
    live,
    minutes: live ? current.end - minute : current.start - minute,
    pct: live ? Math.round(((minute - current.start) / (current.end - current.start)) * 100) : 0,
    next,
  };
}

export interface PlanTotals {
  /** planned minutes per pillar */
  workMinutes: number;
  exMinutes: number;
  gratBlocks: number;
  /** done so far */
  workDone: number;
  exDone: number;
  gratDone: number;
  /** blocks you can tick off (not meals, not free time) */
  blocks: number;
  doneBlocks: number;
  /** done, the plan would cover all three pillars (a preview, never a result) */
  coversPillars: boolean;
}

export function planTotals(items: readonly PlanItem[]): PlanTotals {
  const t: PlanTotals = {
    workMinutes: 0,
    exMinutes: 0,
    gratBlocks: 0,
    workDone: 0,
    exDone: 0,
    gratDone: 0,
    blocks: 0,
    doneBlocks: 0,
    coversPillars: false,
  };
  for (const b of items) {
    const len = b.end - b.start;
    if (b.kind === "work") {
      t.workMinutes += len;
      if (b.done) t.workDone += len;
    } else if (b.kind === "ex") {
      t.exMinutes += len;
      if (b.done) t.exDone += len;
    } else if (b.kind === "grat") {
      t.gratBlocks++;
      if (b.done) t.gratDone++;
    }
    if (b.kind !== "meal" && b.kind !== "free") {
      t.blocks++;
      if (b.done) t.doneBlocks++;
    }
  }
  t.coversPillars =
    t.workMinutes >= RULES.workHours * 60 &&
    t.exMinutes >= RULES.exerciseMinutes &&
    t.gratBlocks >= RULES.gratitudeCount;
  return t;
}

/** Top 3, in order. */
export const planTop = (blocks: readonly PlanBlock[]) =>
  blocks.filter((b) => b.priority !== null).sort((a, b) => a.priority! - b.priority!);
