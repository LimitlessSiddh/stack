/**
 * Phone messages that open the day and guard the weekend. Every number comes from the rules and the
 * record here, never from Claude.
 *
 * - Morning brief, 9 AM: how yesterday went, the record, and today's Top 3.
 * - Weekend shield, Friday 5 PM: weekends are where days leak, so Friday night is the heads-up.
 */
import { addDays, dateOf } from "./dates.js";
import { planTop, planItems, planTotals, planClock, type Plan } from "./plan.js";
import { RULES, totals, pillarsOn } from "./rules.js";
import type { DayView, Stats } from "./stats.js";
import type { DayResult } from "./types.js";
import { challengeLine, type ChallengeView } from "./challenge.js";

export interface PhoneMessage {
  title: string;
  body: string;
}

export type BriefKind = "morning" | "shield";

/** 9 AM wake-up; Friday 5 PM. */
export const BRIEF_TIMES = { morning: 9, shieldDay: 5, shield: 17 } as const;

/**
 * Which message is due now. The morning brief is good until 2 PM, so a Mac that wakes late still
 * sends it; the shield is good until midnight Friday.
 */
export function briefDue(now: Date): BriefKind | null {
  const h = now.getHours();
  if (now.getDay() === BRIEF_TIMES.shieldDay && h >= BRIEF_TIMES.shield) return "shield";
  if (h >= BRIEF_TIMES.morning && h < 14) return "morning";
  return null;
}

/** Friday, Saturday and Sunday. */
export const isWeekend = (date: string) => [5, 6, 0].includes(dateOf(date).getDay());

export interface Split {
  wins: number;
  losses: number;
}

export interface WeekendShield {
  /** today is Friday, Saturday or Sunday */
  active: boolean;
  /** this weekend (or the next one, Monday to Thursday): Friday, Saturday, Sunday */
  days: { date: string; result: DayResult }[];
  /** every finished Friday to Sunday since the start */
  weekends: Split;
  /** every finished Monday to Thursday */
  weekdays: Split;
}

/** @param views every day from the start to today (dayViews) */
export function weekendShield(views: readonly DayView[], today: string): WeekendShield {
  const weekends = { wins: 0, losses: 0 };
  const weekdays = { wins: 0, losses: 0 };
  for (const v of views) {
    const side = isWeekend(v.date) ? weekends : weekdays;
    if (v.result === "won") side.wins++;
    else if (v.result === "lost" || v.result === "nolog") side.losses++;
  }
  const d = dateOf(today).getDay();
  const start = addDays(today, isWeekend(today) ? -((d + 2) % 7) : 5 - d);
  const byDate = new Map(views.map((v) => [v.date, v.result]));
  const days = [0, 1, 2].map((i) => {
    const date = addDays(start, i);
    return { date, result: byDate.get(date) ?? ("future" as DayResult) };
  });
  return { active: isWeekend(today), days, weekends, weekdays };
}

const wl = (s: Split) => `${s.wins}–${s.losses}`;
const hours = (n: number) => `${Math.round(n * 10) / 10} h`;

/** Why a finished day was lost, from the rules: "financial 2.5 h of 4, no spiritual". */
function whyLost(v: DayView): string {
  if (v.result === "nolog") return "nothing logged";
  const t = totals(v.log?.entries ?? []);
  const miss: string[] = [];
  if (!v.log?.workoutOff && t.exMinutes < RULES.exerciseMinutes)
    miss.push(t.exMinutes ? `physical ${t.exMinutes} min` : "no physical");
  if (pillarsOn(v.date).includes("ment") && t.mentMinutes < RULES.mentalMinutes)
    miss.push(t.mentMinutes ? `mental ${t.mentMinutes} min` : "no mental");
  if (t.workHours < RULES.workHours) miss.push(`financial ${hours(t.workHours)} of ${RULES.workHours}`);
  if (t.gratCount < RULES.gratitudeCount) miss.push("no spiritual");
  return miss.join(", ");
}

function yesterdayLine(v: DayView | undefined): string | null {
  if (!v) return null;
  switch (v.result) {
    case "won":
      return "Yesterday: won ✓";
    case "rest":
      return "Yesterday: rest day";
    case "lost":
    case "nolog":
      return `Yesterday: lost ✗ (${whyLost(v)})`;
    default:
      return null;
  }
}

export interface BriefInput {
  today: string;
  /** every day from the start to today */
  views: readonly DayView[];
  stats: Stats;
  plan: Plan | undefined;
  restLeft: number;
  /** this month's challenge, if any */
  challenge?: ChallengeView;
}

/** The 9 AM message. */
export function morningBrief({ today, views, stats, plan, restLeft, challenge }: BriefInput): PhoneMessage {
  const byDate = new Map(views.map((v) => [v.date, v]));
  const lines: (string | null)[] = [yesterdayLine(byDate.get(addDays(today, -1)))];

  const top = plan ? planTop(plan.blocks) : [];
  if (top.length) {
    lines.push("Top 3:", ...top.map((b) => `${b.priority}. ${b.title} (${planClock(b.start)})`));
    if (!planTotals(planItems(plan!.blocks), today, !!byDate.get(today)?.log?.workoutOff).coversPillars)
      lines.push(`Heads up: today's plan doesn't cover all ${pillarsOn(today).length} wins.`);
  } else {
    lines.push(plan ? "Today's plan has no Top 3 yet." : "No plan for today yet. Send Claude your list.");
  }

  if (challenge) lines.push(challengeLine(challenge));
  const shield = weekendShield(views, today);
  if (shield.active) lines.push(`Weekend shield: weekends are ${wl(shield.weekends)}. Win this one.`);
  lines.push(
    restLeft > 0
      ? `${restLeft} rest ${restLeft === 1 ? "credit" : "credits"} left this month.`
      : "No rest credits left this month.",
  );

  const streak = stats.streak ? `, streak ${stats.streak}` : "";
  return {
    title: `Good morning. Record ${stats.wins}–${stats.losses}${streak}`,
    body: lines.filter((l): l is string => !!l).join("\n"),
  };
}

/** The Friday 5 PM message. */
export function shieldCall(shield: WeekendShield, restLeft: number): PhoneMessage {
  const { weekends, weekdays } = shield;
  const leak = weekends.losses > 0 && weekends.wins / (weekends.wins + weekends.losses) < 0.5;
  const title = leak ? `Weekend shield up: weekends are ${wl(weekends)}` : `Weekend shield up: 3 days to win`;
  const body = [
    `Weekdays ${wl(weekdays)}, weekends ${wl(weekends)}.`,
    "Win Friday, Saturday and Sunday to go 3–0.",
    "Send Claude your Saturday list tonight so it's planned when you wake up.",
    restLeft > 0 ? `${restLeft} rest ${restLeft === 1 ? "credit" : "credits"} left if you need one.` : null,
  ];
  return { title, body: body.filter(Boolean).join("\n") };
}
