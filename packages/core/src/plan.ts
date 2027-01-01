/**
 * The daily plan: a list of time blocks from 9 AM to 2 AM, with lunch and dinner always blocked.
 * Siddh sends Claude a to-do list; Claude turns it into blocks and saves them. Pure functions, no I/O.
 *
 * A plan never decides a win or a loss. It only says whether the plan, if done, would cover every
 * win that day needs. Results still come from the log (rules.ts).
 */
import { RULES, pillarsOn } from "./rules.js";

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

/** work, ex, ment and grat count toward the daily wins; task is anything else; free is open time */
export const PLAN_KINDS = ["ex", "ment", "work", "grat", "task", "free"] as const;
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
  mentMinutes: number;
  gratBlocks: number;
  /** done so far */
  workDone: number;
  exDone: number;
  mentDone: number;
  gratDone: number;
  /** blocks you can tick off (not meals, not free time) */
  blocks: number;
  doneBlocks: number;
  /** done, the plan would cover every win the day needs (a preview, never a result) */
  coversPillars: boolean;
}

/** @param workoutOff a rest credit covers the day's workout, so the plan doesn't need one */
export function planTotals(items: readonly PlanItem[], date: string, workoutOff = false): PlanTotals {
  const t: PlanTotals = {
    workMinutes: 0,
    exMinutes: 0,
    mentMinutes: 0,
    gratBlocks: 0,
    workDone: 0,
    exDone: 0,
    mentDone: 0,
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
    } else if (b.kind === "ment") {
      t.mentMinutes += len;
      if (b.done) t.mentDone += len;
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
    (workoutOff || t.exMinutes >= RULES.exerciseMinutes) &&
    (!pillarsOn(date).includes("ment") || t.mentMinutes >= RULES.mentalMinutes) &&
    t.gratBlocks >= RULES.gratitudeCount;
  return t;
}

/** Top 3, in order. */
export const planTop = (blocks: readonly PlanBlock[]) =>
  blocks.filter((b) => b.priority !== null).sort((a, b) => a.priority! - b.priority!);

/* ---------- editing by hand ---------- */

/** A block without its id or done mark: what you type when you add one. */
export type BlockDraft = Omit<PlanBlock, "id" | "done">;
/** What can change on a block. */
export type BlockPatch = Partial<Omit<PlanBlock, "id">>;

/** Round to the nearest 5-minute mark. */
export const snapMinute = (m: number) => Math.round(m / PLAN_RULES.step) * PLAN_RULES.step;

/**
 * Hand a Top 3 spot to one block. Whoever held it gives it up, so picking "1" on a new block just
 * works instead of failing with "each priority can be used once".
 */
function freePriority<T extends { id?: number; priority: number | null }>(
  blocks: readonly T[],
  priority: number | null,
  keep: number | undefined,
): T[] {
  if (priority === null) return [...blocks];
  return blocks.map((b) => (b.priority === priority && b.id !== keep ? { ...b, priority: null } : b));
}

/** The day with one more block. The new block has no id yet. */
export function withBlock(blocks: readonly PlanBlock[], draft: BlockDraft & { done?: boolean }): PlanBlock[] {
  const next: PlanBlock = { ...draft, title: draft.title.trim(), done: draft.done ?? false };
  return [...freePriority(blocks, draft.priority, undefined), next].sort((a, b) => a.start - b.start);
}

/** The day with one block changed. Unknown ids leave the day as it was. */
export function withEdit(blocks: readonly PlanBlock[], id: number, patch: BlockPatch): PlanBlock[] {
  const base = patch.priority !== undefined ? freePriority(blocks, patch.priority, id) : [...blocks];
  return base
    .map((b) => (b.id === id ? { ...b, ...patch, title: (patch.title ?? b.title).trim() } : b))
    .sort((a, b) => a.start - b.start);
}

export const withoutBlock = (blocks: readonly PlanBlock[], id: number): PlanBlock[] =>
  blocks.filter((b) => b.id !== id);

export interface Span {
  start: number;
  end: number;
}

/**
 * The open stretches of the day: 9 AM to 2 AM minus meals and blocks. `ignore` leaves one block out,
 * so a block being moved doesn't get in its own way.
 */
export function openSpans(blocks: readonly PlanBlock[], ignore?: number): Span[] {
  const taken = [
    ...MEALS.map((m) => ({ start: m.start, end: m.end })),
    ...blocks.filter((b) => b.id === undefined || b.id !== ignore),
  ].sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  let at: number = PLAN_RULES.dayStart;
  for (const t of taken) {
    if (t.start > at) out.push({ start: at, end: Math.min(t.start, PLAN_RULES.dayEnd) });
    at = Math.max(at, t.end);
  }
  if (at < PLAN_RULES.dayEnd) out.push({ start: at, end: PLAN_RULES.dayEnd });
  return out.filter((s) => s.end - s.start >= PLAN_RULES.minMinutes);
}

/**
 * Where a block of `length` minutes should land when you drop it at `want`: the free spot closest
 * to it. Dragging past a neighbour jumps over it instead of overlapping. Null when it fits nowhere.
 */
export function nearestFit(spans: readonly Span[], want: number, length: number): number | null {
  let best: number | null = null;
  for (const s of spans) {
    if (s.end - s.start < length) continue;
    const at = Math.min(Math.max(snapMinute(want), s.start), s.end - length);
    if (best === null || Math.abs(at - want) < Math.abs(best - want)) best = at;
  }
  return best;
}

/** The open stretch that holds minute `m`, if any. */
export const spanAt = (spans: readonly Span[], m: number): Span | undefined =>
  spans.find((s) => s.start <= m && m < s.end);

/**
 * The first open stretch of `length` minutes from `from` on (snapped up to 5 minutes), for "New
 * block". Falls back to the longest gap left, cut to fit, or null when the day is full.
 */
export function firstOpenSlot(blocks: readonly PlanBlock[], length: number, from: number): Span | null {
  const step = PLAN_RULES.step;
  const after = Math.max(PLAN_RULES.dayStart, Math.ceil(from / step) * step);
  const spans = openSpans(blocks)
    .map((s) => ({ start: Math.max(s.start, after), end: s.end }))
    .filter((s) => s.end - s.start >= PLAN_RULES.minMinutes);
  const fit = spans.find((s) => s.end - s.start >= length);
  if (fit) return { start: fit.start, end: fit.start + length };
  const big = [...spans].sort((a, b) => b.end - b.start - (a.end - a.start))[0];
  return big ?? null;
}
