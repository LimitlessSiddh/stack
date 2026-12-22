import { describe, expect, it, vi } from "vitest";
import { dayViews, computeStats } from "@stack/core";
import { lastRun, loadDays, openDb, saveDay, threadsOn } from "@stack/db";
import { jobSpecs, plist } from "./schedule.js";
import { pullThreads, readThreadFile, type StoredFile } from "./threads.js";

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const T = {
  id: "cmsg_a",
  title: "Fix the badges",
  startedAt: at(18, 16, 29),
  resolvedAt: at(18, 16, 47),
  times: [at(18, 16, 29), at(18, 16, 46)],
};
const json = (o: object = {}) =>
  JSON.stringify({
    v: 1,
    project: "Stack",
    projectId: "chan_1",
    from: "2026-12-16",
    to: "2026-12-18",
    readAt: at(19, 0, 45),
    threads: [T],
    ...o,
  });
const file = (path: string, text: string, sha = path + text.length): StoredFile => ({
  path,
  sha,
  text: () => text,
});

function setup() {
  const db = openDb(":memory:");
  const backup = vi.fn(async () => "backup.db");
  const pull = (...files: StoredFile[]) => pullThreads(db, { source: () => files, backup });
  return { db, backup, pull };
}

describe("picking up finished threads", () => {
  it("saves a thread on the day it finished and marks every day that was read", async () => {
    const { db, pull } = setup();
    expect(await pull(file("a.json", json()))).toMatchObject({ files: 1, added: 1, problems: [] });
    expect(threadsOn(db, "2026-12-18").threads).toEqual([
      { ...T, open: false, project: "Stack", projectId: "chan_1" },
    ]);
    expect(threadsOn(db, "2026-12-17")).toEqual({ threads: [], readAt: at(19, 0, 45) });
    expect(threadsOn(db, "2026-12-15").readAt).toBeNull();
    expect(lastRun(db, "threads")).toMatchObject({ ok: true, note: "1 new from 1 file" });
  });

  it("changes nothing the second time, and doesn't back up again", async () => {
    const { db, backup, pull } = setup();
    await pull(file("a.json", json()));
    expect(await pull(file("a.json", json()))).toMatchObject({ files: 0, note: "nothing new" });
    expect(threadsOn(db, "2026-12-18").threads).toHaveLength(1);
    expect(backup).toHaveBeenCalledTimes(1);
  });

  it("never doubles a thread read on two nights, and keeps the newest title", async () => {
    const { db, pull } = setup();
    await pull(file("2026-12-18.json", json()));
    const next = json({
      to: "2026-12-19",
      readAt: at(20, 0, 45),
      threads: [{ ...T, title: "Fix PR badges" }],
    });
    expect((await pull(file("2026-12-18.json", json()), file("2026-12-19.json", next))).added).toBe(0);
    expect(threadsOn(db, "2026-12-18").threads.map((t) => t.title)).toEqual(["Fix PR badges"]);
  });

  it("keeps both days when a thread is reopened and finished again", async () => {
    const { db, pull } = setup();
    await pull(file("a.json", json()));
    const again = { ...T, resolvedAt: at(19, 11) };
    await pull(file("b.json", json({ to: "2026-12-19", readAt: at(20, 0, 45), threads: [again] })));
    expect(threadsOn(db, "2026-12-18").threads).toHaveLength(1);
    expect(threadsOn(db, "2026-12-19").threads).toHaveLength(1);
  });

  describe("threads left open", () => {
    const open = { ...T, resolvedAt: null, open: true, times: [at(17, 20), at(18, 16, 29), at(18, 16, 46)] };
    const night1 = file("2026-12-18.json", json({ threads: [open] }));
    const row = (db: ReturnType<typeof setup>["db"], day: string) => threadsOn(db, day).threads[0];

    it("are on each day they were worked on", async () => {
      const { db, pull } = setup();
      expect((await pull(night1)).problems).toEqual([]);
      expect(row(db, "2026-12-16")).toBeUndefined();
      expect(row(db, "2026-12-17")).toMatchObject({ open: true, resolvedAt: null });
      expect(row(db, "2026-12-18")).toMatchObject({ open: true, resolvedAt: null });
    });
    it("stop being open on every day once they're finished", async () => {
      const { db, pull } = setup();
      await pull(night1);
      const done = { ...open, open: false, resolvedAt: at(19, 11) };
      const night2 = json({ to: "2026-12-19", readAt: at(20, 0, 45), threads: [done] });
      await pull(night1, file("2026-12-19.json", night2));
      for (const day of ["2026-12-17", "2026-12-18", "2026-12-19"])
        expect(row(db, day)).toMatchObject({ open: false, resolvedAt: at(19, 11) });
    });
    it("don't undo a finish that a newer read already has", async () => {
      const { db, pull } = setup();
      await pull(file("a.json", json()));
      await pull(file("b.json", json({ threads: [open] })));
      expect(row(db, "2026-12-18")).toMatchObject({ open: false, resolvedAt: T.resolvedAt });
    });
    it("open again on the day they're picked back up", async () => {
      const { db, pull } = setup();
      await pull(file("a.json", json()));
      await pull(file("b.json", json({ threads: [{ ...open, times: [...open.times, at(18, 22)] }] })));
      expect(row(db, "2026-12-18")).toMatchObject({ open: true, resolvedAt: null });
    });
    it("are skipped when nothing was said on the days read", async () => {
      const { pull } = setup();
      const run = await pull(file("a.json", json({ threads: [{ ...open, times: [at(9, 9)] }] })));
      expect(run.problems).toEqual(['"Fix the badges" is open but has no messages on the days read']);
    });
  });

  it("puts a thread finished at 1:20 AM on the day before", async () => {
    const { db, pull } = setup();
    await pull(
      file("a.json", json({ readAt: at(19, 1, 30), threads: [{ ...T, resolvedAt: at(19, 1, 20) }] })),
    );
    expect(threadsOn(db, "2026-12-18").threads).toHaveLength(1);
  });

  it("skips a thread whose times are wrong, saves the rest and says so", async () => {
    const { db, pull } = setup();
    const bad = [
      { ...T, id: "b", title: "Backwards", startedAt: at(18, 17) },
      { ...T, id: "c", title: "Too old", startedAt: at(10, 9), resolvedAt: at(10, 10), times: [] },
      { ...T, id: "d", resolvedAt: "yesterday" },
    ];
    const run = await pull(file("a.json", json({ threads: [T, ...bad] })));
    expect(run.added).toBe(1);
    expect(run.problems).toEqual([
      '"Backwards" finishes before it starts',
      `"Too old" finished on a day that wasn't read`,
      "a thread has a bad resolvedAt",
    ]);
    expect(lastRun(db, "threads")!.ok).toBe(false);
  });

  it("keeps a thread with no known times, on the last day read", async () => {
    const { db, pull } = setup();
    await pull(file("a.json", json({ threads: [{ ...T, startedAt: null, resolvedAt: null, times: [] }] })));
    expect(threadsOn(db, "2026-12-18").threads[0]).toMatchObject({ startedAt: null, resolvedAt: null });
  });

  it("reports a broken file once, and tries a failed download again", async () => {
    const { db, backup, pull } = setup();
    const broken = file("a.json", "{nope");
    expect((await pull(broken)).problems).toHaveLength(1);
    expect((await pull(broken)).files).toBe(0);
    let online = false;
    const flaky: StoredFile = {
      path: "b.json",
      sha: "b",
      text: () => {
        if (!online) throw new Error("offline");
        return json();
      },
    };
    expect((await pull(flaky)).problems).toEqual(["b.json: offline"]);
    expect(backup).not.toHaveBeenCalled();
    online = true;
    await pull(flaky);
    expect(threadsOn(db, "2026-12-18").threads).toHaveLength(1);
  });

  it("never changes the record, hours or streak", async () => {
    const { db, pull } = setup();
    saveDay(
      db,
      "2026-12-18",
      { entries: [{ pillar: "work", label: "Flow", amount: 2 }], diary: "" },
      { edited: false },
    );
    const look = () => {
      const logs = loadDays(db, "2026-12-07", "2026-12-19");
      return JSON.stringify([
        dayViews(logs, "2026-12-07", "2026-12-19", "2026-12-07", "2026-12-19"),
        computeStats(logs, "2026-12-07", "2026-12-19"),
      ]);
    };
    const before = look();
    await pull(file("a.json", json()));
    expect(look()).toBe(before);
  });
});

describe("the file format", () => {
  it("refuses another version or a backwards range", () => {
    expect(() => readThreadFile(json({ v: 2 }))).toThrow();
    expect(() => readThreadFile(json({ from: "2026-12-19" }))).toThrow(/add up/);
  });
});

describe("the threads job", () => {
  it("runs every 10 minutes and at login", () => {
    const p = { node: "/n", repo: "/r", logDir: "/l", agentsDir: "/a" };
    const xml = plist(
      jobSpecs(p).find((j) => j.label === "com.stack.threads")!,
      p,
    );
    expect(xml).toContain("<key>StartInterval</key><integer>600</integer>");
    expect(xml).toContain("<key>RunAtLoad</key><true/>");
  });
});
