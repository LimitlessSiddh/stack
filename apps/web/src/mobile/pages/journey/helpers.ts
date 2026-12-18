import { dateOf, weekRange, type DayResult, type JourneyWeek } from "@stack/core";

/** 7.28 → "7.3", 24 → "24" */
export const hrs = (h: number): string => `${Math.round(h * 10) / 10}`;

/** "Dec 14–20": the core range, tight for the phone */
export const shortRange = (week: string): string => weekRange(week).replace(" – ", "–");

/** "Monday, Dec 7" */
export const longDay = (key: string): string =>
  dateOf(key).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

/** How a day's square looks. Unlogged past days count as lost, so they are red, but outlined. */
export type Pip = "won" | "lost" | "nolog" | "live" | "rest" | "off";
export const pipOf = (d: DayResult): Pip =>
  d === "won" || d === "lost" || d === "nolog" || d === "live" || d === "rest" ? d : "off";

const DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SAID: Record<Pip, string> = {
  won: "won",
  lost: "lost",
  nolog: "lost, not logged",
  live: "today",
  rest: "rest day",
  off: "",
};

/** "Monday won, Tuesday lost, …" for screen readers; days still to come are left out. */
export function daysSaid(days: readonly DayResult[]): string {
  const said = days.map((d, i) => (SAID[pipOf(d)] ? `${DAY[i]} ${SAID[pipOf(d)]}` : "")).filter(Boolean);
  return said.join(", ") || "No days yet";
}

/** The journey so far: the weeks' records and hours, as the Record counted them, added up. */
export function journeyTotals(weeks: readonly JourneyWeek[]): {
  wins: number;
  losses: number;
  hours: number;
} {
  let wins = 0;
  let losses = 0;
  let hours = 0;
  for (const w of weeks) {
    wins += w.effort.wins;
    losses += w.effort.losses;
    hours += w.effort.workHours;
  }
  return { wins, losses, hours };
}
