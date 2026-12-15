import { describe, expect, it } from "vitest";
import { addIdea, getNudge, openDb } from "@stack/db";
import { writeNudge } from "./nudge.js";

const sunday = new Date(2026, 11, 20, 23, 30);

describe("nudge job", () => {
  it("picks next week on Sunday night, once", async () => {
    const db = openDb(":memory:");
    const a = addIdea(db, "2026-12-10", "Lonzo Ball freestyle", "content").id;
    addIdea(db, "2026-12-10", "Fix the bike", "life");
    let calls = 0;
    const writer = async (p: string) => {
      calls++;
      expect(p).not.toContain("Fix the bike");
      return `[{"id": ${a}, "step": "Write the hook"}]`;
    };
    expect(await writeNudge(db, { now: sunday, writer })).toEqual({
      week: "2026-12-21",
      note: "picked 1 by Claude",
    });
    expect(await writeNudge(db, { now: sunday, writer })).toMatchObject({ note: "already picked" });
    expect(calls).toBe(1);
    expect(getNudge(db, "2026-12-21")).toMatchObject({
      source: "claude",
      picks: [{ ideaId: a, step: "Write the hook" }],
    });
  });

  it("falls back to the oldest ideas when Claude can't run", async () => {
    const db = openDb(":memory:");
    const a = addIdea(db, "2026-12-08", "Old one", "content").id;
    const r = await writeNudge(db, {
      now: sunday,
      writer: async () => {
        throw new Error("signed out");
      },
    });
    expect(r.note).toBe("picked oldest (signed out)");
    expect(getNudge(db, "2026-12-21")).toMatchObject({ source: "auto", picks: [{ ideaId: a }] });
  });

  it("does nothing with no content ideas waiting", async () => {
    const db = openDb(":memory:");
    expect((await writeNudge(db, { now: sunday, writer: async () => "[]" })).note).toBe(
      "no content ideas waiting",
    );
  });
});
