import { describe, expect, it } from "vitest";
import { openDb, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

function setup(now = new Date(2026, 11, 10, 15, 0)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  return buildApp({ db, now: () => now });
}
type Out = {
  focus: { level: number; xp: number; intoLevel: number; todayTraining: number; todayXp: number };
  focusActivities: { id: string; name: string; minMinutes: number }[];
  focusSessions: { id: number; name: string; minutes: number; xp: number; capped: boolean }[];
};

describe("focus training api", () => {
  it("logs a session, earns XP and shows it in history", async () => {
    const app = setup();
    const start = (await app.inject("/api/fitness")).json() as Out;
    expect(start.focus).toMatchObject({ level: 0, xp: 0 });
    expect(start.focusActivities).toHaveLength(8);
    const r = await app.inject({
      method: "POST",
      url: "/api/fitness/focus/sessions",
      payload: { activity: "reading", minutes: 30 },
    });
    expect(r.statusCode).toBe(200);
    const out = r.json() as Out;
    expect(out.focus).toMatchObject({ xp: 6, todayTraining: 6, level: 0, intoLevel: 6 });
    expect(out.focusSessions[0]).toMatchObject({ name: "Reading", minutes: 30, xp: 6, capped: false });
  });

  it("caps training at 6 XP a day and mixes with the 4h work day", async () => {
    const app = setup();
    const post = (activity: string, minutes: number, date?: string) =>
      app.inject({
        method: "POST",
        url: "/api/fitness/focus/sessions",
        payload: { activity, minutes, date },
      });
    await post("meditation", 20);
    const second = (await post("walk", 30)).json() as Out;
    expect(second.focus.todayTraining).toBe(6);
    expect(second.focusSessions[0]).toMatchObject({ name: "Walk outside", xp: 2, capped: true });
    await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-10",
      payload: { entries: [{ pillar: "work", label: "Flow", amount: 4 }], diary: "" },
    });
    const f = ((await app.inject("/api/fitness")).json() as Out).focus;
    expect(f).toMatchObject({ todayXp: 16, xp: 16, level: 1, intoLevel: 6 });
    // yesterday is fine, the day before isn't
    expect((await post("journal", 10, "2026-12-09")).statusCode).toBe(200);
    expect((await post("journal", 10, "2026-12-08")).statusCode).toBe(400);
  });

  it("never touches the Record or W/L", async () => {
    const app = setup();
    const before = (await app.inject("/api/days/2026-12-10")).json();
    await app.inject({
      method: "POST",
      url: "/api/fitness/focus/sessions",
      payload: { activity: "reading", minutes: 60 },
    });
    const after = (await app.inject("/api/days/2026-12-10")).json();
    expect(after).toEqual(before);
    expect((await app.inject("/api/overview")).json().stats).toEqual(
      (await setup().inject("/api/overview")).json().stats,
    );
  });

  it("adds your own activity, which becomes a quick option with its own minimum", async () => {
    const app = setup();
    const r = await app.inject({
      method: "POST",
      url: "/api/fitness/focus/activities",
      payload: { name: "Shooting  hoops", minMinutes: 20 },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json().id).toBe("c:shooting hoops");
    expect((r.json() as Out).focusActivities.at(-1)).toMatchObject({
      name: "Shooting hoops",
      minMinutes: 20,
    });
    const dup = await app.inject({
      method: "POST",
      url: "/api/fitness/focus/activities",
      payload: { name: "shooting hoops", minMinutes: 10 },
    });
    expect(dup.statusCode).toBe(400);
    const s = await app.inject({
      method: "POST",
      url: "/api/fitness/focus/sessions",
      payload: { activity: "c:shooting hoops", minutes: 15 },
    });
    expect((s.json() as Out).focusSessions[0]).toMatchObject({ name: "Shooting hoops", xp: 0 });
    // removing it keeps old sessions (and their name) but drops the quick option
    const del = await app.inject({
      method: "DELETE",
      url: "/api/fitness/focus/activities/c:shooting%20hoops",
    });
    expect(del.statusCode).toBe(200);
    const out = del.json() as Out;
    expect(out.focusActivities).toHaveLength(8);
    expect(out.focusSessions[0]?.name).toBe("Shooting hoops");
    const again = await app.inject({
      method: "POST",
      url: "/api/fitness/focus/sessions",
      payload: { activity: "c:shooting hoops", minutes: 30 },
    });
    expect(again.statusCode).toBe(400);
  });

  it("deletes a session and refuses bad input", async () => {
    const app = setup();
    const r = await app.inject({
      method: "POST",
      url: "/api/fitness/focus/sessions",
      payload: { activity: "breathwork", minutes: 10 },
    });
    const id = r.json().id as number;
    const d = await app.inject({ method: "DELETE", url: `/api/fitness/focus/sessions/${id}` });
    expect((d.json() as Out).focus.xp).toBe(0);
    expect(
      (await app.inject({ method: "DELETE", url: `/api/fitness/focus/sessions/${id}` })).statusCode,
    ).toBe(404);
    for (const payload of [
      { activity: "nap", minutes: 10 },
      { activity: "reading", minutes: 0 },
      { activity: "reading", minutes: 500 },
      { activity: "reading", minutes: 20, date: "2026-12-11" },
      { activity: "reading", minutes: 20, date: "nope" },
      { minutes: 20 },
    ])
      expect(
        (await app.inject({ method: "POST", url: "/api/fitness/focus/sessions", payload })).statusCode,
      ).toBe(400);
  });

  it("counts a session toward its daily win from 2027 on, and takes it back when deleted", async () => {
    const app = setup(new Date(2027, 0, 5, 15, 0));
    const entries = async () =>
      ((await app.inject("/api/days/2027-01-05")).json() as { log: { entries: unknown[] } | null }).log
        ?.entries;
    const post = async (activity: string, minutes: number) =>
      (
        await app.inject({
          method: "POST",
          url: "/api/fitness/focus/sessions",
          payload: { activity, minutes },
        })
      ).json() as Out & { id: number };
    const a = await post("reading", 30);
    await post("reading", 10);
    const m = await post("meditation", 10);
    await post("sprint", 25);
    expect(await entries()).toEqual([
      { pillar: "ment", label: "Reading", amount: 40 },
      { pillar: "grat", label: "Meditation", amount: 0 },
    ]);
    for (const id of [a.id, m.id])
      await app.inject({ method: "DELETE", url: `/api/fitness/focus/sessions/${id}` });
    expect(await entries()).toEqual([{ pillar: "ment", label: "Reading", amount: 10 }]);
  });
  it("turns down Mental on a day before 2027", async () => {
    const r = await setup().inject({
      method: "PUT",
      url: "/api/days/2026-12-10",
      payload: { entries: [{ pillar: "ment", label: "Read", amount: 20 }], diary: "" },
    });
    expect(r.statusCode).toBe(400);
  });
});
