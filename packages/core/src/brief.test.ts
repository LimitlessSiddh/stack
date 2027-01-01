import { describe, expect, it } from "vitest";
import { briefDue, morningBrief, shieldCall, weekendShield } from "./brief.js";
import type { Plan } from "./plan.js";
import { computeStats, dayViews } from "./stats.js";
import type { DayLog, Entry } from "./types.js";

const gym: Entry = { pillar: "ex", label: "Gym", amount: 45 };
const prayer: Entry = { pillar: "grat", label: "Prayer", amount: 0 };
const work = (amount: number): Entry => ({ pillar: "work", label: "Flow", amount });
const WON = [gym, prayer, work(4)];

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

const START = "2026-12-07"; // a Monday
function record(days: Record<string, Entry[] | "rest">, today: string) {
  const logs = new Map(
    Object.entries(days).map(([d, e]) => [d, e === "rest" ? log(d, [], "Sick") : log(d, e)]),
  );
  return {
    today,
    views: dayViews(logs, START, today, START, today),
    stats: computeStats(logs, START, today),
  };
}

// week 1: won Mon-Thu, lost Fri-Sun (Sat with nothing logged)
const WEEK1: Record<string, Entry[]> = {
  "2026-12-07": WON,
  "2026-12-08": WON,
  "2026-12-09": WON,
  "2026-12-10": WON,
  "2026-12-11": [gym, work(2.5)],
  "2026-12-13": [prayer],
};

const plan = (blocks: Plan["blocks"]): Plan => ({ date: "2026-12-14", dump: "", blocks, updatedAt: "" });
const block = (
  title: string,
  start: number,
  kind: Plan["blocks"][number]["kind"],
  priority: number | null,
) => ({
  title,
  start,
  end: start + 60,
  kind,
  priority,
  done: false,
});

describe("brief timing", () => {
  it("sends the morning brief 9 AM to 2 PM and the shield Friday evening", () => {
    expect(briefDue(new Date(2026, 11, 14, 8, 59))).toBeNull();
    expect(briefDue(new Date(2026, 11, 14, 9, 0))).toBe("morning");
    expect(briefDue(new Date(2026, 11, 14, 13, 59))).toBe("morning");
    expect(briefDue(new Date(2026, 11, 14, 17, 0))).toBeNull();
    expect(briefDue(new Date(2026, 11, 18, 16, 59))).toBeNull();
    expect(briefDue(new Date(2026, 11, 18, 17, 0))).toBe("shield");
    expect(briefDue(new Date(2026, 11, 19, 17, 0))).toBeNull();
  });
});

describe("weekend shield", () => {
  it("splits the record into weekdays (Mon-Thu) and weekends (Fri-Sun)", () => {
    const r = record(WEEK1, "2026-12-14");
    const s = weekendShield(r.views, r.today);
    expect(s.weekdays).toEqual({ wins: 4, losses: 0 });
    expect(s.weekends).toEqual({ wins: 0, losses: 3 });
    expect(s.active).toBe(false);
  });

  it("points at the coming weekend on a weekday and at this one on Fri-Sun", () => {
    const mon = record(WEEK1, "2026-12-14");
    expect(weekendShield(mon.views, mon.today).days.map((d) => d.date)).toEqual([
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    const sat = record({ ...WEEK1, "2026-12-18": WON }, "2026-12-19");
    const s = weekendShield(sat.views, sat.today);
    expect(s.active).toBe(true);
    expect(s.days).toEqual([
      { date: "2026-12-18", result: "won" },
      { date: "2026-12-19", result: "live" },
      { date: "2026-12-20", result: "future" },
    ]);
  });

  it("calls out the leak on Friday", () => {
    const r = record(WEEK1, "2026-12-18");
    const m = shieldCall(weekendShield(r.views, r.today), 2);
    expect(m.title).toBe("Weekend shield up: weekends are 0–3");
    expect(m.body).toBe(
      [
        "Weekdays 4–4, weekends 0–3.",
        "Win Friday, Saturday and Sunday to go 3–0.",
        "Send Claude your Saturday list tonight so it's planned when you wake up.",
        "2 rest credits left if you need one.",
      ].join("\n"),
    );
  });

  it("doesn't call it a leak when weekends are winning", () => {
    const r = record({ ...WEEK1, "2026-12-11": WON, "2026-12-12": WON, "2026-12-13": WON }, "2026-12-18");
    expect(shieldCall(weekendShield(r.views, r.today), 0).title).toBe("Weekend shield up: 3 days to win");
  });
});

describe("morning brief", () => {
  it("says how yesterday went, the record, and the Top 3", () => {
    const r = record({ ...WEEK1, "2026-12-14": WON }, "2026-12-15");
    const m = morningBrief({
      ...r,
      restLeft: 2,
      plan: plan([
        block("Flow sprint", 10 * 60, "work", 1),
        block("Gym", 15 * 60, "ex", 2),
        block("Flow again", 16 * 60, "work", null),
        block("Flow late", 21 * 60, "work", null),
        block("Flow later", 22 * 60, "work", null),
        block("Call mom", 23 * 60, "grat", 3),
      ]),
    });
    expect(m.title).toBe("Good morning. Record 5–3, streak 1");
    expect(m.body).toBe(
      [
        "Yesterday: won ✓",
        "Top 3:",
        "1. Flow sprint (10 AM)",
        "2. Gym (3 PM)",
        "3. Call mom (11 PM)",
        "2 rest credits left this month.",
      ].join("\n"),
    );
  });

  it("says exactly why yesterday was lost, and nudges for a plan", () => {
    const r = record(WEEK1, "2026-12-12");
    const m = morningBrief({ ...r, restLeft: 1, plan: undefined });
    expect(m.title).toBe("Good morning. Record 4–1");
    expect(m.body.split("\n")).toEqual([
      "Yesterday: lost ✗ (financial 2.5 h of 4, no spiritual)",
      "No plan for today yet. Send Claude your list.",
      "Weekend shield: weekends are 0–1. Win this one.",
      "1 rest credit left this month.",
    ]);
  });

  it("flags a plan that can't win the day, and an empty or rest yesterday", () => {
    const r = record({ ...WEEK1, "2026-12-14": "rest" }, "2026-12-15");
    const m = morningBrief({ ...r, restLeft: 0, plan: plan([block("Errands", 10 * 60, "task", 1)]) });
    expect(m.body.split("\n")).toEqual([
      "Yesterday: rest day",
      "Top 3:",
      "1. Errands (10 AM)",
      "Heads up: today's plan doesn't cover all 3 wins.",
      "No rest credits left this month.",
    ]);
    const sun = record(WEEK1, "2026-12-13");
    expect(morningBrief({ ...sun, restLeft: 2, plan: undefined }).body.split("\n")[0]).toBe(
      "Yesterday: lost ✗ (nothing logged)",
    );
  });
});

describe("morning brief with a monthly challenge", () => {
  it("adds the goal line after the plan", () => {
    const r = record({ ...WEEK1, "2026-12-14": WON }, "2026-12-15");
    const m = morningBrief({
      ...r,
      restLeft: 2,
      plan: undefined,
      challenge: {
        challenge: { month: "2026-12", kind: "posts", target: 20, exercise: null, source: "set", note: "" },
        title: "Post 20 videos",
        unit: "videos",
        from: 0,
        have: 6,
        target: 20,
        status: "live",
        day: 15,
        days: 31,
        daysLeft: 16,
        needed: 14,
        perDay: 0.8,
        paceDate: null,
        doneOn: null,
        log: [],
      },
    });
    expect(m.body.split("\n")).toEqual([
      "Yesterday: won ✓",
      "No plan for today yet. Send Claude your list.",
      "December goal: 6 of 20 videos. 0.8 a day finishes it.",
      "2 rest credits left this month.",
    ]);
  });
});
