/**
 * Rest credits and streak insurance: the month's 2 rest days, shown as credits you cash in.
 * A cashed credit makes today a rest day: no win, no loss, the streak is safe. Pure functions; the
 * result of a day still comes from rules.ts.
 */
import { addDays, monthOf } from "./dates.js";
import type { Stats } from "./stats.js";
import type { DayResult } from "./types.js";
import { RULES } from "./rules.js";

/**
 * What today means for the streak.
 * won: today is in the bag. rest: a credit was cashed today. insured: on the line, a credit can save it.
 * exposed: on the line, no credits left. none: no streak to protect yet.
 */
export type Cover = "won" | "rest" | "insured" | "exposed" | "none";

export interface StreakInsurance {
  streak: number;
  best: number;
  total: number;
  left: number;
  /** first day of next month, when credits refill */
  refill: string;
  cover: Cover;
  /** today can take a credit: not won, not already a rest day, credits left */
  canCash: boolean;
}

/** @param restLeft credits left not counting today (restDaysUsed leaves today out) */
export function streakInsurance(stats: Stats, todayResult: DayResult, restLeft: number): StreakInsurance {
  const left = Math.max(0, restLeft - (todayResult === "rest" ? 1 : 0));
  const cover: Cover =
    todayResult === "won"
      ? "won"
      : todayResult === "rest"
        ? "rest"
        : stats.streak === 0
          ? "none"
          : left > 0
            ? "insured"
            : "exposed";
  const next = addDays(`${monthOf(stats.today)}-28`, 4);
  return {
    streak: stats.streak,
    best: stats.bestStreak,
    total: RULES.restDaysPerMonth,
    left,
    refill: `${monthOf(next)}-01`,
    cover,
    canCash: todayResult === "live" && left > 0,
  };
}
