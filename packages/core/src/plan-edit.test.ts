import { describe, expect, it } from "vitest";
import {
  PLAN_RULES,
  firstOpenSlot,
  nearestFit,
  openSpans,
  planProblem,
  snapMinute,
  spanAt,
  withBlock,
  withEdit,
  withoutBlock,
  type PlanBlock,
} from "./index.js";

const h = (hour: number, min = 0) => hour * 60 + min;
const block = (
  id: number,
  start: number,
  end: number,
  title: string,
  extra: Partial<PlanBlock> = {},
): PlanBlock => ({
  id,
  start,
  end,
  title,
  kind: "task",
  priority: null,
  done: false,
  ...extra,
});
const DAY = [
  block(1, h(9), h(10), "Flow", { kind: "work", priority: 1 }),
  block(2, h(11), h(12), "Gym", { kind: "ex" }),
  block(3, h(15), h(17), "Tutoring", { kind: "work", priority: 2 }),
];

describe("editing a plan by hand", () => {
  it("adds a block in time order", () => {
    const next = withBlock(DAY, {
      start: h(10),
      end: h(11),
      title: "  Emails ",
      kind: "task",
      priority: null,
    });
    expect(next.map((b) => b.title)).toEqual(["Flow", "Emails", "Gym", "Tutoring"]);
    expect(next[1]!.done).toBe(false);
    expect(next[1]!.id).toBeUndefined();
    expect(planProblem(next)).toBeNull();
  });

  it("hands a Top 3 spot to the new block instead of failing", () => {
    const next = withBlock(DAY, { start: h(10), end: h(11), title: "Pitch deck", kind: "work", priority: 1 });
    expect(next.find((b) => b.title === "Flow")!.priority).toBeNull();
    expect(next.find((b) => b.title === "Pitch deck")!.priority).toBe(1);
    expect(planProblem(next)).toBeNull();
  });

  it("edits one block and keeps the rest", () => {
    const next = withEdit(DAY, 2, { start: h(16, 30), end: h(18), title: "Gym: legs" });
    expect(next.map((b) => b.title)).toEqual(["Flow", "Tutoring", "Gym: legs"]);
    expect(next[2]).toMatchObject({ id: 2, kind: "ex", start: h(16, 30) });
    // overlap with tutoring is for planProblem to catch
    expect(planProblem(next)).toMatch(/overlap/);
  });

  it("moves a Top 3 spot between blocks", () => {
    const next = withEdit(DAY, 3, { priority: 1 });
    expect(next.find((b) => b.id === 1)!.priority).toBeNull();
    expect(next.find((b) => b.id === 3)!.priority).toBe(1);
    // keeping your own spot doesn't clear it
    expect(withEdit(DAY, 1, { priority: 1 }).find((b) => b.id === 1)!.priority).toBe(1);
  });

  it("leaves the day alone for an unknown block", () => {
    expect(withEdit(DAY, 99, { title: "x" })).toEqual(DAY);
    expect(withoutBlock(DAY, 99)).toEqual(DAY);
    expect(withoutBlock(DAY, 2).map((b) => b.id)).toEqual([1, 3]);
  });

  it("snaps to 5-minute marks", () => {
    expect(snapMinute(h(9, 2))).toBe(h(9));
    expect(snapMinute(h(9, 3))).toBe(h(9, 5));
  });
});

describe("open time", () => {
  it("lists the gaps around blocks and meals", () => {
    expect(openSpans(DAY)).toEqual([
      { start: h(10), end: h(11) },
      { start: h(12), end: h(13) },
      { start: h(13, 30), end: h(15) },
      { start: h(17), end: h(19, 45) },
      { start: h(20, 30), end: PLAN_RULES.dayEnd },
    ]);
  });

  it("can leave out the block being moved", () => {
    expect(openSpans(DAY, 2)[0]).toEqual({ start: h(10), end: h(13) });
  });

  it("drops a block on the closest free spot", () => {
    const spans = openSpans(DAY, 2);
    // dropped where it fits
    expect(nearestFit(spans, h(10, 3), 60)).toBe(h(10, 5));
    // dropped half into lunch: slides up to end at 1 PM
    expect(nearestFit(spans, h(12, 30), 60)).toBe(h(12));
    // dropped on tutoring: jumps to the closest side that fits
    expect(nearestFit(spans, h(15, 30), 60)).toBe(h(14));
    expect(nearestFit(spans, h(16, 50), 60)).toBe(h(17));
    // nothing that long fits anywhere
    expect(nearestFit(spans, h(10), 20 * 60)).toBeNull();
  });

  it("finds the gap under a minute", () => {
    const spans = openSpans(DAY);
    expect(spanAt(spans, h(10, 30))).toEqual({ start: h(10), end: h(11) });
    expect(spanAt(spans, h(9, 30))).toBeUndefined();
    expect(spanAt(spans, h(13, 10))).toBeUndefined();
  });

  it("finds the next open slot for a new block", () => {
    expect(firstOpenSlot(DAY, 60, h(9))).toEqual({ start: h(10), end: h(11) });
    expect(firstOpenSlot(DAY, 90, h(9))).toEqual({ start: h(13, 30), end: h(15) });
    // starts from now, rounded up to 5 minutes
    expect(firstOpenSlot(DAY, 30, h(17, 2))).toEqual({ start: h(17, 5), end: h(17, 35) });
    // before 9 AM counts from 9 AM
    expect(firstOpenSlot([], 30, h(7))).toEqual({ start: h(9), end: h(9, 30) });
  });

  it("falls back to the longest gap left, then to nothing", () => {
    const late = [block(1, h(20, 30), h(25, 30), "Late shift")];
    expect(firstOpenSlot(late, 60, h(25))).toEqual({ start: h(25, 30), end: h(26) });
    const full = [block(1, h(20, 30), h(26), "All night")];
    expect(firstOpenSlot(full, 30, h(21))).toBeNull();
  });
});
