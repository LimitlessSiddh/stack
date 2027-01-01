import { RULES, hits, pillarsOn, totals } from "./rules.js";
import type { DayLog, Entry } from "./types.js";

/** Hours as "1.5 h"; timed work that isn't a half-hour step reads "1 h 23" instead of "1.4 h". */
export function fmtHours(h: number): string {
  const m = Math.round(h * 60);
  return m % 30 ? fmtMinutes(m) : `${m / 60} h`;
}
export function fmtMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r}` : `${h} h`;
}

const join = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const of = (log: DayLog, p: Entry["pillar"]) => log.entries.filter((e) => e.pillar === p && e.label.trim());

/**
 * Plain bullets built from the numbers alone. Used when Claude can't run (signed out, offline),
 * and as the facts Claude is given.
 */
export function factBullets(log: DayLog): string[] {
  if (log.rest)
    return [`Rest day (${log.rest}). It doesn't count as a win or a loss, and the streak is safe.`];
  const t = totals(log.entries);
  const h = hits(log.entries, !!log.workoutOff);
  const ex = of(log, "ex");
  const ment = of(log, "ment");
  const work = of(log, "work");
  const grat = of(log, "grat");
  const b: string[] = [];
  if (ex.length)
    b.push(
      ex.length === 1
        ? `Moved for ${fmtMinutes(t.exMinutes)} (${ex[0]!.label.trim()}).`
        : `Moved for ${fmtMinutes(t.exMinutes)}: ${join(ex.map((e) => `${e.label.trim()} ${fmtMinutes(e.amount)}`))}.`,
    );
  if (log.workoutOff) b.push(`Workout off for the day (${log.workoutOff}), covered by a rest credit.`);
  if (ment.length)
    b.push(
      `Mental, ${fmtMinutes(t.mentMinutes)}: ${join(ment.map((e) => (ment.length === 1 ? e.label.trim() : `${e.label.trim()} ${fmtMinutes(e.amount)}`)))}.`,
    );
  if (work.length)
    b.push(
      work.length === 1
        ? `Worked ${fmtHours(t.workHours)} (${work[0]!.label.trim()}).`
        : `Worked ${fmtHours(t.workHours)}: ${join(work.map((e) => `${e.label.trim()} ${fmtHours(e.amount)}`))}.`,
    );
  if (grat.length) b.push(`Spiritual: ${join(grat.map((e) => e.label.trim()))}.`);
  const miss = [
    !h.ex &&
      (ex.length ? `physical (${fmtMinutes(t.exMinutes)} of ${RULES.exerciseMinutes} min)` : "physical"),
    pillarsOn(log.date).includes("ment") &&
      !h.ment &&
      (t.mentMinutes ? `mental (${fmtMinutes(t.mentMinutes)} of ${RULES.mentalMinutes} min)` : "mental"),
    !h.work && `financial (${fmtHours(t.workHours)} of ${RULES.workHours} h)`,
    !h.grat && "spiritual",
  ].filter((x): x is string => !!x);
  if (!log.entries.length && !log.diary.trim()) return ["Nothing was logged, so this day counts as a loss."];
  if (miss.length) b.push(`Missed ${join(miss)}.`);
  return b;
}

/** What a day needs, in words, for Claude's prompts. */
export function winRules(date: string): string {
  return [
    `physical (gym, run or walk, ${RULES.exerciseMinutes}+ min)`,
    ...(pillarsOn(date).includes("ment")
      ? [`mental (read, write or create, ${RULES.mentalMinutes}+ min)`]
      : []),
    `financial (business, job or investing, ${RULES.workHours}+ h)`,
    "and spiritual (gratitude, prayer, meditation, time with loved ones or helping someone, at least one)",
  ].join(", ");
}

/** The prompt Claude gets at night. It writes words only; the result is decided in code. */
export function summaryPrompt(log: DayLog, result: "won" | "lost"): string {
  return [
    "You write a short end-of-day summary for a personal life log. The person tracks whether they won the day:",
    `${winRules(log.date)}.`,
    "",
    `Date: ${log.date}. Result (already decided, do not change it): ${result.toUpperCase()}.`,
    "Facts (use these numbers exactly, never invent or recompute any):",
    ...factBullets(log).map((b) => `- ${b}`),
    "",
    "Their diary, in their own words (may be empty):",
    log.diary.trim() ? `"""${log.diary.trim()}"""` : "(empty)",
    "",
    'Write 3 to 5 bullets, each under 20 words, plain and warm, second person ("You ..."), no emoji, no advice',
    "lectures. Cover what they did, then one line that captures the diary if there is one. If the day was lost,",
    "say what was missed without judging.",
    'Reply with JSON only: {"bullets": ["...", "..."]}',
  ].join("\n");
}

/** Pull bullets out of Claude's reply. Returns null when the reply isn't usable. */
export function parseBullets(reply: string): string[] | null {
  const m = reply.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { bullets?: unknown };
    if (!Array.isArray(j.bullets)) return null;
    const out = j.bullets
      .filter((b): b is string => typeof b === "string")
      .map((b) => b.replace(/^[-•*\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((b) => (b.length > 200 ? `${b.slice(0, 197)}...` : b));
    return out.length ? out : null;
  } catch {
    return null;
  }
}
