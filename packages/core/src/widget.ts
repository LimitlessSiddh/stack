import { addDays, weekStart } from "./dates.js";
import { dayResult, pillarsOn, totals } from "./rules.js";
import { computeStats } from "./stats.js";
import type { DayLog, DayResult } from "./types.js";

/**
 * What the iPhone widget shows: today's totals, this week's W/L and the record.
 * Every number comes from the rules here. The widget only draws them.
 * Short keys keep the message small.
 */
export interface WidgetStatus {
  /** the Stack day (YYYY-MM-DD) these totals are for */
  d: string;
  /** workout minutes */
  ex: number;
  /** mental minutes; null on a day that doesn't need Mental */
  me: number | null;
  /** work hours, one decimal */
  wh: number;
  /** gratitude entries */
  gr: number;
  rest: boolean;
  /** the workout is off today (a rest credit), so it counts as done */
  xo: boolean;
  /** all-time record, wins-losses */
  rec: string;
  /** current win streak in days */
  streak: number;
  /** Monday to Sunday: W won, L lost, R rest, null open or to come */
  wk: ("W" | "L" | "R" | null)[];
}

const letter = (r: DayResult): "W" | "L" | "R" | null =>
  r === "won" ? "W" : r === "lost" || r === "nolog" ? "L" : r === "rest" ? "R" : null;

const emptyDay = (date: string): DayLog => ({
  date,
  entries: [],
  diary: "",
  rest: null,
  workoutOff: null,
  editedAt: null,
  summary: null,
  summaryAt: null,
  summaryHash: null,
});

/**
 * @param timerMinutes what a running work timer has added to today so far
 */
export function widgetStatus(
  logs: Map<string, DayLog>,
  start: string,
  today: string,
  timerMinutes = 0,
): WidgetStatus {
  const log = logs.get(today);
  const entries = [
    ...(log?.entries ?? []),
    ...(timerMinutes > 0 ? [{ pillar: "work" as const, label: "Timer", amount: timerMinutes / 60 }] : []),
  ];
  const t = totals(entries);
  const withTimer = new Map(logs);
  if (timerMinutes > 0) withTimer.set(today, { ...(log ?? emptyDay(today)), entries });
  const stats = computeStats(withTimer, start, today);
  const monday = weekStart(today);
  return {
    d: today,
    ex: t.exMinutes,
    me: pillarsOn(today).includes("ment") ? t.mentMinutes : null,
    wh: Math.round(t.workHours * 10) / 10,
    gr: t.gratCount,
    rest: !!log?.rest,
    xo: !!log?.workoutOff,
    rec: `${stats.wins}-${stats.losses}`,
    streak: stats.streak,
    wk: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      return letter(dayResult(date, withTimer.get(date), start, today));
    }),
  };
}
