/**
 * Where finished threads go beside the schedule. Threads are often minutes long and several finish at
 * once, so a box drawn to scale couldn't hold a title. Each thread gets two things instead: a thin bar
 * at its exact times, and a label that sits as close as it can without touching the next one.
 */
import { PLAN_RULES, planClock, type DayThread, type Span } from "@stack/core";
import { MONTHS } from "../../format.js";
import { pxAt } from "./grid-math.js";

const { dayStart, dayEnd } = PLAN_RULES;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** The shortest a bar is drawn, so a one-message thread can still be seen. */
export const MIN_BAR = 4;

export interface Bar {
  id: string;
  top: number;
  height: number;
  /** 0 is next to the labels; threads under way at the same time step away from them */
  col: number;
}
export interface Label {
  thread: DayThread;
  top: number;
  /** where its time is on the grid */
  mark: number;
}
export interface ThreadLayout {
  bars: Bar[];
  /** from a thread's first stretch to its last, when it has more than one */
  links: Bar[];
  cols: number;
  labels: Label[];
  /** taller than the day only when there are more labels than the day can hold */
  height: number;
  /** threads with no known time */
  unknown: DayThread[];
}

/** The part of a stretch that's on the grid, or null when it's all before 9 AM or after 2 AM. */
function onGrid(s: Span): Span | null {
  if (s.end < dayStart || s.start > dayEnd) return null;
  return { start: Math.max(s.start, dayStart), end: Math.min(s.end, dayEnd) };
}

export function layoutThreads(
  threads: readonly DayThread[],
  hourPx: number,
  labelPx: number,
  /** from a label's top to the middle of its title, which lines up with the time */
  anchor: number,
): ThreadLayout {
  const day = pxAt(dayEnd, hourPx);
  const timed = threads.filter((t) => t.at !== null);

  // each thread keeps one column from its first stretch to its last, so the line between them is its own
  const bars: Bar[] = [];
  const links: Bar[] = [];
  const ends: number[] = [];
  for (const t of timed) {
    const spans = t.active.length ? t.active : [{ start: t.at!, end: t.at! }];
    const own = spans.flatMap((s) => {
      const g = onGrid(s);
      if (!g) return [];
      const height = Math.max(MIN_BAR, pxAt(g.end, hourPx) - pxAt(g.start, hourPx));
      return [{ id: t.id, top: Math.min(pxAt(g.start, hourPx), day - height), height }];
    });
    if (!own.length) continue;
    const top = own[0]!.top;
    const end = own.at(-1)!.top + own.at(-1)!.height;
    const free = ends.findIndex((e) => e <= top);
    const col = free === -1 ? ends.length : free;
    ends[col] = end;
    bars.push(...own.map((b) => ({ ...b, col })));
    if (own.length > 1) links.push({ id: t.id, top, height: end - top, col });
  }

  const height = Math.max(day, timed.length * labelPx);
  const labels: Label[] = timed.map((thread) => {
    const mark = clamp(pxAt(thread.at!, hourPx), 0, day);
    return { thread, mark, top: Math.max(0, mark - anchor) };
  });
  // push down off the label above, then back up off the end of the day
  for (let i = 1; i < labels.length; i++)
    labels[i]!.top = Math.max(labels[i]!.top, labels[i - 1]!.top + labelPx);
  let floor = height;
  for (let i = labels.length - 1; i >= 0; i--) {
    labels[i]!.top = Math.min(labels[i]!.top, floor - labelPx);
    floor = labels[i]!.top;
  }
  return { bars, links, cols: ends.length, labels, height, unknown: threads.filter((t) => t.at === null) };
}

/** "Dec 14" from a date key */
export const dayLabel = (key: string) => {
  const [, m, d] = key.split("-").map(Number);
  return `${MONTHS[m! - 1]!.slice(0, 3)} ${d}`;
};

/** "Dec 14, 6:27 PM" in local time */
export const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}, ${planClock(d.getHours() * 60 + d.getMinutes())}`;
};

/** The line under a title: when it started and when it finished, never how long. */
export function threadLine(t: DayThread): string {
  if (t.at === null) return "Time unknown";
  const start = t.startedOn ? `Started ${dayLabel(t.startedOn)}` : planClock(t.at);
  if (t.finished === null) return `${start} · finish time unknown`;
  if (!t.startedOn && t.finished - t.at < 1) return `Finished ${planClock(t.finished)}`;
  return `${start} · finished ${planClock(t.finished)}`;
}

/** What the page says when a day has no threads to show. Null when the day is still ahead. */
export function threadsNote(
  date: string,
  today: string,
  readAt: string | null,
  readTime: string,
): string | null {
  if (date > today) return null;
  if (date === today) return `Finished threads show up here after ${readTime}`;
  return readAt ? "No threads finished" : "Threads weren't read for this day";
}
