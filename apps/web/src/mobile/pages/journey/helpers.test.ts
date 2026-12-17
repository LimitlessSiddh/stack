import { describe, expect, it } from "vitest";
import type { JourneyWeek } from "@stack/core";
import { daysSaid, hrs, journeyTotals, longDay, pipOf, shortRange } from "./helpers.js";

const week = (wins: number, losses: number, workHours: number) =>
  ({ effort: { wins, losses, rest: 0, workHours, hoursGoal: 28 } }) as JourneyWeek;

describe("journey helpers", () => {
  it("formats hours to one decimal", () => {
    expect(hrs(7.28)).toBe("7.3");
    expect(hrs(24)).toBe("24");
  });
  it("tightens the week range", () => {
    expect(shortRange("2026-12-14")).toBe("Dec 14–20");
    expect(shortRange("2026-12-28")).toBe("Dec 28–Jan 3");
  });
  it("names the start day", () => {
    expect(longDay("2026-12-07")).toBe("Monday, Dec 7");
  });
  it("maps day results to squares", () => {
    expect(pipOf("nolog")).toBe("nolog");
    expect(pipOf("future")).toBe("off");
    expect(pipOf("before")).toBe("off");
  });
  it("reads the days out, skipping days to come", () => {
    expect(daysSaid(["won", "nolog", "live", "future", "future", "future", "future"])).toBe(
      "Monday won, Tuesday lost, not logged, Wednesday today",
    );
    expect(daysSaid(["future"])).toBe("No days yet");
  });
  it("adds up the weeks", () => {
    expect(journeyTotals([week(1, 2, 7.28), week(4, 3, 24)])).toEqual({ wins: 5, losses: 5, hours: 31.28 });
  });
});
