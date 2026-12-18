import { describe, expect, it } from "vitest";
import type { PlanItem } from "@stack/core";
import { blockBox, blockState, dashRange, hourMarks, nowChip, y } from "./timelineMath.js";

const b = (start: number, end: number, extra: Partial<PlanItem> = {}): PlanItem => ({
  start,
  end,
  title: "x",
  kind: "work",
  priority: null,
  done: false,
  ...extra,
});

describe("today timeline", () => {
  it("puts 9 AM at the top and 52 points to the hour", () => {
    expect(y(540)).toBe(0);
    expect(y(600)).toBe(52);
    expect(hourMarks()).toHaveLength(18);
    expect(hourMarks().at(-1)).toBe(26 * 60);
  });
  it("writes ranges like Calendar", () => {
    expect(dashRange(780, 810)).toBe("1–1:30 PM");
    expect(dashRange(690, 780)).toBe("11:30 AM–1 PM");
    expect(dashRange(1410, 1500)).toBe("11:30 PM–1 AM");
  });
  it("always shows minutes on the now chip", () => {
    expect(nowChip(940)).toBe("3:40");
    expect(nowChip(960)).toBe("4:00");
    expect(nowChip(1445)).toBe("12:05");
  });
  it("tells done, now, past and next apart", () => {
    const now = b(900, 960);
    expect(blockState(b(600, 660, { done: true }), 930, now)).toBe("done");
    expect(blockState(now, 930, now)).toBe("now");
    expect(blockState(b(600, 660), 930, now)).toBe("past");
    expect(blockState(b(1000, 1060), 930, now)).toBe("next");
  });
  it("sizes blocks by length", () => {
    expect(blockBox(b(540, 570)).size).toBe("row");
    expect(blockBox(b(540, 600)).size).toBe("tall");
    expect(blockBox(b(540, 550)).size).toBe("xs");
    expect(blockBox(b(540, 545)).height).toBe(14);
  });
});
