import { describe, expect, it } from "vitest";
import { openDb, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

const h = (hour: number, min = 0) => hour * 60 + min;
const BLOCKS = [
  { start: h(9), end: h(9, 30), title: "Pray", kind: "grat" },
  { start: h(9, 30), end: h(11, 30), title: "Flow: landing page", kind: "work", priority: 1 },
  { start: h(11, 30), end: h(12, 30), title: "Gym: push day", kind: "ex" },
  { start: h(15), end: h(17), title: "Tutoring", kind: "work", priority: 2 },
];

function setup(now = new Date(2026, 11, 10, 10, 48)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  const app = buildApp({ db, now: () => now });
  return { app, db };
}

describe("plan api", () => {
  it("has no plan until one is sent, but always shows lunch and dinner", async () => {
    const { app } = setup();
    const r = (await app.inject("/api/plan/2026-12-10")).json();
    expect(r.plan).toBeNull();
    expect(r.items.map((i: { title: string }) => i.title)).toEqual(["Lunch", "Dinner"]);
  });

  it("saves a plan with what was sent and the meals filled in", async () => {
    const { app } = setup();
    const r = await app.inject({
      method: "PUT",
      url: "/api/plan/2026-12-10",
      payload: { dump: "tmrw: flow, tutoring, gym, pray", blocks: BLOCKS },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.plan.dump).toBe("tmrw: flow, tutoring, gym, pray");
    expect(body.plan.blocks).toHaveLength(4);
    expect(body.items).toHaveLength(6);
    expect(body.items[4]).toMatchObject({ title: "Tutoring", priority: 2, done: false });
  });

  it("refuses a block over lunch, and days that are over or too far ahead", async () => {
    const { app } = setup();
    const lunch = await app.inject({
      method: "PUT",
      url: "/api/plan/2026-12-10",
      payload: { blocks: [{ start: h(12, 45), end: h(13, 15), title: "Call", kind: "task" }] },
    });
    expect(lunch.statusCode).toBe(400);
    expect(lunch.json().error).toBe("Call runs into lunch (1 PM to 1:30 PM).");
    const past = await app.inject({ method: "PUT", url: "/api/plan/2026-12-09", payload: { blocks: [] } });
    expect(past.json().error).toMatch(/over/);
    const far = await app.inject({ method: "PUT", url: "/api/plan/2026-12-30", payload: { blocks: [] } });
    expect(far.json().error).toMatch(/14 days/);
  });

  it("plans tomorrow after midnight as tomorrow, not today", async () => {
    // 1 AM on the 11th is still the 10th (the day locks at 4 AM), so the 11th is tomorrow
    const { app } = setup(new Date(2026, 11, 11, 1, 0));
    const r = await app.inject({ method: "PUT", url: "/api/plan/2026-12-11", payload: { blocks: BLOCKS } });
    expect(r.statusCode).toBe(200);
    const today = await app.inject({ method: "PUT", url: "/api/plan/2026-12-10", payload: { blocks: [] } });
    expect(today.statusCode).toBe(200);
  });

  it("ticks blocks off, and keeps them ticked when the day is re-planned", async () => {
    const { app } = setup();
    const saved = (
      await app.inject({ method: "PUT", url: "/api/plan/2026-12-10", payload: { blocks: BLOCKS } })
    ).json();
    const pray = saved.plan.blocks[0];
    const r = await app.inject({
      method: "PATCH",
      url: `/api/plan/blocks/${pray.id}`,
      payload: { done: true },
    });
    expect(r.json().plan.blocks[0].done).toBe(true);
    const again = (
      await app.inject({
        method: "PUT",
        url: "/api/plan/2026-12-10",
        payload: { blocks: [...BLOCKS, { start: h(21), end: h(22), title: "Edit", kind: "work" }] },
      })
    ).json();
    expect(again.plan.blocks[0]).toMatchObject({ title: "Pray", done: true });
    expect(again.plan.dump).toBe("");
    const gone = await app.inject({ method: "PATCH", url: "/api/plan/blocks/999", payload: { done: true } });
    expect(gone.statusCode).toBe(404);
  });

  it("never changes the day's log or result", async () => {
    const { app } = setup();
    await app.inject({ method: "PUT", url: "/api/plan/2026-12-10", payload: { blocks: BLOCKS } });
    const day = (await app.inject("/api/days/2026-12-10")).json();
    expect(day.log).toBeNull();
    const o = (await app.inject("/api/overview")).json();
    expect(o.stats.wins).toBe(0);
  });

  it("deletes a plan", async () => {
    const { app } = setup();
    await app.inject({ method: "PUT", url: "/api/plan/2026-12-10", payload: { blocks: BLOCKS } });
    expect((await app.inject({ method: "DELETE", url: "/api/plan/2026-12-10" })).statusCode).toBe(200);
    expect((await app.inject("/api/plan/2026-12-10")).json().plan).toBeNull();
    expect((await app.inject({ method: "DELETE", url: "/api/plan/2026-12-10" })).statusCode).toBe(404);
  });
});
