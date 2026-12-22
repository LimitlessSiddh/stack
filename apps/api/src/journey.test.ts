import { describe, expect, it } from "vitest";
import { openDb, saveRecap, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

const REPORT = {
  title: "Stack goes live",
  summary: "Stack went live this week. Focus training is next.",
  raw: "You built and launched Stack.\n\nStill open: focus training, chest level 5.",
  themes: ["Stack", "Health"],
  shipped: ["Record and calendar", "Ideas vault"],
  open: ["Focus training", "Chest to level 5"],
};
const WIN = [
  { pillar: "ex", label: "Gym", amount: 30 },
  { pillar: "work", label: "Flow", amount: 4.5 },
  { pillar: "grat", label: "Prayer", amount: 0 },
];

// Thursday Dec 17, 2026, so this week is Monday Dec 14 (week 2) and week 1 started Monday Dec 7
function setup(now = new Date(2026, 11, 17, 15, 0)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  const app = buildApp({ db, now: () => now });
  return { app, db };
}
const put = (app: ReturnType<typeof setup>["app"], week: string, payload: object) =>
  app.inject({ method: "PUT", url: `/api/journey/${week}`, payload });

describe("journey api", () => {
  it("lists every week, newest first, even before any report", async () => {
    const { app } = setup();
    const r = (await app.inject("/api/journey")).json();
    expect(r.weeks.map((w: { week: string; no: number }) => [w.week, w.no])).toEqual([
      ["2026-12-14", 2],
      ["2026-12-07", 1],
    ]);
    expect(r.weeks[0].report).toBeNull();
    expect(r.open).toEqual([]);
  });

  it("saves a report with Siddh's words kept exactly", async () => {
    const { app } = setup();
    const r = await put(app, "2026-12-07", REPORT);
    expect(r.statusCode).toBe(200);
    const week = r.json().weeks[1];
    expect(week.label).toBe("Dec · Week 1");
    expect(week.report).toMatchObject({
      title: "Stack goes live",
      summary: REPORT.summary,
      raw: REPORT.raw,
      themes: ["Stack", "Health"],
    });
    expect(week.report.open.map((i: { text: string }) => i.text)).toEqual([
      "Focus training",
      "Chest to level 5",
    ]);
    expect(r.json().open).toHaveLength(2);
    // shipped counts the Sunday recaps now, not hand-sent reports
    expect(r.json().shipped).toBe(0);
  });

  it("shows the week's record and work hours from the Record", async () => {
    const { app } = setup();
    for (const d of ["2026-12-07", "2026-12-08"])
      await app.inject({ method: "PUT", url: `/api/days/${d}`, payload: { entries: WIN, diary: "" } });
    const effort = (await app.inject("/api/journey")).json().weeks[1].effort;
    // Dec 9 to 13 were never logged: losses. A full week counts, so the goal is 7 days x 4h
    expect(effort).toEqual({ wins: 2, losses: 5, rest: 0, hoursGoal: 28, workHours: 9 });
  });

  it("never changes a win, a loss or a streak", async () => {
    const { app } = setup();
    await app.inject({ method: "PUT", url: "/api/days/2026-12-16", payload: { entries: WIN, diary: "" } });
    const before = (await app.inject("/api/overview")).json().stats;
    await put(app, "2026-12-14", REPORT);
    const id = (await app.inject("/api/journey")).json().open[0].id;
    await app.inject({ method: "PATCH", url: `/api/journey/items/${id}`, payload: { done: true } });
    await app.inject({ method: "DELETE", url: "/api/journey/2026-12-14" });
    expect((await app.inject("/api/overview")).json().stats).toEqual(before);
    expect((await app.inject("/api/days/2026-12-14")).json().log).toBeNull();
  });

  it("ticks items done and keeps them done when the week is sent again", async () => {
    const { app } = setup();
    await put(app, "2026-12-07", REPORT);
    const open = (await app.inject("/api/journey")).json().open;
    const r = await app.inject({
      method: "PATCH",
      url: `/api/journey/items/${open[0].id}`,
      payload: { done: true },
    });
    expect(r.json().open.map((i: { text: string }) => i.text)).toEqual(["Chest to level 5"]);
    const again = await put(app, "2026-12-07", {
      ...REPORT,
      title: "Stack is live",
      open: ["focus training", "Post sketch"],
    });
    const items = again.json().weeks[1].report.open;
    expect(items.map((i: { text: string; done: boolean }) => [i.text, i.done])).toEqual([
      ["focus training", true],
      ["Post sketch", false],
    ]);
    expect(again.json().weeks[1].report.title).toBe("Stack is live");
  });

  it("refuses weeks that aren't Mondays, before the journey, or not started", async () => {
    const { app } = setup();
    expect((await put(app, "2026-12-06", REPORT)).json().error).toMatch(/Monday/);
    expect((await put(app, "2026-11-30", REPORT)).json().error).toMatch(/before/);
    expect((await put(app, "2026-12-21", REPORT)).json().error).toMatch(/hasn't started/);
    expect((await put(app, "2026-12-07", { ...REPORT, title: " " })).json().error).toBe(
      "A week needs a title.",
    );
    expect((await put(app, "2026-12-07", { title: 1 })).statusCode).toBe(400);
  });

  it("says plainly when something is gone", async () => {
    const { app } = setup();
    expect((await app.inject("/api/journey/2026-12-07")).statusCode).toBe(404);
    const r = await app.inject({ method: "PATCH", url: "/api/journey/items/999", payload: { done: true } });
    expect(r.json().error).toBe("That item is gone.");
    expect((await app.inject({ method: "DELETE", url: "/api/journey/2026-12-07" })).statusCode).toBe(404);
  });

  it("shows the Sunday recap as the week's summary and keeps an old report apart", async () => {
    const { app, db } = setup();
    await put(app, "2026-12-07", REPORT);
    saveRecap(
      db,
      "2026-12-07",
      {
        title: "4 and 3, fell off on the weekend",
        good: "Won Mon to Thu.",
        bad: "Weekend fell off.",
        tips: ["Plan the weekend"],
        themes: ["Stack"],
        shipped: ["Vault"],
        shippedIn: ["Stack"],
      },
      "h",
    );
    const r = (await app.inject("/api/journey")).json();
    const w1 = r.weeks[1];
    expect(w1.recap.title).toBe("4 and 3, fell off on the weekend");
    expect([w1.recap.good, w1.recap.bad]).toEqual(["Won Mon to Thu.", "Weekend fell off."]);
    expect(w1.recap.tips).toEqual(["Plan the weekend"]);
    expect(w1.recap.shippedIn).toEqual(["Stack"]);
    expect(w1.report.raw).toBe(REPORT.raw);
    expect(r.weeks[0].recap).toBeNull();
    expect(r.shipped).toBe(1);
    expect(r.open).toHaveLength(2);
  });
});
