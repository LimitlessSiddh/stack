import { describe, expect, it } from "vitest";
import type { DayLog, Entry } from "./types.js";
import { widgetStatus } from "./widget.js";

const day = (date: string, entries: Entry[], rest: string | null = null): DayLog => ({
  date,
  entries,
  diary: "",
  rest,
  workoutOff: null,
  editedAt: null,
  summary: null,
  summaryAt: null,
  summaryHash: null,
});
const WON: Entry[] = [
  { pillar: "ex", label: "Gym", amount: 30 },
  { pillar: "grat", label: "Prayer", amount: 0 },
  { pillar: "work", label: "Flow", amount: 4 },
];

describe("widget status", () => {
  const logs = new Map([
    ["2026-12-14", day("2026-12-14", WON)],
    ["2026-12-15", day("2026-12-15", [{ pillar: "ex", label: "Run", amount: 25 }])],
    [
      "2026-12-16",
      day("2026-12-16", [
        { pillar: "ex", label: "Gym", amount: 45 },
        { pillar: "work", label: "Ben tutoring", amount: 1.3 },
      ]),
    ],
  ]);

  it("adds up today's pillars and marks this week Monday to Sunday", () => {
    expect(widgetStatus(logs, "2026-12-14", "2026-12-16")).toEqual({
      d: "2026-12-16",
      ex: 45,
      me: null,
      wh: 1.3,
      gr: 0,
      rest: false,
      xo: false,
      rec: "1-1",
      streak: 0,
      wk: ["W", "L", null, null, null, null, null],
    });
  });

  it("counts a running work timer, and a day it wins", () => {
    const withGrat = new Map(logs);
    withGrat.set("2026-12-16", day("2026-12-16", [...logs.get("2026-12-16")!.entries, WON[1]!]));
    const s = widgetStatus(withGrat, "2026-12-14", "2026-12-16", 162);
    expect(s.wh).toBe(4);
    expect(s.wk[2]).toBe("W");
    expect(s.rec).toBe("2-1");
  });

  it("shows a rest day", () => {
    const rest = new Map([["2026-12-16", day("2026-12-16", [], "Sick")]]);
    const s = widgetStatus(rest, "2026-12-14", "2026-12-16");
    expect(s.rest).toBe(true);
    expect(s.wk.slice(0, 3)).toEqual(["L", "L", "R"]);
  });
});
