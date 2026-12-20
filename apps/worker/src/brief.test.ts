import { describe, expect, it } from "vitest";
import type { PhoneMessage } from "@stack/core";
import { getSetting, openDb, saveDay, savePlan, setSetting } from "@stack/db";
import { runBrief } from "./brief.js";
import { jobSpecs, plist } from "./schedule.js";

const WON = [
  { pillar: "ex" as const, label: "Gym", amount: 45 },
  { pillar: "grat" as const, label: "Prayer", amount: 0 },
  { pillar: "work" as const, label: "Flow", amount: 4 },
];

function setup() {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-14");
  const sent: { topic: string; msg: PhoneMessage }[] = [];
  const send = async (topic: string, msg: PhoneMessage) => void sent.push({ topic, msg });
  return { db, sent, send };
}

describe("brief job", () => {
  it("sends the morning brief once, with yesterday and the Top 3", async () => {
    const { db, sent, send } = setup();
    saveDay(db, "2026-12-14", { entries: WON, diary: "" }, { edited: false });
    savePlan(db, "2026-12-15", "", [
      { title: "Flow sprint", start: 600, end: 720, kind: "work", priority: 1 },
    ]);
    await runBrief(db, { now: new Date(2026, 11, 15, 9, 0), send });
    expect(await runBrief(db, { now: new Date(2026, 11, 15, 11, 0), send })).toMatch(/already sent/);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.topic).toBe(getSetting(db, "ntfy_topic"));
    expect(sent[0]!.msg.title).toBe("Good morning. Record 1–0, streak 1");
    expect(sent[0]!.msg.body.split("\n").slice(0, 3)).toEqual([
      "Yesterday: won ✓",
      "Top 3:",
      "1. Flow sprint (10 AM)",
    ]);
  });

  it("sends the weekend shield on Friday evening as well as the morning brief", async () => {
    const { db, sent, send } = setup();
    await runBrief(db, { now: new Date(2026, 11, 18, 9, 30), send });
    await runBrief(db, { now: new Date(2026, 11, 18, 17, 0), send });
    expect(await runBrief(db, { now: new Date(2026, 11, 18, 20, 0), send })).toMatch(/already sent/);
    expect(sent.map((s) => s.msg.title)).toEqual([
      "Good morning. Record 0–4",
      "Weekend shield up: 3 days to win",
    ]);
  });

  it("does nothing at night, and a test send doesn't block the real one", async () => {
    const { db, sent, send } = setup();
    expect(await runBrief(db, { now: new Date(2026, 11, 15, 20, 0), send })).toBe("not time yet");
    await runBrief(db, { now: new Date(2026, 11, 15, 8, 0), send, force: "morning" });
    await runBrief(db, { now: new Date(2026, 11, 15, 9, 0), send });
    expect(sent).toHaveLength(2);
  });

  it("is scheduled at 9 AM daily and 5 PM on Fridays", () => {
    const p = { node: "/n/bin/node", repo: "/r", logDir: "/r/data/logs", agentsDir: "/a" };
    const x = plist(
      jobSpecs(p).find((j) => j.label.endsWith(".brief"))!,
      p,
    );
    expect(x).toContain(
      "<dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>",
    );
    expect(x).toContain(
      "<dict><key>Weekday</key><integer>5</integer><key>Hour</key><integer>17</integer><key>Minute</key><integer>0</integer></dict>",
    );
    expect(x).toContain("<key>RunAtLoad</key><false/>");
  });
});
