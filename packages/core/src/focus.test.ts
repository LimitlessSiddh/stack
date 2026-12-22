import { describe, expect, it } from "vitest";
import {
  FOCUS_ACTIVITIES,
  FOCUS_RULES,
  activityMap,
  addDays,
  focusActivityProblem,
  focusCustomId,
  focusSessionProblem,
  focusStats,
  isFocusDay,
  scoreSessions,
  sessionXp,
  type DayLog,
  type Entry,
  type FocusActivity,
  type FocusSession,
} from "./index.js";

const work = (amount: number, label = "Flow"): Entry => ({ pillar: "work", label, amount });
const ex = (amount: number): Entry => ({ pillar: "ex", label: "Gym", amount });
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
const START = "2026-12-07";

describe("focus", () => {
  it("is a focus day at 4 hours of work, with entries adding up", () => {
    expect(isFocusDay(log(START, [work(4)]))).toBe(true);
    expect(isFocusDay(log(START, [work(2, "Tutoring"), work(2)]))).toBe(true);
    expect(isFocusDay(log(START, [work(3.5)]))).toBe(false);
    expect(isFocusDay(log(START, [work(3.5), ex(60)]))).toBe(false);
  });

  it("never counts a rest day", () => {
    expect(isFocusDay(log(START, [work(6)], { rest: "Sick" }))).toBe(false);
  });

  it("levels up once per focus day, however many hours", () => {
    const f = focusStats([log("2026-12-07", [work(4)]), log("2026-12-08", [work(10)])], START, "2026-12-09");
    expect(f.level).toBe(2);
    expect(f.days).toBe(2);
  });

  it("starts at 0", () => {
    expect(focusStats([], START, START)).toEqual({
      level: 0,
      xp: 0,
      intoLevel: 0,
      days: 0,
      todayHours: 0,
      today: false,
      todayTraining: 0,
      todayXp: 0,
      streak: 0,
      last: null,
    });
  });

  it("ignores days before the start and after today", () => {
    const f = focusStats(
      [log("2026-12-06", [work(5)]), log("2026-12-07", [work(5)]), log("2026-12-10", [work(5)])],
      START,
      "2026-12-09",
    );
    expect(f.days).toBe(1);
    expect(f.last).toBe("2026-12-07");
  });

  it("levels up today the moment work reaches 4 hours", () => {
    const before = focusStats([log("2026-12-09", [work(3)])], START, "2026-12-09");
    expect(before).toMatchObject({ level: 0, today: false, todayHours: 3 });
    const after = focusStats([log("2026-12-09", [work(3), work(1)])], START, "2026-12-09");
    expect(after).toMatchObject({ level: 1, today: true, todayHours: 4 });
  });

  it("counts a streak through today, or through yesterday while today is open", () => {
    const logs = [
      log("2026-12-07", [work(4)]),
      log("2026-12-08", [work(1)]),
      log("2026-12-09", [work(4)]),
      log("2026-12-10", [work(4)]),
    ];
    expect(focusStats(logs, START, "2026-12-10").streak).toBe(2);
    expect(focusStats(logs, START, "2026-12-11").streak).toBe(2);
    expect(focusStats(logs, START, "2026-12-12").streak).toBe(0);
  });

  it("caps the level at 100 but keeps counting days", () => {
    const logs = Array.from({ length: 120 }, (_, i) => log(addDays(START, i), [work(4)]));
    const f = focusStats(logs, START, addDays(START, 119));
    expect(f.level).toBe(FOCUS_RULES.maxLevel);
    expect(f.days).toBe(120);
    expect(f.streak).toBe(120);
  });
});

let nextId = 1;
const ses = (date: string, activity: string, minutes: number): FocusSession => ({
  id: nextId++,
  date,
  activity,
  minutes,
});
const T = "2026-12-10";

describe("focus training", () => {
  it("ships the eight quick options, each with a minimum", () => {
    expect(FOCUS_ACTIVITIES.map((a) => a.id)).toEqual([
      "meditation",
      "breathwork",
      "reading",
      "walk",
      "yoga",
      "sprint",
      "journal",
      "drill",
    ]);
    expect(FOCUS_ACTIVITIES.every((a) => a.minMinutes >= 5)).toBe(true);
    expect(activityMap().get("reading")?.minMinutes).toBe(20);
  });

  it("earns 1 XP per 5 minutes, only from the activity's minimum", () => {
    expect(sessionXp(19, 20)).toBe(0);
    expect(sessionXp(20, 20)).toBe(4);
    expect(sessionXp(34, 20)).toBe(6);
    expect(sessionXp(5, 5)).toBe(1);
    expect(sessionXp(0, 5)).toBe(0);
  });

  it("keeps every level the same when there is no training: a work day is still one level", () => {
    const logs = [log("2026-12-07", [work(4)]), log("2026-12-08", [work(5)]), log("2026-12-09", [work(1)])];
    const f = focusStats(logs, START, T);
    expect(f).toMatchObject({ level: 2, xp: 20, intoLevel: 0, days: 2 });
  });

  it("adds training XP to the Focus bar, and 10 XP makes a level", () => {
    const f = focusStats([], START, T, [ses(T, "reading", 30), ses("2026-12-09", "meditation", 20)]);
    expect(f).toMatchObject({ xp: 10, level: 1, intoLevel: 0, todayTraining: 6, todayXp: 6 });
  });

  it("caps training at 6 XP a day, filled in the order sessions were logged", () => {
    const list = [ses(T, "meditation", 20), ses(T, "reading", 60), ses(T, "walk", 30)];
    const f = focusStats([], START, T, list);
    expect(f.todayTraining).toBe(FOCUS_RULES.dailyTrainingXp);
    const scored = scoreSessions(list, [], START, T);
    const by = (a: string) => scored.find((s) => s.activity === a)!;
    expect(by("meditation")).toMatchObject({ xp: 4, capped: false });
    expect(by("reading")).toMatchObject({ xp: 2, capped: true });
    expect(by("walk")).toMatchObject({ xp: 0, capped: true });
  });

  it("stacks a work day and a full training day: at most 16 XP a day", () => {
    const f = focusStats([log(T, [work(4)])], START, T, [ses(T, "reading", 240)]);
    expect(f).toMatchObject({ todayXp: 16, xp: 16, level: 1, intoLevel: 6, today: true });
  });

  it("gives nothing under the minimum, but keeps the session", () => {
    const scored = scoreSessions([ses(T, "reading", 15)], [], START, T);
    expect(scored[0]).toMatchObject({ name: "Reading", xp: 0, capped: false, minMinutes: 20 });
    expect(focusStats([], START, T, [ses(T, "reading", 15)]).xp).toBe(0);
  });

  it("ignores sessions before the start or after today", () => {
    const f = focusStats([], START, T, [ses("2026-12-06", "reading", 60), ses("2026-12-11", "reading", 60)]);
    expect(f.xp).toBe(0);
  });

  it("counts training on rest days (it never touches W/L)", () => {
    const f = focusStats([log(T, [work(6)], { rest: "Sick" })], START, T, [ses(T, "breathwork", 10)]);
    expect(f).toMatchObject({ days: 0, xp: 2, today: false });
  });

  it("counts your own activities with their own minimum", () => {
    const hoops: FocusActivity = {
      id: focusCustomId("  Shooting   hoops "),
      name: "Shooting hoops",
      minMinutes: 30,
    };
    expect(hoops.id).toBe("c:shooting hoops");
    const scored = scoreSessions([ses(T, hoops.id, 25), ses(T, hoops.id, 30)], [hoops], START, T);
    expect(scored.map((s) => s.xp)).toEqual([6, 0]);
    expect(scored[0]!.name).toBe("Shooting hoops");
  });

  it("runs the streak through any day with Focus XP", () => {
    const f = focusStats([log("2026-12-08", [work(4)])], START, T, [
      ses("2026-12-09", "walk", 20),
      ses(T, "walk", 20),
    ]);
    expect(f.streak).toBe(3);
    expect(f.last).toBe(T);
  });

  it("caps the level at 100", () => {
    const logs = Array.from({ length: 99 }, (_, i) => log(addDays(START, i), [work(4)]));
    const today = addDays(START, 98);
    const f = focusStats(logs, START, today, [ses(today, "reading", 240)]);
    expect(f.level).toBe(99);
    const g = focusStats(logs, START, today, [
      ses(today, "reading", 240),
      ses(addDays(today, -1), "reading", 60),
    ]);
    expect(g.level).toBe(FOCUS_RULES.maxLevel);
    expect(g.intoLevel).toBe(0);
  });
});

describe("focus session checks", () => {
  const acts = activityMap();
  it("accepts today and yesterday only", () => {
    expect(focusSessionProblem({ date: T, activity: "reading", minutes: 30 }, T, acts)).toBeNull();
    expect(focusSessionProblem({ date: "2026-12-09", activity: "reading", minutes: 30 }, T, acts)).toBeNull();
    expect(focusSessionProblem({ date: "2026-12-08", activity: "reading", minutes: 30 }, T, acts)).toMatch(
      /day after/,
    );
    expect(focusSessionProblem({ date: "2026-12-11", activity: "reading", minutes: 30 }, T, acts)).toMatch(
      /hasn't/,
    );
  });
  it("needs a known activity and sane minutes", () => {
    expect(focusSessionProblem({ date: T, activity: "nap", minutes: 30 }, T, acts)).toMatch(/activity/);
    expect(focusSessionProblem({ date: T, activity: "reading", minutes: 0 }, T, acts)).toMatch(/minutes/);
    expect(focusSessionProblem({ date: T, activity: "reading", minutes: 2.5 }, T, acts)).toMatch(/minutes/);
    expect(focusSessionProblem({ date: T, activity: "reading", minutes: 241 }, T, acts)).toMatch(/4 hours/);
  });
  it("checks your own activities", () => {
    const mine: FocusActivity[] = [{ id: "c:chess", name: "Chess", minMinutes: 10 }];
    expect(focusActivityProblem({ name: "Shooting hoops", minMinutes: 15 }, mine)).toBeNull();
    expect(focusActivityProblem({ name: "  ", minMinutes: 15 }, mine)).toMatch(/name/);
    expect(focusActivityProblem({ name: "chess", minMinutes: 15 }, mine)).toMatch(/already/);
    expect(focusActivityProblem({ name: "reading", minMinutes: 15 }, mine)).toMatch(/already/);
    expect(focusActivityProblem({ name: "Hoops", minMinutes: 3 }, mine)).toMatch(/minimum/);
    expect(focusActivityProblem({ name: "x".repeat(31), minMinutes: 10 }, mine)).toMatch(/30/);
  });
});
