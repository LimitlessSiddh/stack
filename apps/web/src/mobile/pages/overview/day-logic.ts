import {
  PILLAR_NAME,
  RULES,
  dateOf,
  fmtHours,
  fmtMinutes,
  pillarsOn,
  type Entry,
  type PillarHits,
  type Pillar,
  type Totals,
} from "@stack/core";

import { MONTHS, WEEKDAYS } from "../../../format.js";

/** Pure helpers for the phone's day screen. The rules themselves live in @stack/core. */

export const NAME = PILLAR_NAME;
export { QUICK } from "../../../pillars.js";

/** The wins measured in time; Spiritual is just done or not. */
export type Timed = Exclude<Pillar, "grat">;

/** The add sheet works in minutes for every timed win. */
export const SHEET: Record<Timed, { step: number; min: number; start: number; presets: number[] }> = {
  ex: { step: 5, min: RULES.minExerciseMinutes, start: 30, presets: [15, 20, 30, 60] },
  ment: { step: 5, min: RULES.minExerciseMinutes, start: 20, presets: [10, 20, 30, 60] },
  work: { step: 15, min: 15, start: 60, presets: [30, 60, 90, 120] },
};

/** Work hours other entries already use, so one entry never pushes the day past its limit. */
const otherWork = (entries: Entry[], i: number) =>
  entries.reduce((s, e, j) => (e.pillar === "work" && j !== i ? s + e.amount : s), 0);

/** One work entry's hours, kept inside the per-entry and per-day limits (same as desktop). */
export function clampWork(entries: Entry[], i: number, v: number, min = 0.5): number {
  return Math.max(
    min,
    Math.min(RULES.maxWorkHoursPerEntry, RULES.maxWorkHoursPerDay - otherWork(entries, i), v),
  );
}

/** One physical or mental entry's minutes, kept inside the limits. */
export const clampEx = (v: number) =>
  Math.max(RULES.minExerciseMinutes, Math.min(RULES.maxExerciseMinutesPerEntry, v));

/** The most minutes the sheet can add to this pillar today. */
export function sheetMax(entries: Entry[], p: Timed, label: string): number {
  if (p !== "work") {
    const same = entries.find((e) => e.pillar === p && e.label.trim() === label.trim());
    return RULES.maxExerciseMinutesPerEntry - (same?.amount ?? 0);
  }
  const used = entries.reduce((s, e) => (e.pillar === "work" ? s + e.amount : s), 0);
  const same = entries.find((e) => e.pillar === "work" && e.label.trim() === label.trim());
  const perEntry = RULES.maxWorkHoursPerEntry - (same?.amount ?? 0);
  return Math.max(0, Math.round(Math.min(perEntry, RULES.maxWorkHoursPerDay - used) * 60));
}

export type AddResult = { entries: Entry[]; error: null } | { entries: null; error: string };

/**
 * Adds one entry. A name that's already logged adds onto that row instead of a duplicate;
 * a spiritual one that's already there is left alone. `amount`: minutes for physical and mental, hours for financial.
 */
export function addEntry(entries: Entry[], p: Pillar, label: string, amount: number): AddResult {
  const name = label.trim().slice(0, RULES.maxLabelLength);
  const same = name ? entries.findIndex((e) => e.pillar === p && e.label.trim() === name) : -1;
  if (same >= 0) {
    if (p === "grat") return { entries, error: null };
    const e = entries[same]!;
    const v = p === "work" ? clampWork(entries, same, e.amount + amount) : clampEx(e.amount + amount);
    return { entries: entries.map((x, j) => (j === same ? { ...x, amount: v } : x)), error: null };
  }
  if (entries.filter((e) => e.pillar === p).length >= RULES.maxEntriesPerPillar)
    return { entries: null, error: `Up to ${RULES.maxEntriesPerPillar} per section.` };
  const next: Entry = { pillar: p, label: name, amount: p === "grat" ? 0 : amount };
  const all = [...entries, next];
  if (p === "work") next.amount = clampWork(all, all.length - 1, amount, Math.min(0.5, amount));
  if (p === "ex" || p === "ment") next.amount = clampEx(amount);
  return { entries: all, error: null };
}

/**
 * Steps one row by `by` (minutes for physical and mental, hours for financial).
 * Stepping down from the smallest amount removes the row.
 */
export function stepEntry(entries: Entry[], i: number, by: number): Entry[] {
  const e = entries[i]!;
  if (by < 0 && atMin(e)) return entries.filter((_, j) => j !== i);
  const v =
    e.pillar === "work"
      ? clampWork(entries, i, e.amount + by, Math.min(0.5, e.amount))
      : clampEx(e.amount + by);
  return entries.map((x, j) => (j === i ? { ...x, amount: v } : x));
}

/** True when − would remove the row rather than shrink it. */
export const atMin = (e: Entry) =>
  e.pillar === "work" ? e.amount <= 0.5 : e.pillar !== "grat" ? e.amount <= RULES.minExerciseMinutes : true;

/** How many of the day's wins are in, and how many it needs. */
export const hitCount = (h: PillarHits, date: string) => pillarsOn(date).filter((p) => h[p]).length;
export const needCount = (date: string) => pillarsOn(date).length;

const needsMental = (date: string) => pillarsOn(date).includes("ment");

/** What's left today, in words: "1 h 43 financial and 1 spiritual". */
export function toGo(date: string, t: Totals, h: PillarHits, liveMin = 0): string[] {
  const workMin = Math.round(t.workHours * 60) + liveMin;
  return [
    !h.ex && `${Math.max(0, RULES.exerciseMinutes - t.exMinutes)} min physical`,
    needsMental(date) && !h.ment && `${Math.max(0, RULES.mentalMinutes - t.mentMinutes)} min mental`,
    !h.work && `${fmtMinutes(Math.max(0, RULES.workHours * 60 - workMin))} financial`,
    !h.grat && "1 spiritual",
  ].filter((x): x is string => !!x);
}

/** The line under a won day: "All 4 wins done." */
export const wonText = (date: string, workoutOff: boolean) =>
  workoutOff ? `${needCount(date) - 1} wins done, workout off.` : `All ${needCount(date)} wins done.`;

/** What a lost day was missing: "physical and 2 h financial". */
export function missing(date: string, t: Totals, h: PillarHits): string[] {
  return [
    !h.ex && (t.exMinutes ? `${RULES.exerciseMinutes - t.exMinutes} min physical` : "physical"),
    needsMental(date) &&
      !h.ment &&
      (t.mentMinutes ? `${RULES.mentalMinutes - t.mentMinutes} min mental` : "mental"),
    !h.work && (t.workHours ? `${fmtHours(RULES.workHours - t.workHours)} financial` : "financial"),
    !h.grat && "spiritual",
  ].filter((x): x is string => !!x);
}

/** "4 AM", "11:30 PM". */
export function hourText(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

/** Minutes as the sheet's big number parts: 90 → ["1", "h", "30"], 45 → ["45", "min", ""]. */
export function bigParts(min: number): [string, string, string] {
  if (min < 60) return [String(min), "min", ""];
  const h = Math.floor(min / 60);
  const r = min % 60;
  return [String(h), "h", r ? String(r).padStart(2, "0") : ""];
}

/** "Wednesday, Dec 16" */
export function dayText(key: string): string {
  const d = dateOf(key);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
}
