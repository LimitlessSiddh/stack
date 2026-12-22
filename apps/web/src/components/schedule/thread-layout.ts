/**
 * Where finished threads go beside the schedule. Threads are often minutes long and several finish at
 * once, so a box drawn to scale couldn't hold a title. Each thread gets a thin bar at its exact times,
 * a label that sits as close as it can without touching the next one, and a line between the two.
 *
 * Lines only run straight across or straight down, and never cross or share a path. Threads that came
 * and went at the same moment share one bar and one line that branches to each label.
 */
import { PLAN_RULES, planClock, type DayThread, type Span } from "@stack/core";
import { MONTHS } from "../../format.js";
import { pxAt } from "./grid-math.js";

const { dayStart, dayEnd } = PLAN_RULES;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** The shortest a bar is drawn, so a one-message thread can still be seen. */
export const MIN_BAR = 4;
/** Brief threads that start within this many pixels are one moment. Also the least air between bars. */
const MOMENT = 8;
/** A label this close to its time takes a straight line instead of a tiny step. */
const SNAP = 6;

export interface Bar {
  /** more than one when brief threads share a moment */
  ids: string[];
  top: number;
  height: number;
  /** 0 is next to the labels; a thread still running when a later one starts steps away from them */
  col: number;
}
export interface Label {
  thread: DayThread;
  top: number;
}
/** The line from a bar to one label: across at `from`, down or up in its lane, across at `to`. */
export interface Lead {
  id: string;
  col: number;
  /** the top of the bar it starts at */
  top: number;
  from: number;
  to: number;
  /** 0 is nearest the bars */
  lane: number;
}
export interface ThreadLayout {
  bars: Bar[];
  /** from a thread's first stretch to its last, when it has more than one */
  links: Bar[];
  leads: Lead[];
  cols: number;
  lanes: number;
  labels: Label[];
  /** taller than the day only when there are more labels than the day can hold */
  height: number;
  /** threads with no known time */
  unknown: DayThread[];
}

/** Threads drawn with one bar and one line: a moment's brief threads, or a single longer one. */
interface Group {
  threads: DayThread[];
  spans: { top: number; end: number }[];
  top: number;
  end: number;
  /** where the line leaves the bar */
  from: number;
  col: number;
  lane: number;
}

/** A thread's stretches in pixels, cut to the grid. Empty when it was all before 9 AM or after 2 AM. */
function spansOf(t: DayThread, hourPx: number): Group["spans"] {
  const day = pxAt(dayEnd, hourPx);
  const spans: Span[] = t.active.length ? t.active : [{ start: t.at!, end: t.at! }];
  return spans
    .filter((s) => s.end >= dayStart && s.start <= dayEnd)
    .map((s) => {
      const top = Math.min(pxAt(Math.max(s.start, dayStart), hourPx), day - MIN_BAR);
      return { top, end: Math.max(top + MIN_BAR, pxAt(Math.min(s.end, dayEnd), hourPx)) };
    });
}

function groupThreads(timed: readonly DayThread[], hourPx: number): Group[] {
  const brief = (g: Group) => g.spans.length > 0 && g.end - g.top <= MOMENT * 2;
  const groups: Group[] = [];
  for (const t of timed) {
    const spans = spansOf(t, hourPx);
    const at = clamp(pxAt(t.at!, hourPx), 0, pxAt(dayEnd, hourPx) - MIN_BAR);
    const top = spans[0]?.top ?? at;
    const g: Group = { threads: [t], spans, top, end: spans.at(-1)?.end ?? at, from: 0, col: 0, lane: 0 };
    const last = groups.at(-1);
    if (last && brief(last) && brief(g) && g.top - last.top <= MOMENT) {
      last.threads.push(t);
      last.end = Math.max(last.end, g.end);
      last.spans = [{ top: last.top, end: last.end }];
    } else groups.push(g);
  }
  // from the end of the day back: a line leaves at the top of its bar, or just above it when the next
  // one starts too close to pass
  let next = Infinity;
  for (const g of [...groups].reverse()) {
    g.from = Math.min(g.top + MIN_BAR / 2, next - MIN_BAR);
    next = g.from;
  }
  // and whatever is still running when a later one starts moves outside it,
  // so a line never has to pass through another bar
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]!;
    for (const later of groups.slice(i + 1))
      if (later.from < g.end + MOMENT) g.col = Math.max(g.col, later.col + 1);
  }
  return groups;
}

export function layoutThreads(
  threads: readonly DayThread[],
  hourPx: number,
  labelPx: number,
  /** from a label's top to the middle of its title, which lines up with the time */
  anchor: number,
): ThreadLayout {
  const timed = threads.filter((t) => t.at !== null);
  const groups = groupThreads(timed, hourPx);
  const height = Math.max(pxAt(dayEnd, hourPx), timed.length * labelPx);

  const labels: Label[] = groups.flatMap((g) =>
    g.threads.map((thread) => ({ thread, top: Math.max(0, g.from - anchor) })),
  );
  // push down off the label above, then back up off the end of the day
  for (let i = 1; i < labels.length; i++)
    labels[i]!.top = Math.max(labels[i]!.top, labels[i - 1]!.top + labelPx);
  let floor = height;
  for (let i = labels.length - 1; i >= 0; i--) {
    labels[i]!.top = Math.min(labels[i]!.top, floor - labelPx);
    floor = labels[i]!.top;
  }

  // where each group's line leaves its bar, and the labels it goes to
  let n = 0;
  const runs = groups.map((g) => {
    const { from } = g;
    const to = g.threads.map(() => {
      const y = labels[n++]!.top + anchor;
      return Math.abs(y - from) <= SNAP ? from : y;
    });
    return { g, from, to, lo: Math.min(from, ...to), hi: Math.max(from, ...to) };
  });
  // two lines side by side: the one that branches off past the other's turn takes the lane outside it
  for (let pass = 0, moved = true; moved && pass < runs.length; pass++) {
    moved = false;
    const outside = (a: Group, b: Group) => {
      if (a.lane > b.lane) return;
      a.lane = b.lane + 1;
      moved = true;
    };
    runs.forEach((a, i) => {
      for (const b of runs.slice(i + 1)) {
        if (a.hi > a.from && b.from <= a.hi + MIN_BAR) outside(a.g, b.g);
        else if (b.lo < b.from && b.lo <= a.from + MIN_BAR) outside(b.g, a.g);
      }
    });
  }

  const bars: Bar[] = [];
  const links: Bar[] = [];
  for (const { threads: ts, spans, top, end, col } of groups) {
    const ids = ts.map((t) => t.id);
    bars.push(...spans.map((s) => ({ ids, top: s.top, height: s.end - s.top, col })));
    if (spans.length > 1) links.push({ ids, top, height: end - top, col });
  }
  return {
    bars,
    links,
    leads: runs.flatMap(({ g, from, to }) =>
      g.threads.map((t, i) => ({ id: t.id, col: g.col, top: g.top, from, to: to[i]!, lane: g.lane })),
    ),
    cols: Math.max(0, ...groups.map((g) => g.col + 1)),
    lanes: Math.max(0, ...groups.map((g) => g.lane + 1)),
    labels,
    height,
    unknown: threads.filter((t) => t.at === null),
  };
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
