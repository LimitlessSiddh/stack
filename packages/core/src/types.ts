/** The three things that win a day. */
export type Pillar = "ex" | "work" | "grat";
export const PILLARS: readonly Pillar[] = ["ex", "work", "grat"] as const;

/**
 * One thing you did. `amount` is minutes for exercise, hours for work, and unused (0) for gratitude.
 * A pillar can have many entries a day: 2 h tutoring + 3 h Flow are two work entries.
 */
export interface Entry {
  pillar: Pillar;
  label: string;
  amount: number;
}

/** Everything stored for one calendar day (YYYY-MM-DD, your Mac's local time). */
export interface DayLog {
  date: string;
  entries: Entry[];
  diary: string;
  /** A rest day (sick, travel): not a win, not a loss, the streak is safe. */
  rest: string | null;
  /** The workout is off for the day (a cashed rest credit), and why. Work and gratitude still decide it. */
  workoutOff: string | null;
  /** Set when a day is changed after it locked (4 AM the next morning). */
  editedAt: string | null;
  /** Claude's bullet summary, written at night. */
  summary: string[] | null;
  summaryAt: string | null;
  /** Fingerprint of the entries and diary the summary was written from; a change means rewrite it. */
  summaryHash: string | null;
}

/**
 * won / lost: a finished day. live: today, not won yet (today never counts as a loss).
 * nolog: a past day with nothing logged, which counts as a loss.
 * rest: excused. before: earlier than your first day. future: not here yet.
 */
export type DayResult = "won" | "lost" | "live" | "rest" | "nolog" | "before" | "future";

export interface PillarHits {
  ex: boolean;
  work: boolean;
  grat: boolean;
}

export interface Totals {
  exMinutes: number;
  workHours: number;
  gratCount: number;
}
