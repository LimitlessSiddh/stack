import { describe, expect, it } from "vitest";
import { FOCUS_RULES, addDays, focusStats, isFocusDay, type DayLog, type Entry } from "./index.js";

const work = (amount: number, label = "Flow"): Entry => ({ pillar: "work", label, amount });
const ex = (amount: number): Entry => ({ pillar: "ex", label: "Gym", amount });
const log = (date: string, entries: Entry[], extra: Partial<DayLog> = {}): DayLog => ({
  date,
  entries,
  diary: "",
  rest: null,
  editedAt: null,
  summary: null,
  summaryAt: null,
  summaryHash: null,
  ...extra,
});
const START = "2026-12-07";

describe("focus", () => {
  it("is a focus day at 4 hours of work, with entries adding up", () => {
    expect(isFocusDay(log(START, [work(4)]))).toBe(true);
    expect(isFocusDay(log(START, [work(2, "Tutoring"), work(2)]))).toBe(true);
    expect(isFocusDay(log(START, [work(3.5)]))).toBe(false);
    expect(isFocusDay(log(START, [work(3.5), ex(60)]))).toBe(false);
  });

  it("never counts a rest day", () => {
    expect(isFocusDay(log(START, [work(6)], { rest: "Sick" }))).toBe(false);
  });

  it("levels up once per focus day, however many hours", () => {
    const f = focusStats([log("2026-12-07", [work(4)]), log("2026-12-08", [work(10)])], START, "2026-12-09");
    expect(f.level).toBe(2);
    expect(f.days).toBe(2);
  });

  it("starts at 0", () => {
    expect(focusStats([], START, START)).toEqual({
      level: 0,
      days: 0,
      todayHours: 0,
      today: false,
      streak: 0,
      last: null,
    });
  });

  it("ignores days before the start and after today", () => {
    const f = focusStats(
      [log("2026-12-06", [work(5)]), log("2026-12-07", [work(5)]), log("2026-12-10", [work(5)])],
      START,
      "2026-12-09",
    );
    expect(f.days).toBe(1);
    expect(f.last).toBe("2026-12-07");
  });

  it("levels up today the moment work reaches 4 hours", () => {
    const before = focusStats([log("2026-12-09", [work(3)])], START, "2026-12-09");
    expect(before).toMatchObject({ level: 0, today: false, todayHours: 3 });
    const after = focusStats([log("2026-12-09", [work(3), work(1)])], START, "2026-12-09");
    expect(after).toMatchObject({ level: 1, today: true, todayHours: 4 });
  });

  it("counts a streak through today, or through yesterday while today is open", () => {
    const logs = [
      log("2026-12-07", [work(4)]),
      log("2026-12-08", [work(1)]),
      log("2026-12-09", [work(4)]),
      log("2026-12-10", [work(4)]),
    ];
    expect(focusStats(logs, START, "2026-12-10").streak).toBe(2);
    expect(focusStats(logs, START, "2026-12-11").streak).toBe(2);
    expect(focusStats(logs, START, "2026-12-12").streak).toBe(0);
  });

  it("caps the level at 100 but keeps counting days", () => {
    const logs = Array.from({ length: 120 }, (_, i) => log(addDays(START, i), [work(4)]));
    const f = focusStats(logs, START, addDays(START, 119));
    expect(f.level).toBe(FOCUS_RULES.maxLevel);
    expect(f.days).toBe(120);
    expect(f.streak).toBe(120);
  });
});
