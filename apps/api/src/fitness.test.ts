import { describe, expect, it } from "vitest";
import { openDb, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

function setup(now = new Date(2026, 11, 6, 15, 0)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-01");
  return buildApp({ db, now: () => now });
}
const bench = (weight: number, reps = 5) => ({ exercise: "bench", sets: [{ weight, reps }] });

describe("health api", () => {
  it("logs a workout, adds it to the Record once, and edits it", async () => {
    const app = setup();
    await app.inject({ method: "PUT", url: "/api/fitness/profile", payload: { height: 70 } });
    await app.inject({ method: "PUT", url: "/api/fitness/weigh-ins/2026-12-06", payload: { weight: 180 } });
    const r = await app.inject({
      method: "POST",
      url: "/api/fitness/workouts",
      payload: { date: "2026-12-06", minutes: 45, exercises: [bench(185)], addToRecord: true },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.recorded).toBe(true);
    expect(body.workouts[0]).toMatchObject({ name: "Chest", minutes: 45 });
    expect(body.stats.muscles.find((m: { muscle: string }) => m.muscle === "chest").level).toBeGreaterThan(0);
    const day = (await app.inject("/api/days/2026-12-06")).json();
    expect(day.log.entries).toEqual([expect.objectContaining({ pillar: "ex", label: "Chest", amount: 45 })]);
    expect(day.reports).toEqual([expect.objectContaining({ workoutId: body.id, sets: 1, xp: 20 })]);

    const e = await app.inject({
      method: "PUT",
      url: `/api/fitness/workouts/${body.id}`,
      payload: { date: "2026-12-06", name: "Push", minutes: 50, exercises: [bench(195)], addToRecord: true },
    });
    expect(e.json().recorded).toBe(false);
    expect((await app.inject("/api/days/2026-12-06")).json().log.entries).toHaveLength(1);
  });

  it("levels up Focus once a day when work reaches 4 hours", async () => {
    const app = setup();
    const focus = async () => (await app.inject("/api/fitness")).json().focus;
    expect(await focus()).toMatchObject({ level: 0, today: false, todayHours: 0 });
    const put = (date: string, hours: number[]) =>
      app.inject({
        method: "PUT",
        url: `/api/days/${date}`,
        payload: { entries: hours.map((h) => ({ pillar: "work", label: "Flow", amount: h })), diary: "" },
      });
    await put("2026-12-06", [2, 1.5]);
    expect(await focus()).toMatchObject({ level: 0, todayHours: 3.5 });
    await put("2026-12-06", [2, 2]);
    expect(await focus()).toMatchObject({ level: 1, today: true, streak: 1 });
    await put("2026-12-05", [6]);
    expect(await focus()).toMatchObject({ level: 2, streak: 2 });
    // days before the start never count
    const old = await app.inject({
      method: "PUT",
      url: "/api/days/2026-11-30",
      payload: { entries: [{ pillar: "work", label: "Flow", amount: 5 }], diary: "" },
    });
    expect(old.statusCode).toBe(200);
    expect((await focus()).level).toBe(2);
  });

  it("never adds to a locked day", async () => {
    const app = setup();
    const r = await app.inject({
      method: "POST",
      url: "/api/fitness/workouts",
      payload: { date: "2026-12-02", minutes: 45, exercises: [bench(135)], addToRecord: true },
    });
    expect(r.json().recorded).toBe(false);
    expect((await app.inject("/api/days/2026-12-02")).json().log).toBeNull();
  });

  it("keeps typed-in exercises and rejects bad input", async () => {
    const app = setup();
    const ok = await app.inject({
      method: "POST",
      url: "/api/fitness/workouts",
      payload: {
        date: "2026-12-06",
        exercises: [{ exercise: "c:Hip Thrust", muscle: "legs", sets: [{ weight: 225, reps: 8 }] }],
      },
    });
    expect(ok.json().workouts[0].exercises[0]).toMatchObject({ exercise: "c:hip thrust", muscle: "legs" });
    const future = await app.inject({
      method: "POST",
      url: "/api/fitness/workouts",
      payload: { date: "2026-12-09", exercises: [bench(1)] },
    });
    expect(future.statusCode).toBe(400);
    const none = await app.inject({
      method: "POST",
      url: "/api/fitness/workouts",
      payload: { date: "2026-12-06", exercises: [] },
    });
    expect(none.json().error).toMatch(/at least one exercise/);
    const bw = await app.inject({
      method: "PUT",
      url: "/api/fitness/weigh-ins/2026-12-06",
      payload: { weight: 5 },
    });
    expect(bw.statusCode).toBe(400);
    const del = await app.inject({ method: "DELETE", url: "/api/fitness/workouts/999" });
    expect(del.statusCode).toBe(404);
  });

  it("still answers the server health check", async () => {
    expect((await setup().inject("/api/health")).json()).toEqual({ ok: true });
  });

  it("charts the big three from real top sets and tracks a body goal from the day it's set", async () => {
    const app = setup();
    const none = (await app.inject("/api/fitness")).json().progress;
    expect(none.lifts.map((l: { exercise: string }) => l.exercise)).toEqual(["squat", "bench", "deadlift"]);
    expect(none.lifts.every((l: { sessions: unknown[] }) => l.sessions.length === 0)).toBe(true);
    expect(none.goal).toBeNull();

    // a goal needs a weight to count from
    const early = await app.inject({
      method: "PUT",
      url: "/api/fitness/profile",
      payload: { goalWeight: 160, goalKind: "gain" },
    });
    expect(early.statusCode).toBe(400);
    await app.inject({ method: "PUT", url: "/api/fitness/weigh-ins/2026-12-06", payload: { weight: 148.2 } });
    const wrong = await app.inject({
      method: "PUT",
      url: "/api/fitness/profile",
      payload: { goalWeight: 140, goalKind: "gain" },
    });
    expect(wrong.json().error).toMatch(/over/);
    const ok = await app.inject({
      method: "PUT",
      url: "/api/fitness/profile",
      payload: { goalWeight: 160, goalKind: "gain" },
    });
    expect(ok.json().profile).toMatchObject({ goalKind: "gain", goalSince: "2026-12-06" });
    expect(ok.json().progress.goal).toMatchObject({ kind: "gain", total: 11.8, left: 11.8, done: 0 });

    // other profile changes keep the goal's start day
    const h = await app.inject({ method: "PUT", url: "/api/fitness/profile", payload: { height: 67 } });
    expect(h.json().profile.goalSince).toBe("2026-12-06");

    const r = await app.inject({
      method: "POST",
      url: "/api/fitness/workouts",
      payload: {
        date: "2026-12-06",
        minutes: 45,
        exercises: [
          {
            exercise: "squat",
            sets: [
              { weight: 135, reps: 8 },
              { weight: 185, reps: 5 },
            ],
          },
        ],
      },
    });
    const squat = r.json().progress.lifts[0];
    expect(squat.best).toMatchObject({ weight: 185, reps: 5 });

    const off = await app.inject({
      method: "PUT",
      url: "/api/fitness/profile",
      payload: { goalWeight: null },
    });
    expect(off.json().profile).toMatchObject({ goalWeight: null, goalKind: null, goalSince: null });
  });
});
