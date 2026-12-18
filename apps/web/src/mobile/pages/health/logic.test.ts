import { describe, expect, it } from "vitest";
import type { Workout } from "@stack/core";
import {
  ago,
  beforeAndTop,
  bump,
  cleanNum,
  focusPresets,
  fromDraft,
  lastAgo,
  lastSets,
  levelFills,
  niceStep,
  pipFills,
  thousands,
  tierFills,
  toDraft,
  xRange,
  yScale,
} from "./logic.js";

const w = (id: number, date: string, weight: number, reps = 10): Workout => ({
  id,
  date,
  name: "Back",
  minutes: 40,
  notes: "",
  exercises: [{ exercise: "cable-row", sets: [{ weight, reps }, { weight, reps }] }],
});

describe("health helpers", () => {
  it("says when, plainly", () => {
    expect(ago("2026-12-17", "2026-12-17")).toBe("Today");
    expect(ago("2026-12-16", "2026-12-17")).toBe("Yesterday");
    expect(ago("2026-12-14", "2026-12-17")).toBe("3 days ago");
    expect(ago("2026-12-01", "2026-12-17")).toBe("Dec 1");
    expect(lastAgo("2026-12-01", "2026-12-17")).toBe("on Dec 1");
    expect(lastAgo("2026-12-17", "2026-12-17")).toBe("today");
  });

  it("fills bars by segment", () => {
    expect(levelFills(12).slice(0, 3).map((x) => +x.toFixed(2))).toEqual([1, 0.2, 0]);
    expect(levelFills(0).every((x) => x === 0)).toBe(true);
    expect(tierFills(8, 50)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0]);
    expect(tierFills(100, 100).every((x) => x === 1)).toBe(true);
    expect(pipFills(2, 6)).toEqual([1, 1, 0, 0, 0, 0]);
  });

  it("steps and cleans typed numbers", () => {
    expect(bump("", 5, 2000)).toBe("5");
    expect(bump("5", -5, 2000)).toBe("");
    expect(bump("117.5", 5, 2000)).toBe("122.5");
    expect(bump("1998", 5, 2000)).toBe("2000");
    expect(cleanNum("1a2.3.4", true, 6)).toBe("12.34");
    expect(cleanNum("1a2.3", false, 3)).toBe("123");
  });

  it("keeps drafts and drops sets without reps", () => {
    const d = toDraft({ exercise: "cable-row", sets: [{ weight: 120, reps: 10 }, { weight: 0, reps: 8 }] }, "lb");
    expect(d.sets).toEqual([
      { weight: "120", reps: "10" },
      { weight: "", reps: "8" },
    ]);
    d.sets.push({ weight: "50", reps: "" });
    expect(fromDraft(d, "lb").sets).toEqual([
      { weight: 120, reps: 10 },
      { weight: 0, reps: 8 },
    ]);
  });

  it("remembers the last sets per exercise", () => {
    const m = lastSets([w(2, "2026-12-10", 110), w(1, "2026-12-01", 100)]);
    expect(m.get("cable-row")![0]!.weight).toBe(110);
    expect(lastSets([w(2, "2026-12-10", 110), w(1, "2026-12-01", 100)], 2).get("cable-row")![0]!.weight).toBe(100);
  });

  it("finds what you lifted before a workout", () => {
    const all = [w(1, "2026-12-01", 100), w(2, "2026-12-10", 120)];
    expect(beforeAndTop(all, all[1]!, "cable-row")).toMatchObject({ before: 100, pr: "weight" });
    expect(beforeAndTop(all, all[0]!, "cable-row")).toMatchObject({ before: null, pr: null });
    expect(thousands(7350)).toBe("7,350");
  });

  it("offers four presets from the minimum", () => {
    expect(focusPresets(20)).toEqual([20, 30, 45, 60]);
    expect(focusPresets(10)).toEqual([10, 20, 30, 45]);
    expect(focusPresets(120)).toEqual([45, 60, 90, 120]);
  });

  it("draws round gridlines and a two-week axis", () => {
    expect(niceStep(3)).toBe(5);
    const s = yScale([148.2, 160], { tight: true });
    expect(s.lo).toBeLessThanOrEqual(148.2);
    expect(s.hi).toBeGreaterThanOrEqual(160);
    expect(s.ticks.length).toBeGreaterThanOrEqual(3);
    const x = xRange("2026-12-08", "2026-12-17");
    expect(x.end).toBe("2026-12-22");
    expect(x.labels).toEqual(["2026-12-08", "2026-12-15", "2026-12-22"]);
  });
});
