import { describe, expect, it } from "vitest";
import { loadDay, openDb, saveDay, setRest } from "@stack/db";
import { writeSummaries } from "./summary.js";
import { plist, jobSpecs } from "./schedule.js";

const WIN = [
  { pillar: "ex" as const, label: "Gym", amount: 60 },
  { pillar: "work" as const, label: "Flow", amount: 4 },
  { pillar: "grat" as const, label: "Prayer", amount: 0 },
];

describe("nightly summary", () => {
  it("writes Claude's bullets once and rewrites only after a change", async () => {
    const db = openDb(":memory:");
    saveDay(db, "2026-12-05", { entries: WIN, diary: "solid" }, { edited: false });
    const prompts: string[] = [];
    const writer = async (p: string) => (prompts.push(p), ["You hit the gym.", "You worked 4 h on Flow."]);
    const now = new Date(2026, 11, 6, 9, 0);
    let run = await writeSummaries(db, { now, writer });
    expect(run.written).toEqual([{ date: "2026-12-05", source: "claude" }]);
    expect(prompts[0]).toContain("Result (already decided, do not change it): WON");
    expect(loadDay(db, "2026-12-05")?.summary).toEqual(["You hit the gym.", "You worked 4 h on Flow."]);
    run = await writeSummaries(db, { now, writer });
    expect(run.written).toEqual([]);
    saveDay(db, "2026-12-05", { entries: WIN, diary: "solid, then a nap" }, { edited: true });
    run = await writeSummaries(db, { now, writer });
    expect(run.written).toHaveLength(1);
  });

  it("leaves today alone until 11 PM", async () => {
    const db = openDb(":memory:");
    saveDay(db, "2026-12-06", { entries: WIN, diary: "" }, { edited: false });
    const writer = async () => ["ok"];
    expect((await writeSummaries(db, { now: new Date(2026, 11, 6, 15), writer })).written).toEqual([]);
    expect((await writeSummaries(db, { now: new Date(2026, 11, 6, 23, 30), writer })).written).toHaveLength(
      1,
    );
  });

  it("falls back to plain bullets when Claude fails, and tries again next run", async () => {
    const db = openDb(":memory:");
    saveDay(db, "2026-12-04", { entries: WIN, diary: "" }, { edited: false });
    saveDay(db, "2026-12-05", { entries: WIN, diary: "" }, { edited: false });
    setRest(db, "2026-12-03", "Sick", { edited: false });
    let calls = 0;
    const broken = async () => {
      calls++;
      throw new Error("Claude Code is signed out");
    };
    const now = new Date(2026, 11, 6, 9);
    const run = await writeSummaries(db, { now, writer: broken });
    expect(run.problem).toMatch(/signed out/);
    expect(calls).toBe(1);
    expect(run.written.map((w) => w.source)).toEqual(["auto", "auto", "auto"]);
    expect(loadDay(db, "2026-12-04")?.summary?.[1]).toBe("Worked 4 h (Flow).");
    const again = await writeSummaries(db, { now, writer: async () => ["fixed"] });
    expect(again.written.filter((w) => w.source === "claude")).toHaveLength(2);
  });
});

describe("launchd jobs", () => {
  it("keeps the app alive and runs the nightly job at 11:30 PM and 4:10 AM", () => {
    const p = { node: "/n/bin/node", repo: "/r", logDir: "/r/data/logs", agentsDir: "/a" };
    const [app, nightly] = jobSpecs(p);
    expect(plist(app!, p)).toContain("<key>KeepAlive</key><true/>");
    const n = plist(nightly!, p);
    expect(n).toContain("<key>Hour</key><integer>23</integer><key>Minute</key><integer>30</integer>");
    expect(n).toContain("<key>Hour</key><integer>4</integer><key>Minute</key><integer>10</integer>");
    expect(n).toContain("nightly");
  });
});
