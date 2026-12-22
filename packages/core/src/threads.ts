/**
 * Claude threads on the Today page: what got done and what's still open, next to what was planned.
 * A record only. Threads never count as work hours and never change a win, a loss or a streak.
 *
 * Every time here was read from Claude. When one couldn't be read it stays null and the page says so.
 * Messages show when a thread was active, which is not the same as hours worked.
 */
import { planMinute, type Span } from "./plan.js";
import { logicalToday } from "./rules.js";

export const THREAD_RULES = {
  /** messages closer together than this belong to one stretch */
  gapMinutes: 20,
  maxTitle: 200,
  /** the nightly read covers this many days, so a missed night fills itself in */
  daysBack: 3,
  /** when the nightly read runs */
  readAt: "12:45 AM",
} as const;

/** One thread as Claude has it. Times are ISO strings. */
export interface ClaudeThread {
  id: string;
  title: string;
  project: string;
  projectId: string;
  /** null when it couldn't be read */
  startedAt: string | null;
  /** null when it couldn't be read */
  resolvedAt: string | null;
  /** when its messages were sent, any day */
  times: string[];
  /** worked on, but not finished when it was read */
  open: boolean;
}

/** A thread on one day's schedule. Minutes count from that day's midnight, like the plan. */
export interface DayThread {
  id: string;
  title: string;
  project: string;
  url: string;
  startedAt: string | null;
  resolvedAt: string | null;
  /** when it was first active that day, or when it finished. null when no time is known. */
  at: number | null;
  /** the minute it finished, when that was this day */
  finished: number | null;
  /** still open: something to pick back up */
  open: boolean;
  /** stretches it was active that day, oldest first */
  active: Span[];
}

/** Back to the thread, or to a Claude chat that isn't in a project. */
export const threadUrl = (projectId: string, id: string) =>
  id.startsWith("session_")
    ? `https://claude.ai/code/${encodeURIComponent(id)}`
    : `https://claude.ai/code/project/${encodeURIComponent(projectId)}?thread=${encodeURIComponent(id)}`;

/** The day a finished thread belongs to: the day it finished, by the same 4 AM line as everything else. */
export const threadDate = (resolvedAt: string): string => logicalToday(new Date(resolvedAt));

/** Message times on `date`, joined into stretches wherever the gap is short. */
export function activeSpans(times: readonly string[], date: string): Span[] {
  const at = times
    .map((t) => new Date(t))
    .filter((d) => logicalToday(d) === date)
    .map((d) => planMinute(d, date))
    .sort((a, b) => a - b);
  const out: Span[] = [];
  for (const m of at) {
    const last = out.at(-1);
    if (last && m - last.end <= THREAD_RULES.gapMinutes) last.end = m;
    else out.push({ start: m, end: m });
  }
  return out;
}

/** The earliest real time known: the thread's own start, or its first message if that came before. */
function firstTime(t: ClaudeThread): string | null {
  const all = [...(t.startedAt ? [t.startedAt] : []), ...t.times];
  return all.length ? all.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a)) : null;
}

export function dayThread(t: ClaudeThread, date: string): DayThread {
  // a thread can be reopened later; only what happened up to this finish belongs to it here
  const end = t.resolvedAt ? Date.parse(t.resolvedAt) : Infinity;
  const active = activeSpans(
    t.times.filter((x) => Date.parse(x) <= end),
    date,
  );
  const endDay = t.resolvedAt ? threadDate(t.resolvedAt) : null;
  const later = endDay !== null && endDay > date;
  const finished = t.resolvedAt && !later ? planMinute(new Date(t.resolvedAt), date) : null;
  return {
    id: t.id,
    title: t.title,
    project: t.project,
    url: threadUrl(t.projectId, t.id),
    startedAt: firstTime(t),
    resolvedAt: t.resolvedAt,
    at: active[0]?.start ?? finished,
    finished,
    open: t.open && !t.resolvedAt,
    active,
  };
}

/** A day's threads in the order they happened, unknown times last. */
export const dayThreads = (threads: readonly ClaudeThread[], date: string): DayThread[] =>
  threads
    .map((t) => dayThread(t, date))
    .sort(
      (a, b) =>
        (a.at ?? Infinity) - (b.at ?? Infinity) ||
        (a.finished ?? Infinity) - (b.finished ?? Infinity) ||
        a.title.localeCompare(b.title),
    );

/** What's wrong with a thread's times, in plain words, or null when they add up. */
export function threadProblem(t: ClaudeThread, readAt: string): string | null {
  const ms = (s: string) => Date.parse(s);
  const slack = 5 * 60_000;
  if (t.open && t.resolvedAt) return "is both open and finished";
  if (t.resolvedAt && ms(t.resolvedAt) > ms(readAt) + slack) return "finishes after it was read";
  if (t.startedAt && t.resolvedAt && ms(t.startedAt) > ms(t.resolvedAt)) return "finishes before it starts";
  if (t.times.some((x) => ms(x) > ms(readAt) + slack)) return "has a message from after it was read";
  return null;
}
