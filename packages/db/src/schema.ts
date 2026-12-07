import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** One row per calendar day you touched (YYYY-MM-DD, local time). */
export const days = sqliteTable("days", {
  date: text("date").primaryKey(),
  diary: text("diary").notNull().default(""),
  /** set for a rest day (sick, travel); the reason in a few words */
  rest: text("rest"),
  /** when the day was changed after it locked */
  editedAt: text("edited_at"),
  /** Claude's bullets as a JSON array of strings */
  summary: text("summary"),
  summaryAt: text("summary_at"),
  /** "claude" or "auto" (written from the numbers when Claude couldn't run) */
  summarySource: text("summary_source"),
  summaryHash: text("summary_hash"),
  updatedAt: text("updated_at").notNull(),
});

/** Things you did. Several per pillar per day. */
export const entries = sqliteTable(
  "entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date")
      .notNull()
      .references(() => days.date, { onDelete: "cascade" }),
    pillar: text("pillar", { enum: ["ex", "work", "grat"] }).notNull(),
    label: text("label").notNull(),
    /** minutes for exercise, hours for work, 0 for gratitude */
    amount: real("amount").notNull().default(0),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("entries_date").on(t.date)],
);

/** Small key/value settings, e.g. start_date (your first day). */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** History of background runs (nightly summary, backup). */
export const jobRuns = sqliteTable("job_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  job: text("job").notNull(),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  ok: integer("ok", { mode: "boolean" }),
  note: text("note"),
});
