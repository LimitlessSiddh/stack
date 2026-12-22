/**
 * Rest credits and streak insurance: 2 credits a month, cashed in on Overview.
 * A cashed credit takes today's workout off. Work and gratitude still decide the day, so it can be won
 * or lost. A full rest day (sick, travel) uses a credit too. Pure functions; the result of a day still
 * comes from rules.ts.
 */
import { addDays, monthOf } from "./dates.js";
import type { Stats } from "./stats.js";
import type { DayLog, DayResult } from "./types.js";
import { RULES, hits } from "./rules.js";

/**
 * What today means for the streak.
 * won: today is in the bag. rest: a full rest day. off: a credit covers today's workout.
 * insured: on the line, a credit can cover the workout.
 * exposed: on the line, no credits left. none: no streak to protect yet.
 */
export type Cover = "won" | "rest" | "off" | "insured" | "exposed" | "none";

export interface StreakInsurance {
  streak: number;
  best: number;
  total: number;
  left: number;
  /** first day of next month, when credits refill */
  refill: string;
  cover: Cover;
  /** today's workout is off (a cashed credit) */
  workoutOff: boolean;
  /** today's workout is really done, so a credit would be wasted */
  workoutDone: boolean;
  /** today can take a credit: still open, workout not done or already off, credits left */
  canCash: boolean;
}

/** @param restLeft credits left not counting today (restCreditsUsed leaves today out) */
export function streakInsurance(
  stats: Stats,
  todayResult: DayResult,
  restLeft: number,
  log?: Pick<DayLog, "entries" | "workoutOff">,
): StreakInsurance {
  const workoutOff = !!log?.workoutOff;
  const workoutDone = hits(log?.entries ?? []).ex;
  const left = Math.max(0, restLeft - (todayResult === "rest" || workoutOff ? 1 : 0));
  const cover: Cover =
    todayResult === "won"
      ? "won"
      : todayResult === "rest"
        ? "rest"
        : workoutOff
          ? "off"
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
    workoutOff,
    workoutDone,
    canCash: todayResult === "live" && !workoutOff && !workoutDone && left > 0,
  };
}
