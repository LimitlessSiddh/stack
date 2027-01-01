/**
 * The monthly challenge: one goal a month, counted from what Stack already tracks.
 * The goal sets every word on the card (title, units, log lines), so "post 100 videos" reads like a
 * content goal and "bench 135 lb" like a gym goal. Pure functions; never decides a day's result.
 */
import { addDays, dateOf, daysBetween, monthOf } from "./dates.js";
import { exerciseInfo, liftProgress, type Workout } from "./fitness.js";
import { isWeekend } from "./brief.js";
import { RULES, hits, pillarsOn, totals } from "./rules.js";
import { PILLARS, type Pillar } from "./types.js";
import type { DayView } from "./stats.js";

export const CHALLENGE_KINDS = ["posts", "work", "wins", "weekendWins", "lift", "sessions"] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

export const isChallengeKind = (s: unknown): s is ChallengeKind =>
  typeof s === "string" && (CHALLENGE_KINDS as readonly string[]).includes(s);

/** What each kind counts and where from, for the goal picker. */
export const CHALLENGE_INFO: Record<
  ChallengeKind,
  { label: string; unit: string; from: string; max: number }
> = {
  posts: { label: "Post videos", unit: "videos", from: "Content page, moved to Posted", max: 500 },
  work: { label: "Work hours", unit: "hours", from: "Financial and the timer", max: 400 },
  wins: { label: "Win days", unit: "days", from: "your record", max: 31 },
  weekendWins: { label: "Win weekend days", unit: "days", from: "your record, Fri to Sun", max: 15 },
  lift: { label: "Hit a lift", unit: "lb", from: "Health, best top set", max: 1000 },
  sessions: { label: "Gym sessions", unit: "sessions", from: "Health, workouts of 20+ min", max: 31 },
};

export interface Challenge {
  /** YYYY-MM */
  month: string;
  kind: ChallengeKind;
  target: number;
  /** the lift, for kind "lift" */
  exercise: string | null;
  /** "suggested" by Stack, or "set" by you */
  source: "suggested" | "set";
  /** why Stack suggested it, in plain words; empty when you set it */
  note: string;
}

/** Why a goal can't be saved, or null. */
export function challengeProblem(
  kind: ChallengeKind,
  target: number,
  exercise: string | null,
): string | null {
  const info = CHALLENGE_INFO[kind];
  if (!Number.isFinite(target) || target <= 0) return "The goal needs a number above 0.";
  if (target > info.max) return `That's more than ${info.max} ${info.unit} in a month.`;
  if (kind === "lift" && !exercise) return "Pick the lift.";
  if (kind !== "work" && !Number.isInteger(target)) return "Use a whole number.";
  if (kind === "work" && Math.round(target * 2) !== target * 2) return "Work hours go in half hours.";
  return null;
}

export function challengeTitle(c: Pick<Challenge, "kind" | "target" | "exercise">): string {
  const t = c.target;
  switch (c.kind) {
    case "posts":
      return `Post ${t} ${t === 1 ? "video" : "videos"}`;
    case "work":
      return `Log ${t} work hours`;
    case "wins":
      return `Win ${t} days`;
    case "weekendWins":
      return `Win ${t} weekend days`;
    case "lift":
      return `${exerciseInfo(c.exercise ?? "").name} ${t} lb`;
    case "sessions":
      return `${t} gym ${t === 1 ? "session" : "sessions"}`;
  }
}

export const monthDays = (month: string): string[] => {
  const first = `${month}-01`;
  const next = `${monthOf(addDays(`${month}-28`, 4))}-01`;
  return daysBetween(first, addDays(next, -1));
};

export interface ChallengeFacts {
  /** the challenge month's days, up to today (dayViews) */
  views: readonly DayView[];
  /** logical days (YYYY-MM-DD) a content idea was moved to Posted, one per post */
  posts: readonly string[];
  workouts: readonly Workout[];
}

export interface ChallengeLine {
  date: string;
  text: string;
  /** what the day added, or null for a line that only gives context */
  amount: number | null;
}

export type ChallengeStatus = "live" | "done" | "missed" | "ahead";

export interface ChallengeView {
  challenge: Challenge;
  title: string;
  unit: string;
  /** where the bar starts (a lift's best before the month; 0 for counts) */
  from: number;
  have: number;
  target: number;
  /** live: in progress; done: reached; missed: month over, not reached; ahead: month not started */
  status: ChallengeStatus;
  /** day of the month today is (1-31), and the month's length */
  day: number;
  days: number;
  daysLeft: number;
  /** what's still needed to reach the goal */
  needed: number;
  /** needed per day for the rest of the month, today included; null when done or not a rate goal */
  perDay: number | null;
  /** on the current pace, the day the goal is reached; null when off pace or not a rate goal */
  paceDate: string | null;
  /** when it was reached */
  doneOn: string | null;
  /** newest first, up to 6 */
  log: ChallengeLine[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Per-day amounts and log lines for one kind, oldest first, within the month up to today. */
function tally(c: Challenge, f: ChallengeFacts, inMonth: (d: string) => boolean) {
  const lines: ChallengeLine[] = [];
  let from = 0;
  switch (c.kind) {
    case "posts": {
      const by = new Map<string, number>();
      for (const d of f.posts) if (inMonth(d)) by.set(d, (by.get(d) ?? 0) + 1);
      for (const [date, n] of [...by].sort()) lines.push({ date, text: `${n} posted`, amount: n });
      break;
    }
    case "work":
      for (const v of f.views) {
        const w = (v.log?.entries ?? []).filter((e) => e.pillar === "work");
        const h = totals(w).workHours;
        if (h > 0)
          lines.push({
            date: v.date,
            text: [...new Set(w.map((e) => e.label.trim() || "Work"))].join(" + "),
            amount: h,
          });
        else if (v.result === "rest") lines.push({ date: v.date, text: "Rest day", amount: null });
      }
      break;
    case "wins":
    case "weekendWins":
      for (const v of f.views) {
        if (c.kind === "weekendWins" && !isWeekend(v.date)) continue;
        const name = c.kind === "weekendWins" ? DOW[dateOf(v.date).getDay()]! : "Day";
        if (v.result === "won") lines.push({ date: v.date, text: `${name} won`, amount: 1 });
        else if (v.result === "lost" || v.result === "nolog")
          lines.push({ date: v.date, text: `${name} lost`, amount: 0 });
        else if (v.result === "rest") lines.push({ date: v.date, text: "Rest day", amount: null });
      }
      break;
    case "lift": {
      const sessions = liftProgress([...f.workouts], c.exercise ?? "").sessions;
      const start = monthOf(f.views[0]?.date ?? "");
      const prior = sessions
        .filter((x) => monthOf(x.date) < start)
        .reduce((m, x) => Math.max(m, x.weight), 0);
      const inside = sessions.filter((x) => inMonth(x.date));
      from = prior || inside[0]?.weight || 0;
      let best = from;
      inside.forEach((x, i) => {
        const gain = Math.max(0, x.weight - best);
        best = Math.max(best, x.weight);
        const first = i === 0 && !prior;
        lines.push({
          date: x.date,
          text: `${first ? "Start: " : ""}${x.weight} × ${x.reps}${gain ? " · new best" : ""}`,
          amount: first ? null : gain,
        });
      });
      break;
    }
    case "sessions": {
      const seen = new Set<string>();
      for (const w of [...f.workouts].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
        if (!inMonth(w.date) || w.minutes < RULES.exerciseMinutes || seen.has(w.date)) continue;
        seen.add(w.date);
        lines.push({ date: w.date, text: `${w.name} · ${w.minutes} min`, amount: 1 });
      }
      break;
    }
  }
  return { lines, from };
}

/** The card for one month's challenge, as of `today`. */
export function challengeView(c: Challenge, f: ChallengeFacts, today: string): ChallengeView {
  const all = monthDays(c.month);
  const first = all[0]!;
  const last = all.at(-1)!;
  const inMonth = (d: string) => d >= first && d <= last && d <= today;
  const { lines, from } = tally(c, f, inMonth);

  let have = from;
  let doneOn: string | null = null;
  for (const l of lines) {
    if (l.amount === null) continue;
    have += l.amount;
    if (!doneOn && have >= c.target) doneOn = l.date;
  }
  have = round1(have);

  const ahead = today < first;
  const over = today > last;
  const day = ahead ? 0 : over ? all.length : all.indexOf(today) + 1;
  const daysLeft = all.length - day;
  const needed = Math.max(0, round1(c.target - have));
  const status: ChallengeStatus = ahead ? "ahead" : doneOn ? "done" : over ? "missed" : "live";

  let perDay: number | null = null;
  let paceDate: string | null = null;
  const rate = c.kind === "posts" || c.kind === "work" || c.kind === "sessions";
  if (status === "live" && rate) {
    perDay = round1(needed / (daysLeft + 1));
    const pace = day >= 3 ? (have - from) / day : 0;
    if (pace > 0) {
      const at = Math.ceil((c.target - from) / pace);
      if (at <= all.length) paceDate = all[at - 1]!;
    }
  }
  return {
    challenge: c,
    title: challengeTitle(c),
    unit: CHALLENGE_INFO[c.kind].unit,
    from,
    have,
    target: c.target,
    status,
    day,
    days: all.length,
    daysLeft,
    needed,
    perDay,
    paceDate,
    doneOn,
    log: lines.slice(-6).reverse(),
  };
}

/** Weekend days (Fri to Sun) in a month. */
export const weekendDaysIn = (month: string) => monthDays(month).filter(isWeekend).length;

/**
 * Stack's suggestion for a month, from the month before (or, in your first month, the days so far):
 * the weak spot. Weekends far behind weekdays: win weekend days. Financial the weakest win: work hours.
 * Otherwise: win days. Targets ask a bit more than you did.
 */
export function suggestChallenge(month: string, before: readonly DayView[]): Challenge {
  const played = before.filter((v) => v.result === "won" || v.result === "lost" || v.result === "nolog");
  const rate = (vs: readonly DayView[]) =>
    vs.length ? vs.filter((v) => v.result === "won").length / vs.length : 0;
  const wk = played.filter((v) => isWeekend(v.date));
  const wd = played.filter((v) => !isWeekend(v.date));
  const days = monthDays(month).length;
  const base = { month, exercise: null, source: "suggested" as const };
  const wl = (vs: readonly DayView[]) => {
    const w = vs.filter((v) => v.result === "won").length;
    return `${w}–${vs.length - w}`;
  };

  if (wk.length >= 3 && wd.length >= 3 && rate(wk) + 0.2 < rate(wd)) {
    const target = Math.max(1, Math.ceil(weekendDaysIn(month) * 0.7));
    return {
      ...base,
      kind: "weekendWins",
      target,
      note: `Weekends went ${wl(wk)} and weekdays ${wl(wd)}. This goes after the leak.`,
    };
  }
  const pct = (p: Pillar) => {
    const asked = played.filter((v) => pillarsOn(v.date).includes(p));
    return asked.length
      ? asked.filter((v) => hits(v.log?.entries ?? [], !!v.log?.workoutOff)[p]).length / asked.length
      : 1;
  };
  const work = pct("work");
  if (played.length >= 5 && work < 0.8 && PILLARS.every((p) => work <= pct(p))) {
    const target = Math.max(10, Math.round((days * RULES.workHours * Math.min(0.9, work + 0.15)) / 10) * 10);
    return {
      ...base,
      kind: "work",
      target,
      note: `Financial was your weakest win, hit on ${Math.round(work * 100)}% of days.`,
    };
  }
  const target = Math.max(1, Math.min(days, Math.ceil(days * Math.max(0.65, rate(played) + 0.1))));
  return {
    ...base,
    kind: "wins",
    target,
    note: played.length
      ? `You won ${Math.round(rate(played) * 100)}% of days. This asks for a bit more.`
      : "Win most of your days this month.",
  };
}

/** One line for the 9 AM brief. */
export function challengeLine(v: ChallengeView): string | null {
  const m = dateOf(`${v.challenge.month}-01`).toLocaleString("en-US", { month: "long" });
  const unit = v.challenge.kind === "lift" ? " lb" : ` ${v.unit}`;
  if (v.status === "done") return `${m} goal done: ${v.title.toLowerCase()}.`;
  if (v.status !== "live") return null;
  const tail =
    v.perDay !== null
      ? ` ${round1(v.perDay)}${v.challenge.kind === "work" ? " h" : ""} a day finishes it.`
      : ` ${v.needed}${unit} to go.`;
  return `${m} goal: ${v.have} of ${v.target}${unit}.${tail}`;
}
