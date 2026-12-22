import { describe, expect, it } from "vitest";
import {
  JOURNEY_RULES,
  cleanJourney,
  computeStats,
  isWeekKey,
  journeyProblem,
  journeyWeeks,
  mergeOpen,
  openItems,
  shippedCount,
  weekEffort,
  weekLabel,
  weekRange,
  weekNo,
  weekProblem,
  type DayLog,
  type Entry,
  type JourneyInput,
  type JourneyReport,
} from "./index.js";

const ex = (amount: number): Entry => ({ pillar: "ex", label: "Gym", amount });
const work = (label: string, amount: number): Entry => ({ pillar: "work", label, amount });
const grat: Entry = { pillar: "grat", label: "Prayer", amount: 0 };
const WIN = [ex(30), work("Flow", 4), grat];
const log = (date: string, entries: Entry[], extra: Partial<DayLog> = {}): DayLog => ({
  date,
  entries,
  diary: "",
  rest: null,
  workoutOff: null,
  editedAt: null,
  summary: null,
  summaryAt: null,
  summaryHash: null,
  ...extra,
});
const map = (...ls: DayLog[]) => new Map(ls.map((l) => [l.date, l]));

const START = "2026-12-07"; // a Monday; week 1 is Monday Dec 7 to Sunday Dec 13
const INPUT: JourneyInput = {
  title: "Stack goes live",
  summary: "Stack went live this week. Focus training is next.",
  raw: "This week you built Stack.\n\nStill open: focus training.",
  themes: ["Stack", "Health"],
  shipped: ["Record", "Ideas vault"],
  open: ["Focus training"],
};
const report = (week: string, open: { text: string; done?: boolean }[], shipped = ["x"]): JourneyReport => ({
  week,
  title: "t",
  summary: "s",
  raw: "r",
  themes: [],
  shipped,
  open: open.map((o) => ({ text: o.text, done: !!o.done, doneAt: o.done ? "2026-12-20T10:00:00Z" : null })),
  createdAt: "",
  updatedAt: "",
});

describe("journey weeks", () => {
  it("runs Monday to Sunday, like the Record", () => {
    expect(isWeekKey("2026-12-07")).toBe(true);
    expect(isWeekKey("2026-12-06")).toBe(false);
    expect(isWeekKey("2026-12-13")).toBe(false);
    expect(isWeekKey("2026-02-30")).toBe(false);
  });

  it("labels weeks by month and Monday, like Dec · Week 1", () => {
    expect(weekLabel("2026-12-07")).toBe("Dec · Week 1");
    expect(weekLabel("2026-12-28")).toBe("Dec · Week 4");
    expect(weekLabel("2027-01-04")).toBe("Jan · Week 1");
    expect(weekLabel("2027-03-29")).toBe("Mar · Week 5");
    expect(weekRange("2026-12-21")).toBe("Dec 21 – 27");
    expect(weekRange("2026-12-28")).toBe("Dec 28 – Jan 3");
  });

  it("numbers weeks from the week the journey started", () => {
    expect(weekNo("2026-12-07", START)).toBe(1);
    expect(weekNo("2026-12-14", START)).toBe(2);
    // across the new year and a clock change
    expect(weekNo("2027-03-15", START)).toBe(15);
  });

  it("only takes weeks from the journey's first week to this week", () => {
    const today = "2026-12-16";
    expect(weekProblem("2026-12-07", START, today)).toBeNull();
    expect(weekProblem("2026-12-14", START, today)).toBeNull();
    expect(weekProblem("2026-12-13", START, today)).toMatch(/Monday/);
    expect(weekProblem("2026-11-30", START, today)).toMatch(/before/);
    expect(weekProblem("2026-12-21", START, today)).toMatch(/hasn't started/);
  });

  it("lists every week newest first, and keeps missed weeks as gaps", () => {
    const weeks = journeyWeeks(map(), [report("2026-12-07", [])], START, "2026-12-22");
    expect(weeks.map((w) => [w.week, w.no, !!w.report])).toEqual([
      ["2026-12-21", 3, false],
      ["2026-12-14", 2, false],
      ["2026-12-07", 1, true],
    ]);
    expect(weeks[0]!.current).toBe(true);
    expect(weeks[0]!.end).toBe("2026-12-27");
    expect(weeks[0]!.days).toEqual(["nolog", "live", "future", "future", "future", "future", "future"]);
    // week 1 starts on the journey's first day: no "before" days in it
    expect(weeks[2]!.days).not.toContain("before");
    expect(journeyWeeks(map(), [], "2027-01-01", "2026-12-22")).toEqual([]);
  });
});

describe("effort next to results", () => {
  it("reads the week's record and work hours from the Record", () => {
    const logs = map(
      log("2026-12-07", WIN),
      log("2026-12-08", [work("Tutoring", 2), work("Flow", 3.5)]), // 5.5h but no workout: lost
      log("2026-12-09", [], { rest: "sick" }),
      log("2026-12-10", WIN),
    );
    // Dec 11 has nothing logged: a loss; Dec 12 is today: live; Dec 13 is still to come
    expect(weekEffort(logs, START, "2026-12-12", "2026-12-07")).toEqual({
      wins: 2,
      losses: 2,
      rest: 1,
      workHours: 13.5,
      // 7 days, minus the rest day: 6 days x 4h
      hoursGoal: 24,
    });
  });

  it("asks for 4 hours on every day of a full week", () => {
    expect(weekEffort(map(), START, "2026-12-22", "2026-12-14").hoursGoal).toBe(28);
  });

  it("never changes a win, a loss or a streak", () => {
    const logs = map(log("2026-12-07", WIN), log("2026-12-08", WIN), log("2026-12-10", WIN));
    const before = computeStats(logs, START, "2026-12-12");
    const reports = [report("2026-12-07", [{ text: "a" }, { text: "b", done: true }])];
    journeyWeeks(logs, reports, START, "2026-12-12");
    openItems(reports, START);
    expect(computeStats(logs, START, "2026-12-12")).toEqual(before);
    expect([...logs.keys()]).toEqual(["2026-12-07", "2026-12-08", "2026-12-10"]);
  });
});

describe("saving a report", () => {
  it("accepts a normal report", () => {
    expect(journeyProblem(INPUT)).toBeNull();
  });

  it("says plainly what's wrong", () => {
    expect(journeyProblem({ ...INPUT, title: "  " })).toBe("A week needs a title.");
    expect(journeyProblem({ ...INPUT, raw: " " })).toBe("Add the report's words.");
    expect(journeyProblem({ ...INPUT, summary: "" })).toBe("Add a short summary.");
    expect(journeyProblem({ ...INPUT, summary: "x".repeat(1001) })).toMatch(/1000/);
    expect(journeyProblem({ ...INPUT, title: "x".repeat(JOURNEY_RULES.maxTitle + 1) })).toMatch(/60/);
    expect(journeyProblem({ ...INPUT, open: Array(21).fill("x") })).toMatch(/20 open/);
    expect(journeyProblem({ ...INPUT, shipped: ["x".repeat(121)] })).toMatch(/120/);
    expect(journeyProblem({ ...INPUT, themes: Array(9).fill("x") })).toMatch(/8 themes/);
  });

  it("tidies lists but keeps Siddh's words exactly", () => {
    const c = cleanJourney({
      ...INPUT,
      title: "  Stack   goes live ",
      raw: "  my words\n\nkept  ",
      open: ["Focus training", " focus  TRAINING ", "", "Chest level 5"],
    });
    expect(c.title).toBe("Stack goes live");
    expect(c.raw).toBe("  my words\n\nkept  ");
    expect(c.open).toEqual(["Focus training", "Chest level 5"]);
  });

  it("keeps ticked items ticked when a week is sent again", () => {
    const old = report("2026-12-07", [{ text: "Focus training", done: true }, { text: "Edit sketch" }]).open;
    const next = mergeOpen(old, ["focus training", "Post sketch"]);
    expect(next).toEqual([
      { text: "focus training", done: true, doneAt: "2026-12-20T10:00:00Z" },
      { text: "Post sketch", done: false, doneAt: null },
    ]);
  });
});

describe("still open", () => {
  it("lists open items from every week, oldest first, without the done ones", () => {
    const reports = [
      report("2026-12-14", [{ text: "Post sketch" }]),
      report("2026-12-07", [{ text: "Focus training", done: true }, { text: "Chest level 5" }]),
    ];
    expect(openItems(reports, START).map((i) => [i.text, i.no, i.label])).toEqual([
      ["Chest level 5", 1, "Dec · Week 1"],
      ["Post sketch", 2, "Dec · Week 2"],
    ]);
    expect(shippedCount([report("2026-12-07", [], ["a", "b"]), report("2026-12-14", [], ["c"])])).toBe(3);
  });
});
