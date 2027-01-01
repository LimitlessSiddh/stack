import { describe, expect, it } from "vitest";
import type { LastCall } from "@stack/core";
import { getSetting, openDb, saveDay, setRest, setTimer } from "@stack/db";
import { runLastCall } from "./lastcall.js";
import { jobSpecs, plist } from "./schedule.js";

const at = (h: number, d = 14) => new Date(2026, 11, d, h, 0);
const PART = [
  { pillar: "ex" as const, label: "Gym", amount: 45 },
  { pillar: "grat" as const, label: "Prayer", amount: 0 },
  { pillar: "work" as const, label: "Tutoring", amount: 1 },
];

function setup() {
  const db = openDb(":memory:");
  const sent: { topic: string; msg: LastCall }[] = [];
  const send = async (topic: string, msg: LastCall) => void sent.push({ topic, msg });
  return { db, sent, send };
}

describe("last call job", () => {
  it("sends once at 8 PM and once more at 11 PM, to one private topic", async () => {
    const { db, sent, send } = setup();
    saveDay(db, "2026-12-14", { entries: PART, diary: "" }, { edited: false });
    await runLastCall(db, { now: at(20), send });
    expect(await runLastCall(db, { now: at(21), send })).toMatch(/already sent/);
    await runLastCall(db, { now: at(23), send });
    expect(await runLastCall(db, { now: at(1, 15), send })).toMatch(/already sent/);
    expect(sent.map((s) => s.msg.title)).toEqual([
      "3 h financial left to win today",
      "Final call: 3 h financial left",
    ]);
    expect(sent[0]!.topic).toMatch(/^stack-[0-9a-f]{24}$/);
    expect(sent[1]!.topic).toBe(getSetting(db, "ntfy_topic"));
  });

  it("counts a running work timer", async () => {
    const { db, sent, send } = setup();
    saveDay(db, "2026-12-14", { entries: PART, diary: "" }, { edited: false });
    setTimer(db, { label: "Flow", startedAt: at(18).toISOString() });
    await runLastCall(db, { now: at(20), send });
    expect(sent[0]!.msg.title).toBe("1 h financial left to win today");
  });

  it("skips the 8 PM call when the Mac wakes after 11 PM", async () => {
    const { db, sent, send } = setup();
    await runLastCall(db, { now: at(23), send });
    expect(await runLastCall(db, { now: at(23), send })).toMatch(/already sent/);
    expect(sent).toHaveLength(1);
  });

  it("does nothing outside the evening, and nothing on a rest day", async () => {
    const { db, sent, send } = setup();
    expect(await runLastCall(db, { now: at(9, 15), send })).toBe("not time yet");
    setRest(db, "2026-12-14", "Sick", { edited: false });
    expect(await runLastCall(db, { now: at(20), send })).toMatch(/nothing to send/);
    expect(sent).toHaveLength(0);
  });

  it("counts the month's rest days on an empty day", async () => {
    const { db, sent, send } = setup();
    setRest(db, "2026-12-03", "Travel", { edited: false });
    await runLastCall(db, { now: at(20, 12), send });
    expect(sent[0]!.msg.body).toBe("Win it. A rest credit can cover the workout. 1 left this month.");
  });

  it("a test send doesn't stop the real call that night", async () => {
    const { db, sent, send } = setup();
    expect(await runLastCall(db, { now: at(19), send, force: true })).toMatch(/test sent/);
    await runLastCall(db, { now: at(20), send });
    expect(sent).toHaveLength(2);
  });

  it("records a failed send and lets the next run try again", async () => {
    const { db, sent, send } = setup();
    const down = async () => {
      throw new Error("offline");
    };
    await expect(runLastCall(db, { now: at(20), send: down })).rejects.toThrow("offline");
    await runLastCall(db, { now: at(20), send });
    expect(sent).toHaveLength(1);
  });

  it("is scheduled at 8 PM and 11 PM, not at login", () => {
    const p = { node: "/n/bin/node", repo: "/r", logDir: "/r/data/logs", agentsDir: "/a" };
    const job = jobSpecs(p).find((j) => j.label.endsWith("lastcall"))!;
    const x = plist(job, p);
    expect(x).toContain("<key>Hour</key><integer>20</integer><key>Minute</key><integer>0</integer>");
    expect(x).toContain("<key>Hour</key><integer>23</integer><key>Minute</key><integer>0</integer>");
    expect(x).toContain("<key>RunAtLoad</key><false/>");
  });
});
