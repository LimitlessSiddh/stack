import { describe, expect, it } from "vitest";
import { addIdea, getIdea, openDb, saveNudge, setSetting, updateIdea } from "@stack/db";
import { buildApp } from "./app.js";

function setup() {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  const app = buildApp({ db, now: () => new Date(2026, 11, 16, 15, 0) });
  const ids = ["Lonzo Ball freestyle", "Parlay at the office", "Montreal food draft"].map(
    (t) => addIdea(db, "2026-12-10", t, "content").id,
  );
  saveNudge(
    db,
    "2026-12-14",
    ids.map((ideaId, i) => ({ ideaId, step: `step ${i}` })),
    "claude",
  );
  return { app, db, ids };
}
const post = (app: ReturnType<typeof setup>["app"], what: string) =>
  app.inject({ method: "POST", url: `/api/nudge/${what}` });

describe("idea nudge api", () => {
  it("shows this week's pick and swaps through the others", async () => {
    const { app, ids } = setup();
    expect((await app.inject("/api/nudge")).json().nudge).toMatchObject({
      status: "open",
      idea: { id: ids[0], text: "Lonzo Ball freestyle" },
      step: "step 0",
      left: 3,
    });
    expect((await post(app, "swap")).json().nudge.idea.id).toBe(ids[1]);
    await post(app, "swap");
    expect((await post(app, "swap")).json().nudge.idea.id).toBe(ids[0]);
  });

  it("moves the pick to Making with its first step", async () => {
    const { app, db, ids } = setup();
    updateIdea(db, ids[0]!, { details: "old notes" });
    const r = (await post(app, "accept")).json().nudge;
    expect(r).toMatchObject({ status: "accepted", idea: { id: ids[0], stage: "making" } });
    expect(getIdea(db, ids[0]!)!.details).toBe("First step: step 0\n\nold notes");
    expect((await post(app, "swap")).statusCode).toBe(409);
  });

  it("skips for the week and can bring it back", async () => {
    const { app } = setup();
    expect((await post(app, "skip")).json().nudge).toMatchObject({ status: "skipped", idea: null });
    expect((await post(app, "reopen")).json().nudge.status).toBe("open");
  });

  it("passes over an idea that was started by hand", async () => {
    const { app, db, ids } = setup();
    updateIdea(db, ids[0]!, { stage: "making" });
    expect((await app.inject("/api/nudge")).json().nudge).toMatchObject({ idea: { id: ids[1] }, left: 2 });
  });

  it("has no nudge before the first pick", async () => {
    const db = openDb(":memory:");
    const app = buildApp({ db, now: () => new Date(2026, 11, 16, 15, 0) });
    expect((await app.inject("/api/nudge")).json()).toEqual({ nudge: null });
    expect((await post(app, "accept")).statusCode).toBe(409);
  });
});
