import { addDays, daysBetween, monthOf, weekStart } from "./dates.js";
import { dayResult, hits, pillarsOn } from "./rules.js";
import type { DayLog, DayResult, Pillar } from "./types.js";

export interface DayView {
  date: string;
  result: DayResult;
  log: DayLog | null;
}

export interface Stats {
  start: string;
  today: string;
  wins: number;
  losses: number;
  /** current win streak; rest days are skipped, today adds one only once it's won */
  streak: number;
  bestStreak: number;
  month: { key: string; wins: number; losses: number };
  /** wins ÷ finished days, 0-100 */
  winRate: number;
  /**
   * Share of finished days each win was hit, 0-100, out of the days that needed it. A workout off is
   * left out of the Physical share. Null when no finished day has needed it yet.
   */
  pillarRates: Record<Pillar, number | null>;
  perfectWeeks: number;
}

const counts = (r: DayResult) => r === "won" || r === "lost" || r === "nolog";

/** Results for every day from `from` to `to`. */
export function dayViews(
  logs: Map<string, DayLog>,
  start: string,
  today: string,
  from: string,
  to: string,
): DayView[] {
  return daysBetween(from, to).map((date) => {
    const log = logs.get(date) ?? null;
    return { date, log, result: dayResult(date, log ?? undefined, start, today) };
  });
}

export function computeStats(logs: Map<string, DayLog>, start: string, today: string): Stats {
  const views = start <= today ? dayViews(logs, start, today, start, today) : [];
  let wins = 0;
  let losses = 0;
  let run = 0;
  let best = 0;
  const pillarHit: Record<Pillar, number> = { ex: 0, ment: 0, work: 0, grat: 0 };
  const pillarDays: Record<Pillar, number> = { ex: 0, ment: 0, work: 0, grat: 0 };
  let finished = 0;
  for (const v of views) {
    if (v.result === "won") {
      wins++;
      run++;
      best = Math.max(best, run);
    } else if (v.result === "lost" || v.result === "nolog") {
      losses++;
      run = 0;
    }
    // today is only counted once it's won; live days are not finished
    if (counts(v.result)) {
      finished++;
      const h = hits(v.log?.entries ?? []);
      for (const p of pillarsOn(v.date)) {
        if (p === "ex" && v.log?.workoutOff && !h.ex) continue;
        pillarDays[p]++;
        if (h[p]) pillarHit[p]++;
      }
    }
  }
  let streak = 0;
  for (let i = views.length - 1; i >= 0; i--) {
    const r = views[i]!.result;
    if (r === "live" || r === "rest") continue;
    if (r !== "won") break;
    streak++;
  }
  const m = monthOf(today);
  const inMonth = views.filter((v) => monthOf(v.date) === m);
  const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
  const share = (p: Pillar) => (pillarDays[p] ? pct(pillarHit[p], pillarDays[p]) : null);
  return {
    start,
    today,
    wins,
    losses,
    streak,
    bestStreak: Math.max(best, streak),
    month: {
      key: m,
      wins: inMonth.filter((v) => v.result === "won").length,
      losses: inMonth.filter((v) => v.result === "lost" || v.result === "nolog").length,
    },
    winRate: pct(wins, finished),
    pillarRates: {
      ex: share("ex"),
      ment: share("ment"),
      work: share("work"),
      grat: share("grat"),
    },
    perfectWeeks: countPerfectWeeks(views),
  };
}

export interface WeekRecord {
  start: string;
  wins: number;
  losses: number;
  /** every day of the week was won or rested, with at least one win, and the week is over or all 7 are in */
  perfect: boolean;
}

export function weekRecord(views: DayView[], monday: string): WeekRecord {
  const byDate = new Map(views.map((v) => [v.date, v.result]));
  let wins = 0;
  let losses = 0;
  let rest = 0;
  for (let i = 0; i < 7; i++) {
    const r = byDate.get(addDays(monday, i));
    if (r === "won") wins++;
    else if (r === "lost" || r === "nolog") losses++;
    else if (r === "rest") rest++;
  }
  return { start: monday, wins, losses, perfect: wins > 0 && losses === 0 && wins + rest === 7 };
}

function countPerfectWeeks(views: DayView[]): number {
  const mondays = new Set(views.map((v) => weekStart(v.date)));
  let n = 0;
  for (const s of mondays) if (weekRecord(views, s).perfect) n++;
  return n;
}
