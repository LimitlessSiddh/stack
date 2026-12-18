import { describe, expect, it } from "vitest";
import { PLAN_RULES, planProblem, type PlanBlock } from "@stack/core";
import { clickSpan, dragSpan, lengthLabel, minuteAt, nudgeSpan, pxAt, sameSpan } from "./grid-math.js";

const h = (hour: number, min = 0) => hour * 60 + min;
const block = (id: number, start: number, end: number, title = `b${id}`): PlanBlock => ({
  id,
  start,
  end,
  title,
  kind: "task",
  priority: null,
  done: false,
});
const DAY = [block(1, h(9), h(10)), block(2, h(11), h(12)), block(3, h(15), h(17))];
/** the day with one block moved, for checking results against the real rules */
const apply = (id: number, s: { start: number; end: number }) =>
  DAY.map((b) => (b.id === id ? { ...b, ...s } : b));

describe("grid geometry", () => {
  it("turns pixels into plan minutes and back", () => {
    expect(minuteAt(0, 56)).toBe(PLAN_RULES.dayStart);
    expect(minuteAt(84, 56)).toBe(h(10, 30));
    expect(pxAt(h(10, 30), 56)).toBe(84);
  });
});

describe("dragging a block", () => {
  it("moves it with the pointer, snapped to 5 minutes", () => {
    // picked up 10 minutes in, pointer at 10:22 → starts at 10:10 (snapped from 10:12)
    expect(dragSpan(DAY, { kind: "move", id: 2, grab: 10 }, h(10, 22))).toEqual({
      start: h(10, 10),
      end: h(11, 10),
    });
  });

  it("never overlaps: it slides to the closest free spot", () => {
    const into = dragSpan(DAY, { kind: "move", id: 2, grab: 0 }, h(15, 20))!;
    expect(into).toEqual({ start: h(14), end: h(15) });
    expect(planProblem(apply(2, into))).toBeNull();
    const lunch = dragSpan(DAY, { kind: "move", id: 2, grab: 30 }, h(13, 10))!;
    expect(planProblem(apply(2, lunch))).toBeNull();
  });

  it("stays inside 9 AM to 2 AM", () => {
    expect(dragSpan(DAY, { kind: "move", id: 3, grab: 0 }, h(27))).toEqual({ start: h(24), end: h(26) });
    expect(dragSpan(DAY, { kind: "move", id: 1, grab: 0 }, h(6))).toEqual({ start: h(9), end: h(10) });
  });

  it("resizes from either edge up to its neighbours", () => {
    expect(dragSpan(DAY, { kind: "end", id: 2 }, h(12, 40))).toEqual({ start: h(11), end: h(12, 40) });
    // the end stops at lunch
    expect(dragSpan(DAY, { kind: "end", id: 2 }, h(14))).toEqual({ start: h(11), end: h(13) });
    // the top stops at the block above
    expect(dragSpan(DAY, { kind: "start", id: 2 }, h(9, 30))).toEqual({ start: h(10), end: h(12) });
    // never shorter than 5 minutes
    expect(dragSpan(DAY, { kind: "start", id: 2 }, h(12, 30))).toEqual({ start: h(11, 55), end: h(12) });
    expect(dragSpan(DAY, { kind: "end", id: 2 }, h(10))).toEqual({ start: h(11), end: h(11, 5) });
  });

  it("does nothing for a block that's gone", () => {
    expect(dragSpan(DAY, { kind: "move", id: 9, grab: 0 }, h(12))).toBeNull();
  });
});

describe("making a block on open time", () => {
  it("drags out a block either way, cut to the gap", () => {
    expect(dragSpan(DAY, { kind: "create", anchor: h(17, 2) }, h(18, 31))).toEqual({
      start: h(17),
      end: h(18, 30),
    });
    expect(dragSpan(DAY, { kind: "create", anchor: h(18, 30) }, h(17, 30))).toEqual({
      start: h(17, 30),
      end: h(18, 30),
    });
    // can't run into dinner
    expect(dragSpan(DAY, { kind: "create", anchor: h(19) }, h(21))).toEqual({ start: h(19), end: h(19, 45) });
  });

  it("makes at least 15 minutes from a tiny drag", () => {
    expect(dragSpan(DAY, { kind: "create", anchor: h(17) }, h(17, 2))).toEqual({
      start: h(17),
      end: h(17, 15),
    });
    expect(dragSpan(DAY, { kind: "create", anchor: h(17, 30) }, h(17, 27))).toEqual({
      start: h(17, 15),
      end: h(17, 30),
    });
  });

  it("can't start on a block or a meal", () => {
    expect(dragSpan(DAY, { kind: "create", anchor: h(9, 30) }, h(10, 30))).toBeNull();
    expect(dragSpan(DAY, { kind: "create", anchor: h(13, 10) }, h(14))).toBeNull();
  });

  it("clicks make a half hour from the quarter hour", () => {
    expect(clickSpan(DAY, h(17, 20))).toEqual({ start: h(17, 15), end: h(17, 45) });
    // a 20-minute gap before tutoring
    expect(clickSpan([block(1, h(14, 50), h(16))], h(14, 40))).toEqual({ start: h(14, 30), end: h(14, 50) });
    expect(clickSpan(DAY, h(11, 30))).toBeNull();
  });
});

describe("keyboard nudges", () => {
  it("moves by the step and stops at neighbours", () => {
    expect(nudgeSpan(DAY, 2, 5, "move")).toEqual({ start: h(11, 5), end: h(12, 5) });
    expect(nudgeSpan(DAY, 2, 120, "move")).toEqual({ start: h(12), end: h(13) });
    expect(nudgeSpan(DAY, 1, -5, "move")).toBeNull();
  });

  it("stretches and shrinks the end", () => {
    expect(nudgeSpan(DAY, 2, 15, "end")).toEqual({ start: h(11), end: h(12, 15) });
    expect(nudgeSpan(DAY, 2, -120, "end")).toEqual({ start: h(11), end: h(11, 5) });
  });
});

describe("labels", () => {
  it("reads lengths plainly", () => {
    expect(lengthLabel(45)).toBe("45m");
    expect(lengthLabel(120)).toBe("2h");
    expect(lengthLabel(95)).toBe("1h 35m");
    expect(sameSpan({ start: 1, end: 2 }, { start: 1, end: 2 })).toBe(true);
  });
});
