import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getJourney, listJourney, openDb } from "./index.js";

const SQL = readFileSync(new URL("../drizzle/0007_monday_weeks.sql", import.meta.url), "utf8");

describe("0007 monday weeks", () => {
  it("moves a Sunday-keyed report and its items to the Monday after, losing nothing", () => {
    const db = openDb(":memory:");
    const raw = db.$client;
    raw
      .prepare(
        "INSERT INTO journey_weeks (week, title, summary, raw, themes, shipped, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run("2026-12-06", "Week one", "s", "words\nkept", '["Stack"]', '["Record"]', "c", "u");
    raw
      .prepare("INSERT INTO journey_items (week, text, position, done, done_at) VALUES (?, ?, ?, ?, ?)")
      .run("2026-12-06", "Focus training", 0, 1, "2026-12-10T10:00:00Z");

    for (const stmt of SQL.split("--> statement-breakpoint")) raw.exec(stmt);

    expect(getJourney(db, "2026-12-06")).toBeUndefined();
    expect(getJourney(db, "2026-12-07")).toMatchObject({
      week: "2026-12-07",
      title: "Week one",
      raw: "words\nkept",
      themes: ["Stack"],
      shipped: ["Record"],
      createdAt: "c",
      updatedAt: "u",
      open: [{ text: "Focus training", done: true, doneAt: "2026-12-10T10:00:00Z" }],
    });
    expect(listJourney(db).map((r) => r.week)).toEqual(["2026-12-07"]);
  });
});
