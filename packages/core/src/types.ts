/** The daily wins, in the order they show. Which ones a day needs: `pillarsOn` in rules.ts. */
export type Pillar = "ex" | "ment" | "work" | "grat";
export const PILLARS: readonly Pillar[] = ["ex", "ment", "work", "grat"] as const;
export const PILLAR_NAME: Record<Pillar, string> = {
  ex: "Physical",
  ment: "Mental",
  work: "Financial",
  grat: "Spiritual",
};

/**
 * One thing you did. `amount` is minutes for physical and mental, hours for financial, and unused (0) for spiritual.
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
  /** The workout is off for the day (a cashed rest credit), and why. The other wins still decide it. */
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
  ment: boolean;
  work: boolean;
  grat: boolean;
}

export interface Totals {
  exMinutes: number;
  mentMinutes: number;
  workHours: number;
  gratCount: number;
}
