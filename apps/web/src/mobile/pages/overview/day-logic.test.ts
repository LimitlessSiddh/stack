import { describe, expect, it } from "vitest";
import { hits, totals, type Entry } from "@stack/core";
import {
  addEntry,
  atMin,
  bigParts,
  clampWork,
  dayText,
  hitCount,
  hourText,
  missing,
  needCount,
  sheetMax,
  stepEntry,
  toGo,
} from "./day-logic.js";

const work = (label: string, amount: number): Entry => ({ pillar: "work", label, amount });
const ex = (label: string, amount: number): Entry => ({ pillar: "ex", label, amount });
const grat = (label: string): Entry => ({ pillar: "grat", label, amount: 0 });

describe("addEntry", () => {
  it("adds onto a row with the same name", () => {
    const r = addEntry([work("Tutoring", 1)], "work", "Tutoring", 1.5);
    expect(r.entries).toEqual([work("Tutoring", 2.5)]);
  });
  it("adds a new row and trims the name", () => {
    const r = addEntry([], "ex", "  Walk ", 30);
    expect(r.entries).toEqual([ex("Walk", 30)]);
  });
  it("leaves gratitude that's already there alone", () => {
    const r = addEntry([grat("Family time")], "grat", "Family time", 0);
    expect(r.entries).toEqual([grat("Family time")]);
  });
  it("allows 15 minutes of work from the sheet", () => {
    expect(addEntry([], "work", "Flow", 0.25).entries).toEqual([work("Flow", 0.25)]);
  });
  it("never goes past the day's work limit", () => {
    const r = addEntry([work("A", 16), work("B", 3)], "work", "C", 4);
    expect(r.entries?.[2]?.amount).toBe(1);
  });
  it("stops at the per-section limit", () => {
    const many = Array.from({ length: 12 }, (_, i) => grat(`g${i}`));
    expect(addEntry(many, "grat", "one more", 0).error).toMatch(/Up to 12/);
  });
});

describe("stepEntry", () => {
  it("steps work by half hours inside the limits", () => {
    expect(stepEntry([work("A", 1)], 0, 0.5)[0]!.amount).toBe(1.5);
    expect(clampWork([work("A", 19), work("B", 1)], 1, 3)).toBe(1);
  });
  it("removes a row when stepping down from the smallest amount", () => {
    expect(atMin(ex("Walk", 5))).toBe(true);
    expect(stepEntry([ex("Walk", 5)], 0, -15)).toEqual([]);
    expect(stepEntry([ex("Walk", 15)], 0, -15)).toEqual([ex("Walk", 5)]);
  });
});

describe("words", () => {
  it("says what's left today, counting the running timer", () => {
    const e = [ex("Gym", 40), work("Ben", 2)];
    expect(toGo("2026-12-16", totals(e), hits(e), 17)).toEqual(["1 h 43 financial", "1 spiritual"]);
  });
  it("says what a lost day was missing", () => {
    const e = [work("Tutoring", 2), grat("Helped someone")];
    expect(missing("2026-12-16", totals(e), hits(e))).toEqual(["physical", "2 h financial"]);
  });
  it("asks for Mental too from 2027 on", () => {
    const e = [ex("Gym", 40), { pillar: "ment" as const, label: "Read", amount: 5 }, work("Ben", 4)];
    expect(toGo("2027-01-01", totals(e), hits(e))).toEqual(["15 min mental", "1 spiritual"]);
    expect([hitCount(hits(e), "2027-01-01"), needCount("2027-01-01"), needCount("2026-12-31")]).toEqual([
      2, 4, 3,
    ]);
  });
  it("formats hours and big numbers", () => {
    expect(hourText(new Date(2026, 0, 1, 4))).toBe("4 AM");
    expect(hourText(new Date(2026, 0, 1, 23, 30))).toBe("11:30 PM");
    expect(bigParts(90)).toEqual(["1", "h", "30"]);
    expect(bigParts(45)).toEqual(["45", "min", ""]);
    expect(bigParts(120)).toEqual(["2", "h", ""]);
    expect(dayText("2026-12-16")).toBe("Wednesday, Dec 16");
  });
  it("caps what the sheet can add", () => {
    expect(sheetMax([work("A", 18)], "work", "B")).toBe(120);
    expect(sheetMax([ex("Walk", 590)], "ex", "Walk")).toBe(10);
  });
});
