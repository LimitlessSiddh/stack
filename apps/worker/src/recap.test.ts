import { describe, expect, it } from "vitest";
import { addIdea, getRecap, openDb, saveDay, setSetting } from "@stack/db";
import { writeRecaps } from "./recap.js";

const WIN = [
  { pillar: "ex" as const, label: "Gym", amount: 60 },
  { pillar: "work" as const, label: "Flow", amount: 4 },
  { pillar: "grat" as const, label: "Prayer", amount: 0 },
];
const REPLY = JSON.stringify({
  title: "Solid week",
  good: "Gym on Monday was good.",
  bad: "Went 1 and 6.",
  tips: ["Get the workout in early"],
  themes: ["Flow"],
  shipped: [{ text: "Fixed the Board", project: "Flow" }],
});
const SESSION = { project: "stack", days: ["2026-12-08"], minutes: 30, task: "", said: ["hi"], prs: [] };

function setup() {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  saveDay(db, "2026-12-07", { entries: WIN, diary: "good day" }, { edited: false });
  addIdea(db, "2026-12-07", "Top 5 athletes", "content");
  return db;
}

describe("weekly recap", () => {
  it("writes Sunday night from Stack days and Claude work, once until a day changes", async () => {
    const db = setup();
    const prompts: string[] = [];
    let window: [Date, Date] | null = null;
    const opts = {
      writer: async (p: string) => (prompts.push(p), REPLY),
      work: (a: Date, b: Date) => ((window = [a, b]), [SESSION]),
      now: new Date(2026, 11, 13, 23, 30), // Sunday 11:30 PM
    };
    let run = await writeRecaps(db, opts);
    expect(run).toEqual({ written: ["2026-12-07"], problem: null });
    expect(prompts[0]).toContain("1 won, 5 lost");
    expect(prompts[0]).toContain("Idea saved: Top 5 athletes");
    expect(prompts[0]).toContain('Siddh: "hi"');
    expect(window![0]).toEqual(new Date(2026, 11, 7, 4));
    expect(window![1]).toEqual(opts.now); // the week isn't over yet, so up to now
    expect(getRecap(db, "2026-12-07")?.title).toBe("Solid week");
    expect(getRecap(db, "2026-12-07")?.tips).toEqual(["Get the workout in early"]);
    expect(getRecap(db, "2026-12-07")?.shipped).toEqual(["Fixed the Board"]);
    expect(getRecap(db, "2026-12-07")?.shippedIn).toEqual(["Flow"]);

    // 4:10 AM Monday: nothing changed, nothing to do
    run = await writeRecaps(db, { ...opts, now: new Date(2026, 11, 14, 4, 10) });
    expect(run.written).toEqual([]);

    // a day fixed later means a new recap
    saveDay(db, "2026-12-13", { entries: WIN, diary: "" }, { edited: true });
    run = await writeRecaps(db, { ...opts, now: new Date(2026, 11, 14, 4, 10) });
    expect(run.written).toEqual(["2026-12-07"]);
    expect(window![1]).toEqual(new Date(2026, 11, 14, 4));
  });

  it("waits for Sunday night before writing this week", async () => {
    const db = setup();
    const run = await writeRecaps(db, {
      writer: async () => REPLY,
      work: () => [],
      now: new Date(2026, 11, 13, 20, 0),
    });
    expect(run.written).toEqual([]);
  });

  it("saves nothing when Claude fails, so the next run tries again", async () => {
    const db = setup();
    const now = new Date(2026, 11, 14, 4, 10);
    let run = await writeRecaps(db, {
      now,
      work: () => [],
      writer: async () => Promise.reject(new Error("Claude Code is signed out")),
    });
    expect(run).toEqual({ written: [], problem: "Claude Code is signed out" });
    run = await writeRecaps(db, { now, work: () => [], writer: async () => "not json" });
    expect(run.problem).toBe("Claude's recap reply wasn't usable");
    expect(getRecap(db, "2026-12-07")).toBeUndefined();
    run = await writeRecaps(db, { now, work: () => [], writer: async () => REPLY });
    expect(run.written).toEqual(["2026-12-07"]);
  });

  it("rewrites on demand with force", async () => {
    const db = setup();
    const now = new Date(2026, 11, 14, 4, 10);
    const o = { now, work: () => [], writer: async () => REPLY };
    await writeRecaps(db, o);
    expect((await writeRecaps(db, { ...o, weeks: ["2026-12-07"] })).written).toEqual([]);
    expect((await writeRecaps(db, { ...o, weeks: ["2026-12-07"], force: true })).written).toEqual([
      "2026-12-07",
    ]);
  });
});
