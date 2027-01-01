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
    expect(m?.title).toBe("3 h financial left to win today");
    expect(m?.body).toBe("Physical 45 min ✓\nSpiritual done ✓\nFinancial 1 h of 4 ✗");
  });

  it("lists every missing pillar and the time to the lock on the final call", () => {
    const m = lastCall("2026-12-14", day([prayer, work(2.5)]), "final", 2, at(23));
    expect(m?.title).toBe("Final call: 20 min physical + 1.5 h financial left");
    expect(m?.body.split("\n")[0]).toBe("5 h until the 4 AM lock.");
  });

  it("counts a short workout toward the 20 minutes", () => {
    const m = lastCall("2026-12-14", day([{ ...gym, amount: 10 }, prayer, work(4)]), "first", 2, at(20));
    expect(m?.title).toBe("10 min physical left to win today");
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
    expect(m?.title).toBe("3 h financial + spiritual left to win today");
    expect(m?.body).toContain("Physical off ✓");
    expect(lastCall("2026-12-14", off([]), "first", 1, at(20))?.title).toBe(
      "4 h financial + spiritual left to win today",
    );
    expect(lastCall("2026-12-14", off([prayer, work(4)]), "first", 1, at(20))).toBeNull();
  });

  it("stays quiet on a won day or a rest day", () => {
    expect(lastCall("2026-12-14", day([gym, prayer, work(4)]), "first", 2, at(20))).toBeNull();
    expect(lastCall("2026-12-14", day([], "Sick"), "final", 1, at(23))).toBeNull();
  });
});

describe("last call with four wins", () => {
  it("asks for Mental from 2027 on", () => {
    const now = new Date(2027, 0, 5, 20);
    const m = lastCall("2027-01-05", { ...day([gym, prayer, work(4)]), date: "2027-01-05" }, "first", 2, now);
    expect(m?.title).toBe("20 min mental left to win today");
    expect(m?.body).toContain("Mental missing ✗");
  });
});

describe("last call with the work timer running", () => {
  it("counts the running timer toward work", () => {
    const m = lastCall("2026-12-14", day([gym, prayer, work(3)]), "first", 2, at(20), 30);
    expect(m!.title).toBe("0.5 h financial left to win today");
    expect(m!.body).toContain("Financial 3.5 h of 4 ✗ (timer running)");
    expect(lastCall("2026-12-14", day([gym, prayer, work(3)]), "first", 2, at(20), 60)).toBeNull();
  });
});
