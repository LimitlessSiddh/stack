import { describe, expect, it } from "vitest";
import { streakInsurance } from "./credits.js";
import type { Stats } from "./stats.js";

const stats = (streak: number, today = "2026-12-20"): Stats => ({
  start: "2026-12-07",
  today,
  wins: 8,
  losses: 5,
  streak,
  bestStreak: 4,
  month: { key: today.slice(0, 7), wins: 8, losses: 5 },
  winRate: 62,
  pillarRates: { ex: 80, ment: null, work: 60, grat: 90 },
  perfectWeeks: 0,
});

const gym = { pillar: "ex" as const, label: "Gym", amount: 45 };

describe("cashing a credit takes the workout off", () => {
  it("uses one credit, keeps the day open and can't be cashed twice", () => {
    const s = streakInsurance(stats(3), "live", 2, { entries: [], workoutOff: "Recovery" });
    expect(s).toMatchObject({ cover: "off", left: 1, workoutOff: true, canCash: false });
  });

  it("still shows a win once work and gratitude are in", () => {
    const s = streakInsurance(stats(4), "won", 2, { entries: [], workoutOff: "Recovery" });
    expect(s).toMatchObject({ cover: "won", left: 1, workoutOff: true, canCash: false });
  });

  it("doesn't let a credit go to waste on a workout that's done", () => {
    const s = streakInsurance(stats(3), "live", 2, { entries: [gym], workoutOff: null });
    expect(s).toMatchObject({ workoutDone: true, canCash: false, left: 2 });
  });
});

describe("streak insurance", () => {
  it("insures a live streak while credits are left", () => {
    const s = streakInsurance(stats(3), "live", 2);
    expect(s).toMatchObject({ streak: 3, left: 2, total: 2, cover: "insured", canCash: true });
  });

  it("is exposed with no credits, and can't cash", () => {
    expect(streakInsurance(stats(3), "live", 0)).toMatchObject({ cover: "exposed", canCash: false });
  });

  it("needs no cover once today is won, and can't cash a won day", () => {
    expect(streakInsurance(stats(4), "won", 2)).toMatchObject({ cover: "won", canCash: false });
  });

  it("shows a full rest day, and no streak yet", () => {
    expect(streakInsurance(stats(3), "rest", 2)).toMatchObject({ cover: "rest", left: 1, canCash: false });
    expect(streakInsurance(stats(0), "live", 2)).toMatchObject({ cover: "none", canCash: true });
  });

  it("refills on the first of next month, across the year end", () => {
    expect(streakInsurance(stats(1), "live", 2).refill).toBe("2027-01-01");
    expect(streakInsurance(stats(1, "2027-02-10"), "live", 2).refill).toBe("2027-03-01");
  });
});
