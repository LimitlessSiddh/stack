import { describe, expect, it } from "vitest";
import { callDue, lastCall } from "./lastcall.js";
import type { DayLog, Entry } from "./types.js";

const day = (entries: Entry[], rest: string | null = null): DayLog => ({
  date: "2026-12-14",
  entries,
  diary: "",
  rest,
  workoutOff: null,
  editedAt: null,
  summary: null,
  summaryAt: null,
  summaryHash: null,
});
const at = (h: number, d = 14) => new Date(2026, 11, d, h, 0);
const gym = { pillar: "ex" as const, label: "Gym", amount: 45 };
const prayer = { pillar: "grat" as const, label: "Prayer", amount: 0 };
const work = (amount: number) => ({ pillar: "work" as const, label: "Tutoring", amount });

describe("last call", () => {
  it("is due 8 PM to 11 PM, then final until the 4 AM lock", () => {
    expect(callDue(at(19))).toBeNull();
    expect(callDue(at(20))).toBe("first");
    expect(callDue(at(22))).toBe("first");
    expect(callDue(at(23))).toBe("final");
    expect(callDue(at(2, 15))).toBe("final");
    expect(callDue(at(4, 15))).toBeNull();
    expect(callDue(at(9, 15))).toBeNull();
  });

  it("says exactly what's left, from the rules", () => {
    const m = lastCall("2026-12-14", day([gym, prayer, work(1)]), "first", 2, at(20));
    expect(m?.title).toBe("3 h work left to win today");
    expect(m?.body).toBe("Workout 45 min ✓\nGratitude done ✓\nWork 1 h of 4 ✗");
  });

  it("lists every missing pillar and the time to the lock on the final call", () => {
    const m = lastCall("2026-12-14", day([prayer, work(2.5)]), "final", 2, at(23));
    expect(m?.title).toBe("Final call: a 20 min workout + 1.5 h work left");
    expect(m?.body.split("\n")[0]).toBe("5 h until the 4 AM lock.");
  });

  it("counts a short workout toward the 20 minutes", () => {
    const m = lastCall("2026-12-14", day([{ ...gym, amount: 10 }, prayer, work(4)]), "first", 2, at(20));
    expect(m?.title).toBe("10 min workout left to win today");
  });

  it("offers a rest credit on an empty day, only while some are left", () => {
    expect(lastCall("2026-12-12", undefined, "first", 2, at(20, 12))?.body).toBe(
      "Win it. A rest credit can cover the workout. 2 left this month.",
    );
    expect(lastCall("2026-12-12", day([]), "first", 0, at(20, 12))?.body).toBe("Win it before the lock.");
    expect(lastCall("2026-12-12", undefined, "final", 1, at(3, 13))?.title).toBe(
      "Final call: today is still empty",
    );
  });

  it("leaves the workout out when a credit covers it, and keeps asking for the rest", () => {
    const off = (entries: Entry[]) => ({ ...day(entries), workoutOff: "Recovery" });
    const m = lastCall("2026-12-14", off([work(1)]), "first", 1, at(20));
    expect(m?.title).toBe("3 h work + gratitude left to win today");
    expect(m?.body).toContain("Workout off ✓");
    expect(lastCall("2026-12-14", off([]), "first", 1, at(20))?.title).toBe(
      "4 h work + gratitude left to win today",
    );
    expect(lastCall("2026-12-14", off([prayer, work(4)]), "first", 1, at(20))).toBeNull();
  });

  it("stays quiet on a won day or a rest day", () => {
    expect(lastCall("2026-12-14", day([gym, prayer, work(4)]), "first", 2, at(20))).toBeNull();
    expect(lastCall("2026-12-14", day([], "Sick"), "final", 1, at(23))).toBeNull();
  });
});

describe("last call with the work timer running", () => {
  it("counts the running timer toward work", () => {
    const m = lastCall("2026-12-14", day([gym, prayer, work(3)]), "first", 2, at(20), 30);
    expect(m!.title).toBe("0.5 h work left to win today");
    expect(m!.body).toContain("Work 3.5 h of 4 ✗ (timer running)");
    expect(lastCall("2026-12-14", day([gym, prayer, work(3)]), "first", 2, at(20), 60)).toBeNull();
  });
});
