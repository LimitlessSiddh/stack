import { describe, expect, it } from "vitest";
import {
  addDays,
  computeStats,
  contentHash,
  dayResult,
  factBullets,
  hits,
  isDateKey,
  logicalToday,
  parseBullets,
  restCreditsUsed,
  weekStart,
  totals,
  validateDay,
  weekRecord,
  dayViews,
  type DayLog,
  type Entry,
} from "./index.js";

const ex = (label: string, amount: number): Entry => ({ pillar: "ex", label, amount });
const work = (label: string, amount: number): Entry => ({ pillar: "work", label, amount });
const ment = (label: string, amount: number): Entry => ({ pillar: "ment", label, amount });
const grat = (label: string): Entry => ({ pillar: "grat", label, amount: 0 });
const WIN = [ex("Gym", 60), work("Tutoring", 2), work("Flow", 3), grat("Morning prayer")];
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

describe("winning a day", () => {
  it("adds up several work sessions toward the 4 hour goal", () => {
    expect(totals(WIN).workHours).toBe(5);
    expect(hits([work("Tutoring", 2), work("Flow", 2)]).work).toBe(true);
    expect(hits([work("Tutoring", 2), work("Flow", 1.5)]).work).toBe(false);
  });
  it("needs 20 minutes of exercise in total", () => {
    expect(hits([ex("Walk", 10)]).ex).toBe(false);
    expect(hits([ex("Walk", 10), ex("Stretch", 10)]).ex).toBe(true);
  });
  it("ignores gratitude entries with no words", () => {
    expect(hits([grat("  ")]).grat).toBe(false);
    expect(hits([grat("Called mom")]).grat).toBe(true);
  });
  it("wins only with all three", () => {
    expect(dayResult("2026-12-01", log("2026-12-01", WIN), "2026-11-01", "2026-12-06")).toBe("won");
    expect(dayResult("2026-12-01", log("2026-12-01", WIN.slice(1)), "2026-11-01", "2026-12-06")).toBe("lost");
  });
});

describe("four daily wins, from January 1, 2027", () => {
  const four = [...WIN, ment("Read", 20)];
  const on = (d: string, e: Entry[], extra: Partial<DayLog> = {}) =>
    dayResult(d, log(d, e, extra), "2026-12-07", "2027-01-20");
  it("keeps three wins for days before it, and needs Mental after", () => {
    expect(on("2026-12-31", WIN)).toBe("won");
    expect(on("2027-01-01", WIN)).toBe("lost");
    expect(on("2027-01-01", four)).toBe("won");
    expect(on("2027-01-01", [...WIN, ment("Read", 15)])).toBe("lost");
    expect(on("2027-01-01", [...WIN, ment("Read", 10), ment("Write", 10)])).toBe("won");
  });
  it("a workout off covers Physical only", () => {
    expect(on("2027-01-02", four.slice(1), { workoutOff: "Recovery" })).toBe("won");
    expect(on("2027-01-02", WIN.slice(1), { workoutOff: "Recovery" })).toBe("lost");
  });
  it("rates Mental only over the days that needed it", () => {
    const old = computeStats(map(log("2026-12-31", WIN)), "2026-12-31", "2026-12-31");
    expect(old.pillarRates).toEqual({ ex: 100, ment: null, work: 100, grat: 100 });
    const s = computeStats(
      map(log("2026-12-31", WIN), log("2027-01-01", four), log("2027-01-02", WIN)),
      "2026-12-31",
      "2027-01-03",
    );
    expect(s.pillarRates).toEqual({ ex: 100, ment: 50, work: 100, grat: 100 });
    expect([s.wins, s.losses]).toEqual([2, 1]);
  });
  it("names Mental in the facts and the miss", () => {
    expect(factBullets(log("2027-01-01", four))).toContain("Mental, 20 min: Read.");
    expect(factBullets(log("2027-01-01", WIN)).at(-1)).toBe("Missed mental.");
    expect(factBullets(log("2026-12-31", WIN)).at(-1)).not.toMatch(/Missed/);
  });
});

describe("day results", () => {
  const start = "2026-12-01";
  const today = "2026-12-06";
  it("never calls today a loss", () => {
    expect(dayResult(today, log(today, []), start, today)).toBe("live");
    expect(dayResult(today, undefined, start, today)).toBe("live");
    expect(dayResult(today, log(today, WIN), start, today)).toBe("won");
  });
  it("counts an unlogged past day as a loss (nolog)", () => {
    expect(dayResult("2026-12-03", undefined, start, today)).toBe("nolog");
    expect(dayResult("2026-12-03", log("2026-12-03", []), start, today)).toBe("nolog");
  });
  it("calls a day with only a diary lost, not unlogged", () => {
    expect(dayResult("2026-12-03", log("2026-12-03", [], { diary: "rough day" }), start, today)).toBe("lost");
  });
  it("leaves days before you started alone", () => {
    expect(dayResult("2026-11-20", undefined, start, today)).toBe("before");
  });
  it("marks rest days and future days", () => {
    expect(dayResult("2026-12-02", log("2026-12-02", [], { rest: "Sick" }), start, today)).toBe("rest");
    expect(dayResult("2026-12-07", undefined, start, today)).toBe("future");
  });
});

describe("the 4 AM cutoff", () => {
  it("logs after midnight against the day before", () => {
    expect(logicalToday(new Date(2026, 11, 7, 1, 30))).toBe("2026-12-06");
    expect(logicalToday(new Date(2026, 11, 7, 3, 59))).toBe("2026-12-06");
    expect(logicalToday(new Date(2026, 11, 7, 4, 0))).toBe("2026-12-07");
  });
  it("handles month and year ends", () => {
    expect(logicalToday(new Date(2027, 0, 1, 2, 0))).toBe("2026-12-31");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });
  it("starts weeks on Monday and ends them on Sunday", () => {
    expect(weekStart("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday belongs to the week before it
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // across the new year
  });
  it("checks date keys", () => {
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("2026-12-06")).toBe(true);
  });
});

describe("record and streaks", () => {
  const start = "2026-12-01";
  it("keeps the streak through a rest day and counts today once won", () => {
    const logs = map(
      log("2026-12-01", WIN),
      log("2026-12-02", [], { rest: "Sick" }),
      log("2026-12-03", WIN),
      log("2026-12-04", WIN),
    );
    let s = computeStats(logs, start, "2026-12-05");
    expect(s.streak).toBe(3);
    expect(s.wins).toBe(3);
    expect(s.losses).toBe(0);
    logs.set("2026-12-05", log("2026-12-05", WIN));
    s = computeStats(logs, start, "2026-12-05");
    expect(s.streak).toBe(4);
    expect(s.wins).toBe(4);
  });
  it("breaks the streak on an unlogged day and keeps the best", () => {
    const logs = map(log("2026-12-01", WIN), log("2026-12-02", WIN), log("2026-12-04", WIN));
    const s = computeStats(logs, start, "2026-12-05");
    expect(s.losses).toBe(1);
    expect(s.streak).toBe(1);
    expect(s.bestStreak).toBe(2);
    expect(s.winRate).toBe(75);
  });
  it("works on your very first day", () => {
    const s = computeStats(new Map(), "2026-12-06", "2026-12-06");
    expect(s).toMatchObject({ wins: 0, losses: 0, streak: 0, winRate: 0 });
  });
  it("finds a perfect Monday-to-Sunday week with a rest day in it", () => {
    const logs = new Map<string, DayLog>();
    for (let i = 0; i < 7; i++) {
      const d = addDays("2026-11-30", i);
      logs.set(d, i === 3 ? log(d, [], { rest: "Travel" }) : log(d, WIN));
    }
    const views = dayViews(logs, "2026-11-30", "2026-12-07", "2026-11-30", "2026-12-06");
    expect(weekRecord(views, "2026-11-30")).toMatchObject({ wins: 6, losses: 0, perfect: true });
    // Mon Nov 30 to Sun Dec 6 is one week, not split across two
    expect(computeStats(logs, "2026-11-30", "2026-12-07").perfectWeeks).toBe(1);
  });
  it("counts rest days per month", () => {
    const ls = [log("2026-12-02", [], { rest: "Sick" }), log("2026-11-30", [], { rest: "Sick" })];
    expect(restCreditsUsed(ls, "2026-12-10")).toBe(1);
    expect(restCreditsUsed(ls, "2026-12-02")).toBe(0);
  });
});

describe("validation", () => {
  it("accepts a normal day", () => {
    expect(validateDay({ entries: WIN, diary: "" })).toEqual([]);
  });
  it("refuses impossible hours", () => {
    expect(validateDay({ entries: [work("Flow", 17)], diary: "" })).not.toEqual([]);
    expect(validateDay({ entries: [work("A", 12), work("B", 12)], diary: "" })).toContain(
      "A day can have up to 20 hours of work.",
    );
    expect(validateDay({ entries: [work("Flow", 1.255)], diary: "" })).toContain(
      "Work time goes in whole minutes.",
    );
    expect(validateDay({ entries: [work("Flow", 83 / 60)], diary: "" })).toEqual([]);
    expect(validateDay({ entries: [ex("Walk", 2)], diary: "" })).not.toEqual([]);
  });
});

describe("summaries", () => {
  it("writes plain fact bullets", () => {
    const b = factBullets(log("2026-12-03", WIN));
    expect(b[1]).toBe("Worked 5 h: Tutoring 2 h and Flow 3 h.");
    expect(factBullets(log("2026-12-03", [work("Flow", 2)])).at(-1)).toBe(
      "Missed physical, financial (2 h of 4 h) and spiritual.",
    );
  });
  it("reads Claude's JSON reply and rejects junk", () => {
    expect(parseBullets('Sure!\n{"bullets":["- You hit the gym.","You worked 5 h."]}')).toEqual([
      "You hit the gym.",
      "You worked 5 h.",
    ]);
    expect(parseBullets("no json here")).toBeNull();
    expect(parseBullets('{"bullets":[]}')).toBeNull();
  });
  it("changes the fingerprint when the day changes", () => {
    const a = contentHash(log("x", WIN));
    expect(contentHash(log("x", WIN))).toBe(a);
    expect(contentHash(log("x", WIN, { diary: "new" }))).not.toBe(a);
  });
});

describe("workout off (a cashed rest credit)", () => {
  const start = "2026-12-01";
  const rest = [
    { pillar: "work" as const, label: "Flow", amount: 4 },
    { pillar: "grat" as const, label: "Prayer", amount: 0 },
  ];
  const off = (date: string, entries: Entry[]) => log(date, entries, { workoutOff: "Recovery" });

  it("wins on work and gratitude alone, and loses without them", () => {
    expect(dayResult("2026-12-02", off("2026-12-02", rest), start, "2026-12-05")).toBe("won");
    expect(dayResult("2026-12-02", off("2026-12-02", [rest[1]!]), start, "2026-12-05")).toBe("lost");
    expect(dayResult("2026-12-02", off("2026-12-02", []), start, "2026-12-05")).toBe("nolog");
    expect(dayResult("2026-12-02", log("2026-12-02", rest), start, "2026-12-05")).toBe("lost");
  });

  it("leaves the day out of the workout share", () => {
    const logs = new Map([
      ["2026-12-01", log("2026-12-01", WIN)],
      ["2026-12-02", off("2026-12-02", rest)],
    ]);
    const s = computeStats(logs, start, "2026-12-03");
    expect(s).toMatchObject({
      wins: 2,
      losses: 0,
      streak: 2,
      pillarRates: { ex: 100, work: 100, grat: 100 },
    });
  });

  it("changes the summary fingerprint only when it's set", () => {
    const l = log("2026-12-02", rest);
    const { workoutOff: _none, ...old } = l;
    expect(contentHash(l)).toBe(contentHash(old as DayLog));
    expect(contentHash(off("2026-12-02", rest))).not.toBe(contentHash(l));
    expect(factBullets(off("2026-12-02", rest)).join(" ")).toContain("covered by a rest credit");
    expect(factBullets(off("2026-12-02", rest)).join(" ")).not.toContain("Missed");
  });
});
