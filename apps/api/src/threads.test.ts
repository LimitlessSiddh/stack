import { describe, expect, it } from "vitest";
import { openDb, saveThreads } from "@stack/db";
import { buildApp } from "./app.js";

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();

describe("threads api", () => {
  it("gives a day's finished threads with their minutes on the schedule", async () => {
    const db = openDb(":memory:");
    saveThreads(db, {
      projectId: "chan_1",
      days: ["2026-12-18"],
      readAt: at(19, 0, 45),
      threads: [
        {
          id: "cmsg_a",
          title: "Fix the badges",
          project: "Stack",
          projectId: "chan_1",
          startedAt: at(18, 16, 29),
          resolvedAt: at(18, 16, 47),
          times: [at(18, 16, 29), at(18, 16, 46)],
          open: false,
        },
      ],
    });
    const app = buildApp({ db, now: () => new Date(2026, 11, 21, 12) });
    const day = (await app.inject("/api/threads/2026-12-18")).json();
    expect(day.threads).toHaveLength(1);
    expect(day.threads[0]).toMatchObject({
      at: 989,
      finished: 1007,
      active: [{ start: 989, end: 1006 }],
      url: "https://claude.ai/code/project/chan_1?thread=cmsg_a",
    });
    // not read yet is different from none
    expect((await app.inject("/api/threads/2026-12-17")).json()).toEqual({
      date: "2026-12-17",
      readAt: null,
      threads: [],
    });
    expect((await app.inject("/api/threads/nope")).statusCode).toBe(400);
    // the plan for that day is untouched
    expect((await app.inject("/api/plan/2026-12-18")).json().plan).toBeNull();
  });
});
