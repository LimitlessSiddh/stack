import { RULES, locksAt, pillarsOn, totals, isWon } from "./rules.js";
import type { DayLog } from "./types.js";

/**
 * Last call: a phone message before the day locks that says what's left to win it.
 * Every number comes from the rules here, never from Claude.
 */
export type CallKind = "first" | "final";

export interface LastCall {
  title: string;
  body: string;
}

export const LAST_CALL_HOURS = { first: 20, final: 23 } as const;

/** Which call is due now: 8 to 11 PM the first one, 11 PM to the 4 AM lock the final one. */
export function callDue(now: Date): CallKind | null {
  const h = now.getHours();
  if (h >= LAST_CALL_HOURS.first && h < LAST_CALL_HOURS.final) return "first";
  if (h >= LAST_CALL_HOURS.final || h < RULES.cutoffHour) return "final";
  return null;
}

const hours = (n: number) => `${Math.round(n * 10) / 10} h`;

function untilLock(date: string, now: Date): string {
  const h = Math.floor((locksAt(date).getTime() - now.getTime()) / 3_600_000);
  return h >= 1 ? `${h} h until the 4 AM lock.` : "Under an hour until the 4 AM lock.";
}

/**
 * The message for this day, or null when there's nothing to save (won or rest day).
 * @param timerMinutes what a running work timer has added to this day so far
 */
export function lastCall(
  date: string,
  log: DayLog | undefined,
  kind: CallKind,
  restLeft: number,
  now: Date,
  timerMinutes = 0,
): LastCall | null {
  if (log?.rest) return null;
  const entries = [
    ...(log?.entries ?? []),
    ...(timerMinutes > 0 ? [{ pillar: "work" as const, label: "Timer", amount: timerMinutes / 60 }] : []),
  ];
  const off = !!log?.workoutOff;
  if (entries.length && isWon(date, entries, off)) return null;
  const final = kind === "final";
  const lock = final ? untilLock(date, now) : "";

  if (!entries.length && !off) {
    const rest =
      restLeft > 0
        ? `Win it. A rest credit can cover the workout. ${restLeft} left this month.`
        : "Win it before the lock.";
    return {
      title: final ? "Final call: today is still empty" : "Nothing logged today",
      body: [lock, rest].filter(Boolean).join(" "),
    };
  }

  const t = totals(entries);
  const left: string[] = [];
  if (!off && t.exMinutes < RULES.exerciseMinutes)
    left.push(`${RULES.exerciseMinutes - t.exMinutes} min physical`);
  const mental = pillarsOn(date).includes("ment");
  if (mental && t.mentMinutes < RULES.mentalMinutes)
    left.push(`${RULES.mentalMinutes - t.mentMinutes} min mental`);
  if (t.workHours < RULES.workHours) left.push(`${hours(RULES.workHours - t.workHours)} financial`);
  if (t.gratCount < RULES.gratitudeCount) left.push("spiritual");
  const what = left.join(" + ");
  const tick = (ok: boolean) => (ok ? "✓" : "✗");
  const rows = [
    off && t.exMinutes < RULES.exerciseMinutes
      ? "Physical off ✓"
      : `Physical ${t.exMinutes ? `${t.exMinutes} min` : "missing"} ${tick(t.exMinutes >= RULES.exerciseMinutes)}`,
    ...(mental
      ? [
          `Mental ${t.mentMinutes ? `${t.mentMinutes} min` : "missing"} ${tick(t.mentMinutes >= RULES.mentalMinutes)}`,
        ]
      : []),
    `Spiritual ${t.gratCount ? "done" : "missing"} ${tick(t.gratCount >= RULES.gratitudeCount)}`,
    `Financial ${hours(t.workHours)} of ${RULES.workHours} ${tick(t.workHours >= RULES.workHours)}${timerMinutes > 0 ? " (timer running)" : ""}`,
  ];
  return {
    title: final ? `Final call: ${what} left` : `${what[0]!.toUpperCase()}${what.slice(1)} left to win today`,
    body: [lock, ...rows].filter(Boolean).join("\n"),
  };
}
