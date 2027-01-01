import { addDays, keyOf, monthOf } from "./dates.js";
import {
  PILLARS,
  type DayLog,
  type DayResult,
  type Entry,
  type Pillar,
  type PillarHits,
  type Totals,
} from "./types.js";

/**
 * The rules. Every number on screen comes from here, never from Claude.
 */
export const RULES = {
  /** exercise: total minutes in a day */
  exerciseMinutes: 20,
  /** mental: total minutes in a day of reading, writing or creating */
  mentalMinutes: 20,
  /** first day that needs all four wins; days before it keep the three they were played with */
  fourWinsFrom: "2027-01-01",
  /** work: total hours in a day */
  workHours: 4,
  /** gratitude: entries with a name */
  gratitudeCount: 1,
  /** a day stays open until this hour the next morning, so late nights count for the day before */
  cutoffHour: 4,
  restDaysPerMonth: 2,
  maxWorkHoursPerEntry: 16,
  maxWorkHoursPerDay: 20,
  minExerciseMinutes: 5,
  maxExerciseMinutesPerEntry: 600,
  maxEntriesPerPillar: 12,
  maxLabelLength: 60,
  maxDiaryLength: 5000,
  maxRestReasonLength: 40,
} as const;

/** The day you are logging for right now: before 4 AM it is still yesterday. */
export function logicalToday(now: Date, cutoffHour: number = RULES.cutoffHour): string {
  const d = new Date(now);
  if (d.getHours() < cutoffHour) d.setDate(d.getDate() - 1);
  return keyOf(d);
}

/** When a day locks: 4 AM the morning after. */
export function locksAt(key: string, cutoffHour: number = RULES.cutoffHour): Date {
  const [y, m, d] = addDays(key, 1).split("-").map(Number);
  return new Date(y!, m! - 1, d!, cutoffHour, 0, 0, 0);
}

export function isLocked(key: string, today: string): boolean {
  return key < today;
}

/** The wins a day needs: three before 2027, four (with Mental) from then on. */
export const pillarsOn = (date: string): readonly Pillar[] =>
  date >= RULES.fourWinsFrom ? PILLARS : PILLARS.filter((p) => p !== "ment");

const named = (e: Entry) => e.label.trim().length > 0;

export function totals(entries: Entry[]): Totals {
  let exMinutes = 0;
  let mentMinutes = 0;
  let workHours = 0;
  let gratCount = 0;
  for (const e of entries) {
    if (e.pillar === "ex") exMinutes += e.amount;
    else if (e.pillar === "ment") mentMinutes += e.amount;
    else if (e.pillar === "work") workHours += e.amount;
    else if (named(e)) gratCount += 1;
  }
  // hours step by 0.5; keep float noise out of comparisons and display
  return { exMinutes, mentMinutes, workHours: Math.round(workHours * 100) / 100, gratCount };
}

/**
 * Each win on its own. Whether the day is won also depends on its date, see isWon.
 * @param workoutOff a rest credit covers the day's workout, so Physical counts as done
 */
export function hits(entries: Entry[], workoutOff = false): PillarHits {
  const t = totals(entries);
  return {
    ex: workoutOff || t.exMinutes >= RULES.exerciseMinutes,
    ment: t.mentMinutes >= RULES.mentalMinutes,
    work: t.workHours >= RULES.workHours,
    grat: t.gratCount >= RULES.gratitudeCount,
  };
}

export const allHit = (h: PillarHits, date: string): boolean => pillarsOn(date).every((p) => h[p]);

export function isWon(date: string, entries: Entry[], workoutOff = false): boolean {
  return allHit(hits(entries, workoutOff), date);
}

/**
 * The result of one day.
 * @param start your first day; earlier days are "before", not losses
 * @param today the logical today (see logicalToday)
 */
export function dayResult(key: string, log: DayLog | undefined, start: string, today: string): DayResult {
  if (key > today) return "future";
  if (key < start && !log) return "before";
  if (log?.rest) return "rest";
  const won = !!log && isWon(key, log.entries, !!log.workoutOff);
  if (key === today) return won ? "won" : "live";
  if (won) return "won";
  return !log || (log.entries.length === 0 && !log.diary.trim()) ? "nolog" : "lost";
}

/** Rest credits used in this day's month (a workout off or a full rest day), not counting the day itself. */
export function restCreditsUsed(logs: Iterable<DayLog>, key: string): number {
  let n = 0;
  for (const l of logs)
    if ((l.rest || l.workoutOff) && l.date !== key && monthOf(l.date) === monthOf(key)) n++;
  return n;
}

export interface DayInput {
  entries: Entry[];
  diary: string;
}

/** Problems with a day before it is saved, in plain words. Empty means it's fine. */
export function validateDay(input: DayInput): string[] {
  const errs: string[] = [];
  const by = { ex: 0, ment: 0, work: 0, grat: 0 };
  let workTotal = 0;
  for (const e of input.entries) {
    by[e.pillar]++;
    if (e.label.length > RULES.maxLabelLength)
      errs.push(`Names can be up to ${RULES.maxLabelLength} characters.`);
    if (!Number.isFinite(e.amount)) errs.push("Amounts must be numbers.");
    if (e.pillar === "work") {
      workTotal += e.amount;
      if (e.amount <= 0 || e.amount > RULES.maxWorkHoursPerEntry)
        errs.push(`One work entry can be 0.5 to ${RULES.maxWorkHoursPerEntry} hours.`);
      // half-hour steps by hand, whole minutes from the work timer
      if (Math.abs(e.amount * 60 - Math.round(e.amount * 60)) > 1e-6)
        errs.push("Work time goes in whole minutes.");
    }
    if (
      (e.pillar === "ex" || e.pillar === "ment") &&
      (e.amount < RULES.minExerciseMinutes || e.amount > RULES.maxExerciseMinutesPerEntry)
    )
      errs.push(
        `One ${e.pillar === "ex" ? "physical" : "mental"} entry can be ${RULES.minExerciseMinutes} to ${RULES.maxExerciseMinutesPerEntry} minutes.`,
      );
    if (e.pillar === "grat" && e.amount !== 0) errs.push("Spiritual entries have no amount.");
  }
  if (workTotal > RULES.maxWorkHoursPerDay)
    errs.push(`A day can have up to ${RULES.maxWorkHoursPerDay} hours of work.`);
  for (const p of PILLARS)
    if (by[p] > RULES.maxEntriesPerPillar)
      errs.push(`Up to ${RULES.maxEntriesPerPillar} entries per section.`);
  if (input.diary.length > RULES.maxDiaryLength)
    errs.push(`The diary can be up to ${RULES.maxDiaryLength} characters.`);
  return [...new Set(errs)];
}

/** Stable fingerprint of what a summary is written from. */
export function contentHash(log: Pick<DayLog, "entries" | "diary" | "rest" | "workoutOff">): string {
  const s = JSON.stringify([
    log.entries.map((e) => [e.pillar, e.label.trim(), e.amount]),
    log.diary.trim(),
    log.rest,
    // only when set, so summaries written before this existed keep their fingerprint
    ...(log.workoutOff ? [log.workoutOff] : []),
  ]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}
