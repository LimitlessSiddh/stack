import { describe, expect, it } from "vitest";
import { addTimed, liveMinutes, splitTimed, timerEnd, timerLabelProblem } from "./timer.js";
import { fmtHours } from "./summary.js";
import { validateDay } from "./rules.js";

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const work = (label: string, amount: number) => ({ pillar: "work" as const, label, amount });

describe("work timer", () => {
  it("keeps a normal session on its day", () => {
    expect(splitTimed(at(14, 9), at(14, 10, 23))).toEqual([{ date: "2026-12-14", minutes: 83 }]);
  });
  it("counts past midnight for the day before, until the 4 AM lock", () => {
    expect(splitTimed(at(14, 23), at(15, 1, 30))).toEqual([{ date: "2026-12-14", minutes: 150 }]);
  });
  it("splits a session that crosses the 4 AM lock", () => {
    expect(splitTimed(at(15, 3), at(15, 5, 15))).toEqual([
      { date: "2026-12-14", minutes: 60 },
      { date: "2026-12-15", minutes: 75 },
    ]);
  });
  it("drops less than a minute", () => {
    expect(splitTimed(at(14, 9), new Date(at(14, 9).getTime() + 20_000))).toEqual([]);
  });
  it("stops a forgotten timer at 12 hours", () => {
    const t = { label: "Flow", startedAt: at(14, 8).toISOString() };
    expect(timerEnd(t, at(14, 10))).toEqual({ end: at(14, 10), capped: false });
    expect(timerEnd(t, at(15, 9))).toEqual({ end: at(14, 20), capped: true });
  });
  it("counts live minutes for one day only", () => {
    const t = { label: "Flow", startedAt: at(15, 3).toISOString() };
    expect(liveMinutes(t, "2026-12-14", at(15, 5))).toBe(60);
    expect(liveMinutes(t, "2026-12-15", at(15, 5))).toBe(60);
    expect(liveMinutes(null, "2026-12-15", at(15, 5))).toBe(0);
  });
  it("adds onto the entry with the same name, or a new one", () => {
    const a = addTimed([work("Tutoring", 2)], "tutoring", 45);
    expect(a).toEqual({ entries: [work("Tutoring", 165 / 60)], added: 45 });
    const b = addTimed([work("Tutoring", 2)], "Flow", 83);
    expect(b.entries[1]).toEqual(work("Flow", 83 / 60));
    expect(validateDay({ entries: b.entries, diary: "" })).toEqual([]);
  });
  it("never goes over the day or entry limits", () => {
    expect(addTimed([work("A", 16), work("B", 3.5)], "C", 90).added).toBe(30);
    expect(addTimed([work("A", 15.5)], "A", 90).added).toBe(30);
    expect(addTimed([work("A", 16), work("B", 4)], "C", 90)).toEqual({
      entries: [work("A", 16), work("B", 4)],
      added: 0,
    });
  });
  it("needs a name", () => {
    expect(timerLabelProblem("  ")).not.toBeNull();
    expect(timerLabelProblem("Flow")).toBeNull();
  });
  it("shows timed hours in hours and minutes", () => {
    expect(fmtHours(83 / 60)).toBe("1 h 23");
    expect(fmtHours(1.5)).toBe("1.5 h");
    expect(fmtHours(0.25)).toBe("15 min");
  });
});
