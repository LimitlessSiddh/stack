import { describe, expect, it } from "vitest";
import {
  MEALS,
  PLAN_RULES,
  planClock,
  planFocus,
  planItems,
  planMinute,
  planProblem,
  planTop,
  planTotals,
  type PlanBlock,
} from "./index.js";

const h = (hour: number, min = 0) => hour * 60 + min;
const block = (start: number, end: number, title: string, extra: Partial<PlanBlock> = {}): PlanBlock => ({
  start,
  end,
  title,
  kind: "task",
  priority: null,
  done: false,
  ...extra,
});

/** Thursday from the demo */
const DAY: PlanBlock[] = [
  block(h(9), h(9, 30), "Pray", { kind: "grat" }),
  block(h(9, 30), h(11, 30), "Flow: landing page", { kind: "work", priority: 1 }),
  block(h(11, 30), h(12, 30), "Gym: push day", { kind: "ex" }),
  block(h(13, 30), h(15), "Film the skit", { kind: "work", priority: 3 }),
  block(h(15), h(17), "Tutoring", { kind: "work", priority: 2 }),
  block(h(22, 30), h(24), "Free time", { kind: "free" }),
];

describe("plan rules", () => {
  it("accepts a normal day", () => {
    expect(planProblem(DAY)).toBeNull();
    expect(planProblem([])).toBeNull();
  });

  it("keeps lunch and dinner blocked", () => {
    expect(planProblem([block(h(12, 30), h(13, 15), "Call")])).toBe(
      "Call runs into lunch (1 PM to 1:30 PM).",
    );
    expect(planProblem([block(h(20), h(21), "Edit")])).toBe("Edit runs into dinner (7:45 PM to 8:30 PM).");
    // touching is fine
    expect(planProblem([block(h(12, 30), h(13), "A"), block(h(13, 30), h(14), "B")])).toBeNull();
  });

  it("keeps blocks inside 9 AM to 2 AM", () => {
    expect(planProblem([block(h(8, 30), h(9, 30), "Early")])).toBe("Early: the day runs 9 AM to 2 AM.");
    expect(planProblem([block(h(25), h(26), "Late")])).toBeNull();
    expect(planProblem([block(h(25, 30), h(26, 30), "Late")])).toBe("Late: the day runs 9 AM to 2 AM.");
  });

  it("refuses overlaps, bad times, blank titles and repeated priorities", () => {
    expect(planProblem([block(h(10), h(11), "A"), block(h(10, 30), h(12), "B")])).toBe("A and B overlap.");
    expect(planProblem([block(h(10), h(10), "A")])).toBe("A needs to end after it starts.");
    expect(planProblem([block(h(10, 2), h(11), "A")])).toBe("A: times go in 5-minute steps.");
    expect(planProblem([block(h(10), h(11), "  ")])).toBe("Every block needs a title.");
    expect(planProblem([block(h(10), h(11), "x".repeat(PLAN_RULES.maxTitle + 1))])).toMatch(/up to 80/);
    expect(
      planProblem([block(h(10), h(11), "A", { priority: 1 }), block(h(11), h(12), "B", { priority: 1 })]),
    ).toBe("Each priority (1, 2, 3) can be used once.");
    expect(planProblem([block(h(10), h(11), "A", { priority: 4 })])).toBe("Priorities are 1, 2 or 3.");
  });

  it("adds the meals in time order", () => {
    const items = planItems(DAY);
    expect(items.filter((i) => i.kind === "meal").map((i) => i.title)).toEqual(MEALS.map((m) => m.title));
    expect(items.map((i) => i.start)).toEqual([...items.map((i) => i.start)].sort((a, b) => a - b));
  });

  it("lists the Top 3 in order", () => {
    expect(planTop(DAY).map((b) => b.title)).toEqual(["Flow: landing page", "Tutoring", "Film the skit"]);
  });
});

describe("plan clock", () => {
  it("counts minutes from the plan day's midnight, past midnight until 4 AM", () => {
    expect(planMinute(new Date(2026, 11, 10, 10, 48), "2026-12-10")).toBe(h(10, 48));
    expect(planMinute(new Date(2026, 11, 11, 1, 30), "2026-12-10")).toBe(h(25, 30));
    expect(planMinute(new Date(2026, 11, 11, 4, 0), "2026-12-10")).toBe(Infinity);
    expect(planMinute(new Date(2026, 11, 9, 23, 0), "2026-12-10")).toBe(-Infinity);
    // across a month end
    expect(planMinute(new Date(2027, 0, 1, 0, 15), "2026-12-31")).toBe(h(24, 15));
  });

  it("writes times the plain way", () => {
    expect(planClock(h(9))).toBe("9 AM");
    expect(planClock(h(19, 45))).toBe("7:45 PM");
    expect(planClock(h(24))).toBe("12 AM");
    expect(planClock(h(26))).toBe("2 AM");
  });
});

describe("now and next", () => {
  const items = planItems(DAY);

  it("shows the block under way and what comes after", () => {
    const f = planFocus(items, h(10, 48));
    expect(f.current?.title).toBe("Flow: landing page");
    expect(f.live).toBe(true);
    expect(f.minutes).toBe(42);
    expect(f.pct).toBe(65);
    expect(f.next?.title).toBe("Gym: push day");
  });

  it("moves on once a block is done", () => {
    const done = planItems(DAY.map((b) => (b.title === "Flow: landing page" ? { ...b, done: true } : b)));
    const f = planFocus(done, h(10, 48));
    expect(f.current?.title).toBe("Gym: push day");
    expect(f.live).toBe(false);
    expect(f.minutes).toBe(42);
  });

  it("counts meals as now, skips free time, and ends empty", () => {
    expect(planFocus(items, h(13, 10)).current?.title).toBe("Lunch");
    expect(planFocus(items, h(22, 45)).current).toBeNull();
    expect(planFocus(planItems([]), h(12)).current?.title).toBe("Lunch");
  });

  it("an unfinished block that already ended is skipped", () => {
    expect(planFocus(items, h(12, 40)).current?.title).toBe("Lunch");
  });
});

describe("plan totals", () => {
  it("adds up each pillar and says if the plan covers all three", () => {
    const t = planTotals(planItems(DAY), "2026-12-16");
    expect(t.workMinutes).toBe(h(5, 30));
    expect(t.exMinutes).toBe(60);
    expect(t.gratBlocks).toBe(1);
    expect(t.blocks).toBe(5);
    expect(t.coversPillars).toBe(true);
  });

  it("needs 4 hours of work, 20 minutes of workout and one gratitude", () => {
    const noGrat = planTotals(planItems(DAY.filter((b) => b.kind !== "grat")), "2026-12-16");
    expect(noGrat.coversPillars).toBe(false);
    const short = planTotals(planItems(DAY.filter((b) => b.title !== "Tutoring")), "2026-12-16");
    expect(short.workMinutes).toBe(h(3, 30));
    expect(short.coversPillars).toBe(false);
  });

  it("counts what's done", () => {
    const t = planTotals(
      planItems(DAY.map((b) => (b.kind === "work" ? { ...b, done: true } : b))),
      "2026-12-16",
    );
    expect(t.workDone).toBe(h(5, 30));
    expect(t.doneBlocks).toBe(3);
  });
});
