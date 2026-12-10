/**
 * Focus: a stat on the Health page that levels up once for every day you hit the work pillar
 * (4+ hours, entries add up). Pure functions, no I/O.
 */
import { addDays } from "./dates.js";
import { RULES, totals } from "./rules.js";
import type { DayLog } from "./types.js";

export const FOCUS_RULES = {
  /** one level per focus day, capped like every other stat */
  maxLevel: 100,
} as const;

export interface FocusState {
  /** 0-100: one per focus day */
  level: number;
  /** focus days so far (not capped) */
  days: number;
  /** work hours logged today */
  todayHours: number;
  /** today already levelled up */
  today: boolean;
  /** focus days in a row, ending today (or yesterday while today is still open) */
  streak: number;
  /** the last focus day */
  last: string | null;
}

/** A day with 4+ hours of work that isn't a rest day. */
export const isFocusDay = (log: DayLog) => !log.rest && totals(log.entries).workHours >= RULES.workHours;

/**
 * Focus as of `today`. Only days from `start` (your first day) up to today count.
 */
export function focusStats(logs: Iterable<DayLog>, start: string, today: string): FocusState {
  const hit = new Set<string>();
  let todayHours = 0;
  for (const l of logs) {
    if (l.date < start || l.date > today) continue;
    if (l.date === today) todayHours = totals(l.entries).workHours;
    if (isFocusDay(l)) hit.add(l.date);
  }
  const days = hit.size;
  let streak = 0;
  for (let d = hit.has(today) ? today : addDays(today, -1); hit.has(d); d = addDays(d, -1)) streak++;
  const last = [...hit].sort().pop() ?? null;
  return {
    level: Math.min(FOCUS_RULES.maxLevel, days),
    days,
    todayHours,
    today: hit.has(today),
    streak,
    last,
  };
}
