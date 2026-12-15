/**
 * The weekly journey log. Each week (Monday to Sunday, the same weeks as the Record) can hold one
 * report: Siddh's own words, word for word, plus Claude's short summary (title, themes, what shipped,
 * what's still open). Claude writes the summary in chat when Siddh sends the report; no AI runs here.
 *
 * A report never decides a win or a loss. The week's record and work hours shown beside it come from
 * the Record (rules.ts, stats.ts) and are only read here.
 */
import { addDays, dateOf, isDateKey, weekStart } from "./dates.js";
import { totals } from "./rules.js";
import { dayViews, weekRecord } from "./stats.js";
import type { WeekRecap } from "./recap.js";
import type { DayLog, DayResult } from "./types.js";

export const JOURNEY_RULES = {
  maxTitle: 60,
  maxSummary: 1000,
  maxRaw: 20000,
  maxThemes: 8,
  maxTheme: 30,
  maxShipped: 20,
  maxOpen: 20,
  maxItem: 120,
  /** the work goal for a full week: 4 hours a day */
  weekHoursGoal: 28,
  /** work hours needed on each day that counts */
  dayHoursGoal: 4,
} as const;

export interface JourneyItem {
  id?: number;
  text: string;
  done: boolean;
  doneAt: string | null;
}

/** One week's report, as saved. */
export interface JourneyReport {
  /** the week's Monday, YYYY-MM-DD */
  week: string;
  title: string;
  /** Claude's short summary of the report, a few sentences */
  summary: string;
  /** what Siddh sent, word for word */
  raw: string;
  themes: string[];
  shipped: string[];
  open: JourneyItem[];
  createdAt: string;
  updatedAt: string;
}

/** What Claude sends to save a week. Open items are plain text; done marks are kept by the store. */
export interface JourneyInput {
  title: string;
  summary: string;
  raw: string;
  themes: string[];
  shipped: string[];
  open: string[];
}

/** A week's results from the Record. Read-only here. */
export interface WeekEffort {
  wins: number;
  losses: number;
  rest: number;
  workHours: number;
  /** 4 hours for each day that counts: on or after the start, and not a rest day */
  hoursGoal: number;
}

export interface JourneyWeek {
  week: string;
  /** Week 1 is the week the journey started in */
  no: number;
  /** "Dec · Week 1": the month of the week's Monday and which Monday of that month it is */
  label: string;
  /** the week's Sunday */
  end: string;
  /** true while the week is still going */
  current: boolean;
  /** each day's result, Monday to Sunday */
  days: DayResult[];
  effort: WeekEffort;
  /** the Sunday-night recap (title, summary, worked on, shipped) */
  recap: WeekRecap | null;
  /** an older report Siddh sent by hand; kept, not shown as the week's summary */
  report: JourneyReport | null;
}

/** True when the key is a real date and a Monday. */
export const isWeekKey = (key: string): boolean => isDateKey(key) && weekStart(key) === key;

/** Week number, counted from the week the journey started in (that week is 1). */
export const weekNo = (week: string, start: string): number =>
  Math.round((dateOf(week).getTime() - dateOf(weekStart(start)).getTime()) / (7 * 864e5)) + 1;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec · Week 1" for the first Monday in December. Weeks belong to the month their Monday is in. */
export function weekLabel(week: string): string {
  const d = dateOf(week);
  return `${MONTHS[d.getMonth()]} · Week ${Math.ceil(d.getDate() / 7)}`;
}

/** "Dec 21 – 27", or "Dec 28 – Jan 3" when the week runs into the next month. */
export function weekRange(week: string): string {
  const a = dateOf(week);
  const b = dateOf(addDays(week, 6));
  const m = (d: Date) => MONTHS[d.getMonth()];
  return a.getMonth() === b.getMonth()
    ? `${m(a)} ${a.getDate()} – ${b.getDate()}`
    : `${m(a)} ${a.getDate()} – ${m(b)} ${b.getDate()}`;
}

/** Which weeks can hold a report: from the first week of the journey up to this week. */
export function weekProblem(week: string, start: string, today: string): string | null {
  if (!isWeekKey(week)) return "Weeks start on a Monday. Use that day's date.";
  if (week < weekStart(start)) return "That week is before your journey started.";
  if (week > weekStart(today)) return "That week hasn't started yet.";
  return null;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const tooLong = (list: string[], max: number) => list.some((s) => clean(s).length > max);

/** Why a report can't be saved, in plain words, or null when it's fine. */
export function journeyProblem(input: JourneyInput): string | null {
  const R = JOURNEY_RULES;
  if (!clean(input.title)) return "A week needs a title.";
  if (clean(input.title).length > R.maxTitle) return `Titles can be up to ${R.maxTitle} characters.`;
  if (!input.summary.trim()) return "Add a short summary.";
  if (input.summary.trim().length > R.maxSummary) return `Summaries can be up to ${R.maxSummary} characters.`;
  if (!input.raw.trim()) return "Add the report's words.";
  if (input.raw.length > R.maxRaw) return `Reports can be up to ${R.maxRaw} characters.`;
  if (input.themes.length > R.maxThemes) return `Up to ${R.maxThemes} themes a week.`;
  if (tooLong(input.themes, R.maxTheme)) return `Themes can be up to ${R.maxTheme} characters.`;
  if (input.shipped.length > R.maxShipped) return `Up to ${R.maxShipped} shipped items a week.`;
  if (input.open.length > R.maxOpen) return `Up to ${R.maxOpen} open items a week.`;
  if (tooLong([...input.shipped, ...input.open], R.maxItem))
    return `Items can be up to ${R.maxItem} characters.`;
  return null;
}

const dedupe = (list: string[]) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of list.map(clean)) {
    const k = s.toLowerCase();
    if (!s || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
};

/** Trim spaces, drop empty and repeated lines. The raw words are kept exactly as sent. */
export function cleanJourney(input: JourneyInput): JourneyInput {
  return {
    title: clean(input.title),
    summary: input.summary.trim(),
    raw: input.raw,
    themes: dedupe(input.themes),
    shipped: dedupe(input.shipped),
    open: dedupe(input.open),
  };
}

/**
 * New open items for a resent report. An item that comes back (same words, any case) keeps its done
 * mark, so sending a corrected report never un-ticks what's finished.
 */
export function mergeOpen(old: readonly JourneyItem[], next: readonly string[]): JourneyItem[] {
  const prev = new Map(old.map((i) => [clean(i.text).toLowerCase(), i]));
  return next.map((text) => {
    const was = prev.get(clean(text).toLowerCase());
    return { text, done: was?.done ?? false, doneAt: was?.doneAt ?? null };
  });
}

/** A week's record and work hours, straight from the Record. */
export function weekEffort(
  logs: Map<string, DayLog>,
  start: string,
  today: string,
  week: string,
): WeekEffort {
  const end = addDays(week, 6);
  const views = dayViews(logs, start, today, week, end);
  const r = weekRecord(views, week);
  let rest = 0;
  let hours = 0;
  let counted = 0;
  for (const v of views) {
    if (v.result === "rest") rest++;
    else if (v.result !== "before") counted++;
    if (v.log && !v.log.rest) hours += totals(v.log.entries).workHours;
  }
  return {
    wins: r.wins,
    losses: r.losses,
    rest,
    workHours: Math.round(hours * 100) / 100,
    hoursGoal: counted * JOURNEY_RULES.dayHoursGoal,
  };
}

/**
 * Every week of the journey, newest first, with or without a report. Weeks with no report stay in the
 * list so a missed week shows as a gap, not as nothing.
 */
export function journeyWeeks(
  logs: Map<string, DayLog>,
  reports: readonly JourneyReport[],
  start: string,
  today: string,
  recaps: readonly WeekRecap[] = [],
): JourneyWeek[] {
  const first = weekStart(start);
  const last = weekStart(today);
  if (first > last) return [];
  const byWeek = new Map(reports.map((r) => [r.week, r]));
  const recapOf = new Map(recaps.map((r) => [r.week, r]));
  const out: JourneyWeek[] = [];
  for (let w = last; w >= first; w = addDays(w, -7)) {
    out.push({
      week: w,
      no: weekNo(w, start),
      label: weekLabel(w),
      end: addDays(w, 6),
      current: w === last,
      days: dayViews(logs, start, today, w, addDays(w, 6)).map((v) => v.result),
      effort: weekEffort(logs, start, today, w),
      recap: recapOf.get(w) ?? null,
      report: byWeek.get(w) ?? null,
    });
  }
  return out;
}

export interface OpenItem extends JourneyItem {
  week: string;
  no: number;
  label: string;
}

/** Everything still open across all weeks, oldest week first (the longest-waiting comes first). */
export function openItems(reports: readonly JourneyReport[], start: string): OpenItem[] {
  return [...reports]
    .sort((a, b) => a.week.localeCompare(b.week))
    .flatMap((r) =>
      r.open
        .filter((i) => !i.done)
        .map((i) => ({ ...i, week: r.week, no: weekNo(r.week, start), label: weekLabel(r.week) })),
    );
}

/** Shipped items across all recaps. */
export const shippedCount = (reports: readonly { shipped: readonly string[] }[]): number =>
  reports.reduce((n, r) => n + r.shipped.length, 0);
