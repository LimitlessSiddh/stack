import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addIdea, openDb, setSetting, updateIdea } from "@stack/db";
import { buildApp } from "./app.js";

function setup(now = new Date(2027, 0, 10, 15, 0)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  const app = buildApp({ db, now: () => now });
  return { app, db };
}

describe("monthly challenge api", () => {
  // posts are dated by the moment they move to Posted
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 10, 15, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("suggests a goal for the month on first load, and keeps it", async () => {
    const { app } = setup();
    const a = (await app.inject("/api/overview")).json().challenge;
    expect(a).toMatchObject({
      status: "live",
      day: 10,
      days: 31,
      challenge: { month: "2027-01", source: "suggested" },
    });
    expect(a.title).toBeTruthy();
    const b = (await app.inject("/api/overview")).json().challenge;
    expect(b.challenge).toEqual(a.challenge);
  });

  it("swaps in your own goal and counts posted videos for it", async () => {
    const { app, db } = setup();
    const r = await app.inject({
      method: "PUT",
      url: "/api/challenge/2027-01",
      payload: { kind: "posts", target: 100 },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      title: "Post 100 videos",
      unit: "videos",
      have: 0,
      challenge: { source: "set" },
    });
    const idea = addIdea(db, "2027-01-10", "Megaphone bit", "content");
    updateIdea(db, idea.id, { stage: "posted" });
    const o = (await app.inject("/api/overview")).json();
    expect(o.challenge).toMatchObject({ have: 1, needed: 99 });
  });

  it("refuses bad goals and months other than this one or the next", async () => {
    const { app } = setup();
    const put = (url: string, payload: object) => app.inject({ method: "PUT", url, payload });
    expect((await put("/api/challenge/2027-01", { kind: "lift", target: 135 })).json().error).toBe(
      "Pick the lift.",
    );
    expect((await put("/api/challenge/2027-01", { kind: "dance", target: 3 })).statusCode).toBe(400);
    expect((await put("/api/challenge/2027-03", { kind: "wins", target: 20 })).statusCode).toBe(400);
    const next = await put("/api/challenge/2027-02", { kind: "lift", target: 135, exercise: "bench" });
    expect(next.json()).toMatchObject({ status: "ahead", title: expect.stringMatching(/135 lb$/) });
  });
});
