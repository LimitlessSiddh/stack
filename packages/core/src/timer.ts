import { addDays } from "./dates.js";
import { RULES, locksAt, logicalToday } from "./rules.js";
import type { Entry } from "./types.js";

/**
 * The work timer: tap start, tap stop, and the time lands on the Work pillar by itself.
 * Only one runs at a time. It lives on the server, so a refresh or a restart never loses it.
 */
export interface RunningTimer {
  label: string;
  /** ISO time it started */
  startedAt: string;
}

export const TIMER_RULES = {
  /** a timer left running longer than this was forgotten; it stops here */
  maxHours: 12,
  labels: ["Tutoring", "Flow", "Stack", "Content"],
} as const;

export interface TimedChunk {
  date: string;
  minutes: number;
}

/**
 * Splits a stretch of work into the days it counts for. A day runs until its 4 AM lock, so
 * 11 PM to 1 AM is all one day, and 3 AM to 5 AM is one hour on each side of the lock.
 */
export function splitTimed(start: Date, end: Date): TimedChunk[] {
  const out: TimedChunk[] = [];
  let date = logicalToday(start);
  let from = start.getTime();
  const stop = end.getTime();
  while (from < stop) {
    const to = Math.min(stop, locksAt(date).getTime());
    const minutes = Math.round((to - from) / 60_000);
    if (minutes >= 1) out.push({ date, minutes });
    from = to;
    date = addDays(date, 1);
  }
  return out;
}

/** When a timer really ends: now, or at the cap if it was left running. */
export function timerEnd(t: RunningTimer, now: Date): { end: Date; capped: boolean } {
  const cap = new Date(t.startedAt).getTime() + TIMER_RULES.maxHours * 3_600_000;
  return now.getTime() > cap ? { end: new Date(cap), capped: true } : { end: now, capped: false };
}

/** Minutes the running timer adds to one day so far (for live totals and Last call). */
export function liveMinutes(t: RunningTimer | null, date: string, now: Date): number {
  if (!t) return 0;
  const { end } = timerEnd(t, now);
  return splitTimed(new Date(t.startedAt), end)
    .filter((c) => c.date === date)
    .reduce((s, c) => s + c.minutes, 0);
}

export function timerLabelProblem(label: string): string | null {
  const l = label.trim();
  if (!l) return "Name what you're working on.";
  if (l.length > RULES.maxLabelLength) return `Names can be up to ${RULES.maxLabelLength} characters.`;
  return null;
}

/**
 * Adds timed minutes to a day's entries: onto the work entry with the same name, or as a new one.
 * Never goes over the per-entry or per-day limits. Returns the minutes that fit (0 = none).
 */
export function addTimed(
  entries: Entry[],
  label: string,
  minutes: number,
): { entries: Entry[]; added: number } {
  const workMin = entries.reduce((s, e) => (e.pillar === "work" ? s + Math.round(e.amount * 60) : s), 0);
  const i = entries.findIndex(
    (e) => e.pillar === "work" && e.label.trim().toLowerCase() === label.toLowerCase(),
  );
  const own = i >= 0 ? Math.round(entries[i]!.amount * 60) : 0;
  const room = Math.min(RULES.maxWorkHoursPerDay * 60 - workMin, RULES.maxWorkHoursPerEntry * 60 - own);
  const added = Math.max(0, Math.min(minutes, room));
  if (!added) return { entries, added: 0 };
  if (i >= 0) {
    const next = entries.map((e, j) => (j === i ? { ...e, amount: (own + added) / 60 } : e));
    return { entries: next, added };
  }
  if (entries.filter((e) => e.pillar === "work").length >= RULES.maxEntriesPerPillar)
    return { entries, added: 0 };
  return { entries: [...entries, { pillar: "work", label, amount: added / 60 }], added };
}
