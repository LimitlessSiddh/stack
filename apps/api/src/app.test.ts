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
