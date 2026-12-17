import { PLAN_RULES, planClock, type PlanItem } from "@stack/core";

/** Points per hour on the day view, like Calendar. */
export const HOUR = 52;

/** Pixels from 9 AM. */
export const y = (m: number) => ((m - PLAN_RULES.dayStart) * HOUR) / 60;

/** Every hour from 9 AM to 2 AM, in plan minutes. */
export const hourMarks = (): number[] => {
  const out: number[] = [];
  for (let m = PLAN_RULES.dayStart; m <= PLAN_RULES.dayEnd; m += 60) out.push(m);
  return out;
};

/** "1–1:30 PM", "11:30 AM–1 PM" */
export function dashRange(s: number, e: number): string {
  const pm = (m: number) => Math.floor(m / 60) % 24 >= 12;
  const a = planClock(s);
  return `${pm(s) === pm(e) ? a.replace(/ [AP]M$/, "") : a}–${planClock(e)}`;
}

/** "3:40", "12:05": the now chip, always with minutes. */
export function nowChip(m: number): string {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, "0")}`;
}

export type BlockState = "done" | "now" | "past" | "next";

/** How a block looks: ticked, under way, over, or still to come. */
export function blockState(b: PlanItem, minute: number, nowBlock: PlanItem | null): BlockState {
  if (b.done) return "done";
  if (nowBlock === b) return "now";
  if (b.end <= minute) return "past";
  return "next";
}

/** Where a block sits and how much room it has. */
export function blockBox(b: PlanItem): { top: number; height: number; size: "xs" | "row" | "tall" } {
  const top = y(b.start) + 1;
  const height = Math.max(14, y(b.end) - y(b.start) - 2);
  const mins = b.end - b.start;
  return { top, height, size: height < 22 ? "xs" : mins < 60 ? "row" : "tall" };
}
