import { describe, expect, it } from "vitest";
import { openDb, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

const h = (hour: number, min = 0) => hour * 60 + min;
const BLOCKS = [
  { start: h(9), end: h(9, 30), title: "Pray", kind: "grat" },
  { start: h(9, 30), end: h(11, 30), title: "Flow: landing page", kind: "work", priority: 1 },
  { start: h(15), end: h(17), title: "Tutoring", kind: "work", priority: 2 },
];
interface Block {
  id: number;
  start: number;
  end: number;
  title: string;
  kind: string;
  priority: number | null;
  done: boolean;
}

function setup(now = new Date(2026, 11, 10, 10, 48)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  const app = buildApp({ db, now: () => now });
  const plan = async (date = "2026-12-10") => (await app.inject(`/api/plan/${date}`)).json();
  const blocks = async (date?: string) => (await plan(date)).plan.blocks as Block[];
  const seed = async () =>
    (
      await app.inject({
        method: "PUT",
        url: "/api/plan/2026-12-10",
        payload: { dump: "my list", blocks: BLOCKS },
      })
    ).json().plan.blocks as Block[];
  return { app, db, plan, blocks, seed };
}

describe("adding a block by hand", () => {
  it("starts a plan on an empty day", async () => {
    const { app, plan } = setup();
    const r = await app.inject({
      method: "POST",
      url: "/api/plan/2026-12-11/blocks",
      payload: { start: h(10), end: h(11), title: " Gym ", kind: "ex" },
    });
    expect(r.statusCode).toBe(201);
    const body = r.json();
    expect(body.id).toEqual(expect.any(Number));
    expect(body.plan.dump).toBe("");
    expect(body.plan.blocks).toEqual([
      { id: body.id, start: h(10), end: h(11), title: "Gym", kind: "ex", priority: null, done: false },
    ]);
    expect((await plan("2026-12-11")).items).toHaveLength(3);
  });

  it("keeps what Claude planned and what you sent", async () => {
    const { app, seed, plan } = setup();
    await seed();
    await app.inject({
      method: "POST",
      url: "/api/plan/2026-12-10/blocks",
      payload: { start: h(12), end: h(12, 45), title: "Emails", kind: "task" },
    });
    const p = (await plan()).plan;
    expect(p.dump).toBe("my list");
    expect(p.blocks.map((b: Block) => b.title)).toEqual(["Pray", "Flow: landing page", "Emails", "Tutoring"]);
  });

  it("takes a Top 3 spot from the block that had it", async () => {
    const { app, seed, blocks } = setup();
    await seed();
    await app.inject({
      method: "POST",
      url: "/api/plan/2026-12-10/blocks",
      payload: { start: h(18), end: h(19), title: "Pitch", kind: "work", priority: 1 },
    });
    const b = await blocks();
    expect(b.find((x) => x.title === "Pitch")!.priority).toBe(1);
    expect(b.find((x) => x.title === "Flow: landing page")!.priority).toBeNull();
  });

  it("refuses overlaps, meals, bad times and days you can't plan", async () => {
    const { app, seed } = setup();
    await seed();
    const add = (url: string, payload: object) => app.inject({ method: "POST", url, payload });
    const day = "/api/plan/2026-12-10/blocks";
    const over = await add(day, { start: h(11), end: h(12), title: "Call", kind: "task" });
    expect(over.statusCode).toBe(400);
    expect(over.json().error).toBe("Flow: landing page and Call overlap.");
    const lunch = await add(day, { start: h(12, 45), end: h(13, 15), title: "Call" });
    expect(lunch.json().error).toBe("Call runs into lunch (1 PM to 1:30 PM).");
    expect((await add(day, { start: h(12, 2), end: h(12, 30), title: "Call" })).json().error).toMatch(
      /5-minute/,
    );
    expect((await add(day, { start: h(12), end: h(12, 30), title: "  " })).json().error).toMatch(/title/);
    expect((await add(day, { start: "noon", title: "Call" })).statusCode).toBe(400);
    expect(
      (await add("/api/plan/2026-12-09/blocks", { start: h(12), end: h(12, 30), title: "Call" })).json()
        .error,
    ).toMatch(/over/);
    expect(
      (await add("/api/plan/2026-12-30/blocks", { start: h(12), end: h(12, 30), title: "Call" })).json()
        .error,
    ).toMatch(/14 days/);
  });
});

describe("changing a block by hand", () => {
  it("moves and resizes a block, keeping its id and tick", async () => {
    const { app, seed } = setup();
    const [pray] = await seed();
    await app.inject({ method: "PATCH", url: `/api/plan/blocks/${pray!.id}`, payload: { done: true } });
    const r = await app.inject({
      method: "PATCH",
      url: `/api/plan/blocks/${pray!.id}`,
      payload: { start: h(12), end: h(12, 45) },
    });
    expect(r.statusCode).toBe(200);
    const moved = r.json().plan.blocks.find((b: Block) => b.id === pray!.id);
    expect(moved).toMatchObject({ start: h(12), end: h(12, 45), title: "Pray", done: true });
  });

  it("renames, retypes and reprioritises", async () => {
    const { app, seed, blocks } = setup();
    const [, flow, tutoring] = await seed();
    await app.inject({
      method: "PATCH",
      url: `/api/plan/blocks/${tutoring!.id}`,
      payload: { title: "Tutoring: Maya", kind: "task", priority: 1 },
    });
    const b = await blocks();
    expect(b.find((x) => x.id === tutoring!.id)).toMatchObject({
      title: "Tutoring: Maya",
      kind: "task",
      priority: 1,
    });
    expect(b.find((x) => x.id === flow!.id)!.priority).toBeNull();
  });

  it("refuses a move into another block or a meal and changes nothing", async () => {
    const { app, seed, blocks } = setup();
    const [pray] = await seed();
    const r = await app.inject({
      method: "PATCH",
      url: `/api/plan/blocks/${pray!.id}`,
      payload: { start: h(19, 30), end: h(20) },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(/dinner/);
    expect((await blocks())[0]).toMatchObject({ start: h(9), end: h(9, 30) });
    const empty = await app.inject({ method: "PATCH", url: `/api/plan/blocks/${pray!.id}`, payload: {} });
    expect(empty.statusCode).toBe(400);
  });

  it("still ticks blocks on a day that's over, but won't change or delete them", async () => {
    const { db, seed } = setup();
    const [pray] = await seed();
    // the same database two days later
    const later = buildApp({ db, now: () => new Date(2026, 11, 12, 10, 0) });
    const url = `/api/plan/blocks/${pray!.id}`;
    expect((await later.inject({ method: "PATCH", url, payload: { done: true } })).statusCode).toBe(200);
    const move = await later.inject({ method: "PATCH", url, payload: { start: h(12), end: h(12, 30) } });
    expect(move.json().error).toMatch(/over/);
    expect((await later.inject({ method: "DELETE", url })).json().error).toMatch(/over/);
  });
});

describe("deleting a block", () => {
  it("removes one block and keeps the plan", async () => {
    const { app, seed, plan } = setup();
    const [pray] = await seed();
    const r = await app.inject({ method: "DELETE", url: `/api/plan/blocks/${pray!.id}` });
    expect(r.statusCode).toBe(200);
    expect(r.json().plan.blocks.map((b: Block) => b.title)).toEqual(["Flow: landing page", "Tutoring"]);
    expect((await plan()).plan.dump).toBe("my list");
    const again = await app.inject({ method: "DELETE", url: `/api/plan/blocks/${pray!.id}` });
    expect(again.statusCode).toBe(404);
  });

  it("can be undone with the old day, tick and all", async () => {
    const { app, seed, blocks } = setup();
    const before = await seed();
    await app.inject({ method: "PATCH", url: `/api/plan/blocks/${before[0]!.id}`, payload: { done: true } });
    const ticked = await blocks();
    await app.inject({ method: "DELETE", url: `/api/plan/blocks/${before[0]!.id}` });
    // undo puts the whole day back the way it was
    const undo = await app.inject({
      method: "PUT",
      url: "/api/plan/2026-12-10",
      payload: { blocks: ticked.map(({ id: _id, ...b }) => b) },
    });
    expect(undo.statusCode).toBe(200);
    const after = await blocks();
    expect(after.map(({ id: _id, ...b }) => b)).toEqual(ticked.map(({ id: _id, ...b }) => b));
    expect(undo.json().plan.dump).toBe("my list");
  });
});
