import { describe, expect, it } from "vitest";
import { openDb, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

const WIN = [
  { pillar: "ex", label: "Gym", amount: 60 },
  { pillar: "work", label: "Tutoring", amount: 2 },
  { pillar: "work", label: "Flow", amount: 3 },
  { pillar: "grat", label: "Morning prayer", amount: 0 },
];

function setup(now = new Date(2026, 11, 6, 15, 0)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-01");
  let clock = now;
  const app = buildApp({ db, now: () => clock });
  return { app, db, setClock: (d: Date) => (clock = d) };
}

describe("api", () => {
  it("saves a day with several work sessions and wins it", async () => {
    const { app } = setup();
    const r = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-06",
      payload: { entries: WIN, diary: "good" },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ result: "won", locked: false, log: { diary: "good" } });
    expect(r.json().log.entries).toHaveLength(4);
    expect(r.json().log.editedAt).toBeNull();
    const o = (await app.inject("/api/overview")).json();
    expect(o.stats).toMatchObject({ wins: 1, losses: 5, streak: 1 });
  });

  it("marks a fixed locked day as edited", async () => {
    const { app } = setup();
    const r = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-03",
      payload: { entries: WIN, diary: "" },
    });
    expect(r.json().locked).toBe(true);
    expect(r.json().log.editedAt).not.toBeNull();
  });

  it("refuses future days and impossible hours", async () => {
    const { app } = setup();
    const f = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-07",
      payload: { entries: [], diary: "" },
    });
    expect(f.statusCode).toBe(400);
    const h = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-06",
      payload: { entries: [{ pillar: "work", label: "Flow", amount: 30 }], diary: "" },
    });
    expect(h.statusCode).toBe(400);
    expect(h.json().error).toMatch(/16 hours/);
  });

  it("logs after midnight against yesterday until 4 AM", async () => {
    const { app } = setup(new Date(2026, 11, 7, 1, 30));
    expect((await app.inject("/api/overview")).json().today).toBe("2026-12-06");
    const r = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-06",
      payload: { entries: WIN, diary: "" },
    });
    expect(r.json()).toMatchObject({ locked: false, log: { editedAt: null } });
  });

  it("allows two rest days a month and keeps the streak", async () => {
    const { app } = setup();
    for (const d of ["2026-12-04", "2026-12-05"])
      await app.inject({ method: "PUT", url: `/api/days/${d}`, payload: { entries: WIN, diary: "" } });
    const a = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-01/rest",
      payload: { reason: "Sick" },
    });
    const b = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-02/rest",
      payload: { reason: "Travel" },
    });
    const c = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-03/rest",
      payload: { reason: "Lazy" },
    });
    expect([a.statusCode, b.statusCode, c.statusCode]).toEqual([200, 200, 409]);
    expect(a.json().result).toBe("rest");
    const o = (await app.inject("/api/overview")).json();
    expect(o.stats).toMatchObject({ wins: 2, losses: 1, streak: 2 });
    const u = await app.inject({ method: "DELETE", url: "/api/days/2026-12-01/rest" });
    expect(u.json().result).toBe("nolog");
  });

  it("a cashed credit takes only the workout off: the day is still won or lost", async () => {
    const { app } = setup();
    const REST = WIN.filter((e) => e.pillar !== "ex");
    const day = (d: string) => `/api/days/${d}`;
    const off = (d: string) =>
      app.inject({ method: "PUT", url: `${day(d)}/workout-off`, payload: { reason: "Recovery" } });
    const save = (d: string, entries: object[]) =>
      app.inject({ method: "PUT", url: day(d), payload: { entries, diary: "" } });

    // the workout alone doesn't win it; work and gratitude do
    expect((await off("2026-12-06")).json()).toMatchObject({
      result: "live",
      log: { workoutOff: "Recovery" },
    });
    expect((await app.inject("/api/overview")).json().insurance).toMatchObject({ cover: "off", left: 1 });
    expect((await save("2026-12-06", REST)).json()).toMatchObject({
      result: "won",
      log: { workoutOff: "Recovery" },
    });
    // a past day with the workout off and no work is a loss, not a pass
    await save(
      "2026-12-05",
      REST.filter((e) => e.pillar === "grat"),
    );
    expect((await off("2026-12-05")).json().result).toBe("lost");
    const o = (await app.inject("/api/overview")).json();
    expect(o.stats).toMatchObject({ wins: 1, streak: 1 });

    // both credits are gone, for a workout off and for a full rest day
    expect((await off("2026-12-04")).statusCode).toBe(409);
    const rest = await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-04/rest",
      payload: { reason: "Sick" },
    });
    expect(rest.statusCode).toBe(409);

    // undo gives the credit back and reopens the day
    const u = await app.inject({ method: "DELETE", url: `${day("2026-12-06")}/workout-off` });
    expect(u.json()).toMatchObject({ result: "live", log: { workoutOff: null } });
    expect((await app.inject("/api/overview")).json().insurance.left).toBe(1);
  });

  it("won't spend a credit on a done workout or a rest day, and a rest day replaces a workout off", async () => {
    const { app } = setup();
    const url = "/api/days/2026-12-06";
    const off = () =>
      app.inject({ method: "PUT", url: `${url}/workout-off`, payload: { reason: "Recovery" } });
    await app.inject({ method: "PUT", url, payload: { entries: WIN, diary: "" } });
    expect((await off()).statusCode).toBe(409);
    await app.inject({ method: "PUT", url, payload: { entries: [], diary: "" } });
    expect((await off()).statusCode).toBe(200);
    const r = await app.inject({ method: "PUT", url: `${url}/rest`, payload: { reason: "Sick" } });
    expect(r.json()).toMatchObject({ result: "rest", log: { rest: "Sick", workoutOff: null } });
    expect((await off()).statusCode).toBe(409);
  });

  it("returns a month of results", async () => {
    const { app } = setup();
    const r = (await app.inject("/api/days?from=2026-11-29&to=2026-12-12")).json() as { result: string }[];
    expect(r.map((d) => d.result).slice(0, 9)).toEqual([
      "before",
      "before",
      "nolog",
      "nolog",
      "nolog",
      "nolog",
      "nolog",
      "live",
      "future",
    ]);
    expect((await app.inject("/api/days?from=bad&to=2026-12-12")).statusCode).toBe(400);
  });
});

describe("ideas api", () => {
  const post = (app: ReturnType<typeof setup>["app"], date: string, payload: object) =>
    app.inject({ method: "POST", url: `/api/days/${date}/ideas`, payload });

  it("saves several ideas to a day without touching the result", async () => {
    const { app } = setup();
    const a = await post(app, "2026-12-06", { text: "  Clip series:  bad beats ", tag: "content" });
    const b = await post(app, "2026-12-06", { text: "Flow line moves" });
    expect(a.statusCode).toBe(201);
    expect(a.json()).toMatchObject({ date: "2026-12-06", text: "Clip series: bad beats", tag: "content" });
    expect(b.json().tag).toBe("random");
    const day = (await app.inject("/api/days/2026-12-06")).json();
    expect(day.ideas).toHaveLength(2);
    expect(day.result).toBe("live");
    expect(day.log).toBeNull();
  });

  it("keeps an empty past day a no-log, even with ideas, and doesn't mark it edited", async () => {
    const { app } = setup();
    await post(app, "2026-12-03", { text: "Sunday recap" });
    const day = (await app.inject("/api/days/2026-12-03")).json();
    expect(day.result).toBe("nolog");
    const o = (await app.inject("/api/overview")).json();
    expect(o.stats).toMatchObject({ wins: 0, losses: 5 });
  });

  it("refuses empty, too long, future and over-the-limit ideas", async () => {
    const { app } = setup();
    expect((await post(app, "2026-12-06", { text: "   " })).statusCode).toBe(400);
    const long = await post(app, "2026-12-06", { text: "x".repeat(281) });
    expect(long.json().error).toMatch(/280/);
    expect((await post(app, "2026-12-07", { text: "tomorrow" })).statusCode).toBe(400);
    expect((await post(app, "2026-12-06", { text: "x", tag: "nope" })).statusCode).toBe(400);
    for (let i = 0; i < 50; i++) await post(app, "2026-12-05", { text: `idea ${i}` });
    const over = await post(app, "2026-12-05", { text: "one more" });
    expect(over.json().error).toMatch(/50 ideas a day/);
  });

  it("lists, searches, pins, marks used and deletes", async () => {
    const { app } = setup();
    const old = (await post(app, "2026-12-02", { text: "Rating rule explainer", tag: "content" })).json();
    const mid = (await post(app, "2026-12-04", { text: "Group tutoring", tag: "money" })).json();
    await post(app, "2026-12-06", { text: "Streak badges", tag: "build" });

    await app.inject({ method: "PATCH", url: `/api/ideas/${old.id}`, payload: { pinned: true } });
    const all = (await app.inject("/api/ideas")).json() as { text: string }[];
    expect(all.map((i) => i.text)).toEqual(["Rating rule explainer", "Streak badges", "Group tutoring"]);

    expect((await app.inject("/api/ideas?q=tutor")).json()).toHaveLength(1);
    expect((await app.inject("/api/ideas?tag=build")).json()).toHaveLength(1);
    expect((await app.inject("/api/ideas?tag=nope")).statusCode).toBe(400);

    const used = await app.inject({ method: "PATCH", url: `/api/ideas/${mid.id}`, payload: { used: true } });
    expect(used.json()).toMatchObject({ used: true });
    const blank = await app.inject({ method: "PATCH", url: `/api/ideas/${mid.id}`, payload: { text: " " } });
    expect(blank.statusCode).toBe(400);

    expect((await app.inject({ method: "DELETE", url: `/api/ideas/${mid.id}` })).statusCode).toBe(200);
    expect((await app.inject({ method: "DELETE", url: `/api/ideas/${mid.id}` })).statusCode).toBe(404);
    expect((await app.inject({ method: "PATCH", url: "/api/ideas/999", payload: {} })).statusCode).toBe(404);
    expect((await app.inject("/api/ideas")).json()).toHaveLength(2);
  });

  it("keeps content details, stages and board spots", async () => {
    const { app, db } = setup();
    const made = await post(app, "2026-12-06", {
      text: "Parlay math in 30 seconds",
      tag: "content",
      details: "Show the real odds on screen.",
      boardX: 232,
      boardY: 0,
    });
    expect(made.json()).toMatchObject({
      details: "Show the real odds on screen.",
      stage: "idea",
      boardX: 232,
    });
    const id = made.json().id;
    const patch = (payload: object) => app.inject({ method: "PATCH", url: `/api/ideas/${id}`, payload });

    expect((await patch({ stage: "making" })).json()).toMatchObject({ stage: "making", used: false });
    expect((await patch({ stage: "posted" })).json()).toMatchObject({ stage: "posted", used: true });
    // un-using it on the Ideas page sends it back to Idea
    expect((await patch({ used: false })).json()).toMatchObject({ stage: "idea", used: false });
    expect((await patch({ used: true })).json()).toMatchObject({ stage: "posted", used: true });

    expect((await patch({ boardX: 40.5, boardY: -12 })).json()).toMatchObject({ boardX: 40.5, boardY: -12 });
    expect((await patch({ boardX: 1e9 })).statusCode).toBe(400);
    expect((await patch({ stage: "filming" })).statusCode).toBe(400);
    const long = await patch({ details: "x".repeat(2001) });
    expect(long.json().error).toMatch(/2000/);

    // still words only: the day is untouched
    expect((await app.inject("/api/days/2026-12-06")).json().log).toBeNull();
    expect((await app.inject("/api/ideas?q=real odds")).json()).toHaveLength(1);
    void db;
  });
});
