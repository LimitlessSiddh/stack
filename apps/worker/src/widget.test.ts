import { describe, expect, it } from "vitest";
import { openDb, saveDay } from "@stack/db";
import { jobSpecs, plist } from "./schedule.js";
import { runWidgetPush, setWidgetTopic, type StatusSender } from "./widget.js";

const at = (h: number, m = 0) => new Date(2026, 11, 16, h, m);

function setup() {
  const db = openDb(":memory:");
  const sent: Parameters<StatusSender>[] = [];
  const send: StatusSender = async (topic, status) => void sent.push([topic, status]);
  return { db, sent, send };
}

describe("widget push", () => {
  it("does nothing until the widget's topic is set", async () => {
    const { db, sent, send } = setup();
    expect(await runWidgetPush(db, { now: at(12), send })).toMatch(/not set up/);
    expect(sent).toHaveLength(0);
    expect(() => setWidgetTopic(db, "bad topic")).toThrow();
  });

  it("posts on a change, skips repeats, and posts again after an hour", async () => {
    const { db, sent, send } = setup();
    setWidgetTopic(db, "stack-today-test1234567");
    await runWidgetPush(db, { now: at(12), send });
    expect(await runWidgetPush(db, { now: at(12, 10), send })).toBe("no change");
    saveDay(
      db,
      "2026-12-16",
      { entries: [{ pillar: "ex", label: "Gym", amount: 45 }], diary: "" },
      { edited: false },
    );
    await runWidgetPush(db, { now: at(12, 20), send });
    await runWidgetPush(db, { now: at(13, 20), send });
    expect(sent).toHaveLength(3);
    expect(sent[0]![0]).toBe("stack-today-test1234567");
    expect(sent[1]![1]).toMatchObject({ d: "2026-12-16", ex: 45, at: at(12, 20).getTime() });
  });

  it("before 4 AM still sends the day before", async () => {
    const { db, sent, send } = setup();
    setWidgetTopic(db, "stack-today-test1234567");
    await runWidgetPush(db, { now: new Date(2026, 11, 17, 1, 30), send });
    expect(sent[0]![1].d).toBe("2026-12-16");
  });

  it("runs every 10 minutes under launchd", () => {
    const p = { node: "/n", repo: "/r", logDir: "/l", agentsDir: "/a" };
    const job = jobSpecs(p).find((j) => j.label.endsWith("widget"))!;
    expect(job.interval).toBe(600);
    expect(plist(job, p)).toContain("<key>StartInterval</key><integer>600</integer>");
  });
});
