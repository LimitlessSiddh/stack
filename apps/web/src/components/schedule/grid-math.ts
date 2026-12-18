/**
 * The maths behind editing the schedule by hand: where a drag lands, how far an edge can go, what a
 * click on open time makes. Pure functions over plan minutes, so the desktop grid and the phone
 * timeline share them and tests cover them. Every result fits the day: no overlaps, no meals.
 */
import {
  PLAN_RULES,
  nearestFit,
  openSpans,
  snapMinute,
  spanAt,
  type PlanBlock,
  type Span,
} from "@stack/core";

const { dayStart, dayEnd, step } = PLAN_RULES;

/** Plan minute at `px` pixels below 9 AM. */
export const minuteAt = (px: number, hourPx: number) => dayStart + (px / hourPx) * 60;
/** Pixels below 9 AM for plan minute `m`. */
export const pxAt = (m: number, hourPx: number) => ((m - dayStart) * hourPx) / 60;

/** What a press on the grid turns into once it moves. */
export type Gesture =
  /** drag a block; `grab` is how far into the block it was picked up, in minutes */
  | { kind: "move"; id: number; grab: number }
  /** drag the top or bottom edge */
  | { kind: "start" | "end"; id: number }
  /** drag across open time to make a block */
  | { kind: "create"; anchor: number };

/** A click on open time makes a block this long, cut to the gap. */
export const CLICK_LENGTH = 30;
/** Clicks land on quarter hours, like Calendar. */
const CLICK_STEP = 15;
/** The shortest block a drag makes. */
const MIN_DRAG = 15;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** The open stretch a block sits in once it's taken out of the day. */
function roomFor(blocks: readonly PlanBlock[], b: PlanBlock): Span {
  return (
    openSpans(blocks, b.id).find((s) => s.start <= b.start && b.end <= s.end) ?? {
      start: b.start,
      end: b.end,
    }
  );
}

/** Where a gesture puts its block with the pointer at `minute`. Null when it can't go anywhere. */
export function dragSpan(blocks: readonly PlanBlock[], g: Gesture, minute: number): Span | null {
  if (g.kind === "create") {
    const gap = spanAt(openSpans(blocks), g.anchor);
    if (!gap) return null;
    const a = clamp(Math.floor(g.anchor / step) * step, gap.start, gap.end);
    const b = clamp(snapMinute(minute), gap.start, gap.end);
    let lo = Math.min(a, b);
    let hi = Math.max(a, b);
    if (hi - lo < MIN_DRAG) {
      // a short drag still makes a usable block, growing the way the pointer went
      if (b >= a) hi = Math.min(lo + MIN_DRAG, gap.end);
      else lo = Math.max(hi - MIN_DRAG, gap.start);
    }
    return hi - lo >= PLAN_RULES.minMinutes ? { start: lo, end: hi } : null;
  }
  const b = blocks.find((x) => x.id === g.id);
  if (!b) return null;
  if (g.kind === "move") {
    const length = b.end - b.start;
    const start = nearestFit(openSpans(blocks, b.id), minute - g.grab, length);
    return start === null ? null : { start, end: start + length };
  }
  const room = roomFor(blocks, b);
  const m = snapMinute(minute);
  return g.kind === "start"
    ? { start: clamp(m, room.start, b.end - step), end: b.end }
    : { start: b.start, end: clamp(m, b.start + step, room.end) };
}

/** The block a click on open time at `minute` makes: a half hour from the quarter hour, cut to fit. */
export function clickSpan(blocks: readonly PlanBlock[], minute: number, length = CLICK_LENGTH): Span | null {
  const gap = spanAt(openSpans(blocks), minute);
  if (!gap) return null;
  const start = clamp(Math.floor(minute / CLICK_STEP) * CLICK_STEP, gap.start, gap.end - step);
  const end = Math.min(start + length, gap.end);
  return end - start >= PLAN_RULES.minMinutes ? { start, end } : null;
}

/**
 * A keyboard nudge: move the block (or just its end) by `delta` minutes. Stops at neighbours and
 * meals instead of jumping over them. Null when it can't move that way.
 */
export function nudgeSpan(
  blocks: readonly PlanBlock[],
  id: number,
  delta: number,
  edge: "move" | "end",
): Span | null {
  const b = blocks.find((x) => x.id === id);
  if (!b) return null;
  const room = roomFor(blocks, b);
  if (edge === "end") {
    const end = clamp(b.end + delta, b.start + step, room.end);
    return end === b.end ? null : { start: b.start, end };
  }
  const length = b.end - b.start;
  const start = clamp(b.start + delta, room.start, room.end - length);
  return start === b.start ? null : { start, end: start + length };
}

/** Same place as before? Then a drop changes nothing and saves nothing. */
export const sameSpan = (a: Span, b: Span) => a.start === b.start && a.end === b.end;

/** Every hour line from 9 AM to 2 AM. */
export const hourLines = (): number[] => {
  const out: number[] = [];
  for (let m = dayStart; m <= dayEnd; m += 60) out.push(m);
  return out;
};

/** "1h 30m", "45m", "2h" */
export function lengthLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
}
