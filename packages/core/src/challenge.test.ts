import { describe, expect, it } from "vitest";
import {
  challengeLine,
  challengeProblem,
  challengeTitle,
  challengeView,
  suggestChallenge,
  type Challenge,
  type ChallengeFacts,
} from "./challenge.js";
import type { Workout } from "./fitness.js";
import { dayViews } from "./stats.js";
import type { DayLog, Entry } from "./types.js";

const gym: Entry = { pillar: "ex", label: "Gym", amount: 45 };
const prayer: Entry = { pillar: "grat", label: "Prayer", amount: 0 };
const work = (amount: number, label = "Flow"): Entry => ({ pillar: "work", label, amount });
const read: Entry = { pillar: "ment", label: "Read", amount: 20 };
const WON = [gym, read, prayer, work(4)];

const log = (date: string, entries: Entry[], rest: string | null = null): DayLog => ({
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

function facts(days: Record<string, Entry[] | "rest">, today: string, extra: Partial<ChallengeFacts> = {}) {
  const logs = new Map(
    Object.entries(days).map(([d, e]) => [d, e === "rest" ? log(d, [], "Sick") : log(d, e)]),
  );
  const first = `${today.slice(0, 7)}-01`;
  return { views: dayViews(logs, "2026-01-01", today, first, today), posts: [], workouts: [], ...extra };
}

const ch = (kind: Challenge["kind"], target: number, exercise: string | null = null): Challenge => ({
  month: "2027-01",
  kind,
  target,
  exercise,
  source: "set",
  note: "",
});

const workout = (id: number, date: string, minutes: number, bench?: [number, number]): Workout => ({
  id,
  date,
  name: bench ? "Push" : "Legs",
  minutes,
  notes: "",
  exercises: bench ? [{ exercise: "bench", sets: [{ weight: bench[0], reps: bench[1] }] }] : [],
});

describe("challenge words", () => {
  it("takes its title from the goal", () => {
    expect(challengeTitle(ch("posts", 100))).toBe("Post 100 videos");
    expect(challengeTitle(ch("work", 100))).toBe("Log 100 work hours");
    expect(challengeTitle(ch("weekendWins", 10))).toBe("Win 10 weekend days");
    expect(challengeTitle(ch("lift", 135, "bench"))).toMatch(/135 lb$/);
    expect(challengeTitle(ch("sessions", 1))).toBe("1 gym session");
  });

  it("refuses goals that can't work", () => {
    expect(challengeProblem("posts", 0, null)).toMatch(/above 0/);
    expect(challengeProblem("wins", 40, null)).toMatch(/31/);
    expect(challengeProblem("lift", 135, null)).toBe("Pick the lift.");
    expect(challengeProblem("posts", 2.5, null)).toMatch(/whole/);
    expect(challengeProblem("work", 100.5, null)).toBeNull();
  });
});

describe("challenge progress", () => {
  it("counts posts from the days they were moved to Posted", () => {
    const f = facts({}, "2027-01-10", {
      posts: ["2026-12-31", "2027-01-02", "2027-01-02", "2027-01-05", "2027-01-11"],
    });
    const v = challengeView(ch("posts", 10), f, "2027-01-10");
    expect(v).toMatchObject({ have: 3, needed: 7, status: "live", day: 10, days: 31, daysLeft: 21 });
    expect(v.log).toEqual([
      { date: "2027-01-05", text: "1 posted", amount: 1 },
      { date: "2027-01-02", text: "2 posted", amount: 2 },
    ]);
    expect(v.perDay).toBe(0.3);
    expect(v.paceDate).toBeNull(); // 0.3 a day is too slow to finish by the 31st
  });

  it("adds up work hours with what they were, and finds the pace", () => {
    const f = facts(
      { "2027-01-01": [work(5)], "2027-01-02": [work(2, "Tutoring"), work(3)], "2027-01-03": "rest" },
      "2027-01-04",
    );
    const v = challengeView(ch("work", 100), f, "2027-01-04");
    expect(v.have).toBe(10);
    expect(v.log[0]).toEqual({ date: "2027-01-03", text: "Rest day", amount: null });
    expect(v.log[1]).toEqual({ date: "2027-01-02", text: "Tutoring + Flow", amount: 5 });
    expect(v.paceDate).toBeNull(); // 2.5 h a day reaches 100 on day 40
    const fast = facts(
      { "2027-01-01": [work(8)], "2027-01-02": [work(8)], "2027-01-03": [work(8)] },
      "2027-01-03",
    );
    expect(challengeView(ch("work", 100), fast, "2027-01-03").paceDate).toBe("2027-01-13");
  });

  it("counts only weekend wins for a weekend goal, and marks the day it's reached", () => {
    // Jan 1 2027 is a Friday
    const f = facts(
      { "2027-01-01": WON, "2027-01-02": [gym], "2027-01-03": WON, "2027-01-04": WON },
      "2027-01-05",
    );
    const v = challengeView(ch("weekendWins", 2), f, "2027-01-05");
    expect(v.have).toBe(2);
    expect(v.status).toBe("done");
    expect(v.doneOn).toBe("2027-01-03");
    expect(v.log.map((l) => l.text)).toEqual(["Sunday won", "Saturday lost", "Friday won"]);
  });

  it("is missed once the month is over short of the goal", () => {
    const f = facts({ "2027-01-05": WON }, "2027-02-02");
    const v = challengeView(
      ch("wins", 20),
      {
        ...f,
        views: dayViews(
          new Map([["2027-01-05", log("2027-01-05", WON)]]),
          "2027-01-01",
          "2027-02-02",
          "2027-01-01",
          "2027-01-31",
        ),
      },
      "2027-02-02",
    );
    expect(v).toMatchObject({ status: "missed", have: 1, needed: 19, daysLeft: 0 });
  });

  it("fills a lift goal from last month's best, counting only new bests", () => {
    const workouts = [
      workout(1, "2026-12-20", 50, [115, 6]),
      workout(2, "2027-01-03", 50, [120, 5]),
      workout(3, "2027-01-07", 50, [115, 8]),
      workout(4, "2027-01-10", 50, [125, 5]),
    ];
    const v = challengeView(ch("lift", 135, "bench"), facts({}, "2027-01-12", { workouts }), "2027-01-12");
    expect(v).toMatchObject({ from: 115, have: 125, needed: 10, perDay: null, unit: "lb" });
    expect(v.log.map((l) => [l.text, l.amount])).toEqual([
      ["125 × 5 · new best", 5],
      ["115 × 8", 0],
      ["120 × 5 · new best", 5],
    ]);
  });

  it("starts a lift goal from the month's first session when there's none before", () => {
    const workouts = [workout(1, "2027-01-03", 50, [100, 5]), workout(2, "2027-01-08", 50, [110, 5])];
    const v = challengeView(ch("lift", 135, "bench"), facts({}, "2027-01-12", { workouts }), "2027-01-12");
    expect(v).toMatchObject({ from: 100, have: 110 });
    expect(v.log.at(-1)).toEqual({ date: "2027-01-03", text: "Start: 100 × 5", amount: null });
  });

  it("counts one gym session a day, 20 minutes or more", () => {
    const workouts = [
      workout(1, "2027-01-02", 50),
      workout(2, "2027-01-02", 30),
      workout(3, "2027-01-03", 15),
      workout(4, "2027-01-04", 20),
    ];
    const v = challengeView(ch("sessions", 20), facts({}, "2027-01-05", { workouts }), "2027-01-05");
    expect(v.have).toBe(2);
    expect(v.log[0]).toEqual({ date: "2027-01-04", text: "Legs · 20 min", amount: 1 });
  });

  it("writes the brief line in the goal's units", () => {
    const f = facts(
      { "2027-01-01": [work(8)], "2027-01-02": [work(8)], "2027-01-03": [work(8)] },
      "2027-01-03",
    );
    expect(challengeLine(challengeView(ch("work", 100), f, "2027-01-03"))).toBe(
      "January goal: 24 of 100 hours. 2.6 h a day finishes it.",
    );
    const lift = challengeView(
      ch("lift", 135, "bench"),
      facts({}, "2027-01-12", { workouts: [workout(1, "2027-01-03", 50, [120, 5])] }),
      "2027-01-12",
    );
    expect(challengeLine(lift)).toBe("January goal: 120 of 135 lb. 15 lb to go.");
  });
});

describe("Stack's suggestion", () => {
  const month = (days: Record<string, Entry[]>) => {
    const logs = new Map(Object.entries(days).map(([d, e]) => [d, log(d, e)]));
    return dayViews(logs, "2026-12-07", "2026-12-31", "2026-12-07", "2026-12-31");
  };

  it("goes after weekends when they trail weekdays", () => {
    const days: Record<string, Entry[]> = {};
    for (let d = 7; d <= 31; d++) {
      const k = `2026-12-${String(d).padStart(2, "0")}`;
      const dow = new Date(2026, 11, d).getDay();
      days[k] = [5, 6, 0].includes(dow) ? [gym] : WON;
    }
    const s = suggestChallenge("2027-01", month(days));
    expect(s.kind).toBe("weekendWins");
    expect(s.target).toBe(11); // 15 weekend days in January 2027, 70% rounded up
    expect(s.note).toMatch(/^Weekends went 0–9 and weekdays 16–0/);
  });

  it("goes after work when it's the weakest pillar", () => {
    const days: Record<string, Entry[]> = {};
    for (let d = 7; d <= 31; d++)
      days[`2026-12-${String(d).padStart(2, "0")}`] = d % 2 ? WON : [gym, prayer, work(2)];
    const s = suggestChallenge("2027-01", month(days));
    expect(s).toMatchObject({ kind: "work", source: "suggested" });
    expect(s.target % 10).toBe(0);
  });

  it("asks for a few more wins otherwise", () => {
    const days: Record<string, Entry[]> = {};
    for (let d = 7; d <= 31; d++) days[`2026-12-${String(d).padStart(2, "0")}`] = WON;
    expect(suggestChallenge("2027-01", month(days))).toMatchObject({ kind: "wins", target: 31 });
    expect(suggestChallenge("2027-01", [])).toMatchObject({ kind: "wins", target: 21 });
  });
});
