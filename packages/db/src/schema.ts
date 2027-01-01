import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** One row per calendar day you touched (YYYY-MM-DD, local time). */
export const days = sqliteTable("days", {
  date: text("date").primaryKey(),
  diary: text("diary").notNull().default(""),
  /** set for a rest day (sick, travel); the reason in a few words */
  rest: text("rest"),
  /** set when a rest credit takes the workout off; the reason in a few words. The other wins still count */
  workoutOff: text("workout_off"),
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
    pillar: text("pillar", { enum: ["ex", "ment", "work", "grat"] }).notNull(),
    label: text("label").notNull(),
    /** minutes for physical and mental, hours for financial, 0 for spiritual */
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

/**
 * Ideas, saved to the day you had them. Kept apart from `days` on purpose: an idea never creates a
 * day row, so saving one can't turn an empty day into a "lost" one.
 */
export const ideas = sqliteTable(
  "ideas",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    text: text("text").notNull(),
    tag: text("tag", { enum: ["content", "build", "money", "life", "random"] })
      .notNull()
      .default("random"),
    pinned: integer("pinned", { mode: "boolean" }).notNull().default(false),
    used: integer("used", { mode: "boolean" }).notNull().default(false),
    usedAt: text("used_at"),
    /** longer description, mostly for content ideas */
    details: text("details").notNull().default(""),
    /** idea, making or posted (posted always matches used) */
    stage: text("stage", { enum: ["idea", "making", "posted"] })
      .notNull()
      .default("idea"),
    /** where the note sits on the Content board; null = not placed yet */
    boardX: real("board_x"),
    boardY: real("board_y"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("ideas_date").on(t.date)],
);

/** Workouts on the Health page. Kept apart from `days`: a workout never changes a day's result by itself. */
export const workouts = sqliteTable(
  "workouts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    name: text("name").notNull().default(""),
    minutes: integer("minutes").notNull().default(0),
    notes: text("notes").notNull().default(""),
    /** when it was added to the Record as an Exercise entry (once only) */
    recordedAt: text("recorded_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("workouts_date").on(t.date)],
);

/** One row per set. `position` orders exercises in the workout, `setNo` orders sets in an exercise. */
export const workoutSets = sqliteTable(
  "workout_sets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    workoutId: integer("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    /** catalogue id (packages/core EXERCISES) or "c:<name>" */
    exercise: text("exercise").notNull(),
    /** muscle for typed-in exercises */
    muscle: text("muscle"),
    position: integer("position").notNull(),
    setNo: integer("set_no").notNull(),
    /** pounds (added weight for bodyweight moves) */
    weight: real("weight").notNull().default(0),
    reps: integer("reps").notNull(),
  },
  (t) => [index("workout_sets_workout").on(t.workoutId), index("workout_sets_exercise").on(t.exercise)],
);

/** Bodyweight, one per day (pounds). */
export const weighIns = sqliteTable("weigh_ins", {
  date: text("date").primaryKey(),
  weight: real("weight").notNull(),
  createdAt: text("created_at").notNull(),
});

/** A day's plan: what Siddh sent, word for word. One row per planned day. */
export const plans = sqliteTable("plans", {
  date: text("date").primaryKey(),
  dump: text("dump").notNull().default(""),
  updatedAt: text("updated_at").notNull(),
});

/**
 * Time blocks on a day's plan, in minutes from that day's midnight (2 AM next morning = 1560).
 * Lunch and dinner are not stored: they are always blocked (packages/core MEALS).
 * A plan never changes a day's result.
 */
export const planBlocks = sqliteTable(
  "plan_blocks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date")
      .notNull()
      .references(() => plans.date, { onDelete: "cascade" }),
    start: integer("start").notNull(),
    end: integer("end").notNull(),
    title: text("title").notNull(),
    kind: text("kind", { enum: ["ex", "ment", "work", "grat", "task", "free"] })
      .notNull()
      .default("task"),
    /** 1-3 for the Top 3 */
    priority: integer("priority"),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("plan_blocks_date").on(t.date)],
);

/** Your own focus activities (the built-in ones live in packages/core FOCUS_ACTIVITIES). Removed ones are archived, not deleted. */
export const focusActivities = sqliteTable("focus_activities", {
  /** "c:<name>" */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** a session shorter than this earns no XP */
  minMinutes: integer("min_minutes").notNull(),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
});

/** Focus training sessions on the Health page. Kept apart from `days`: they never change a day's result. */
export const focusSessions = sqliteTable(
  "focus_sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    /** a built-in id ("reading") or "c:<name>" */
    activity: text("activity").notNull(),
    minutes: integer("minutes").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("focus_sessions_date").on(t.date)],
);

/**
 * Weekly journey reports, one per week (keyed by the week's Monday). `raw` is what Siddh sent, word
 * for word; the rest is Claude's summary. Kept apart from `days`: a report never changes a result.
 */
export const journeyWeeks = sqliteTable("journey_weeks", {
  week: text("week").primaryKey(),
  title: text("title").notNull(),
  /** Claude's few-sentence summary */
  summary: text("summary").notNull().default(""),
  raw: text("raw").notNull(),
  /** JSON arrays of strings */
  themes: text("themes").notNull().default("[]"),
  shipped: text("shipped").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/** Things a week left open. Ticked off in the app; they stay in their week. */
export const journeyItems = sqliteTable(
  "journey_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    week: text("week")
      .notNull()
      .references(() => journeyWeeks.week, { onDelete: "cascade" }),
    text: text("text").notNull(),
    position: integer("position").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    doneAt: text("done_at"),
  },
  (t) => [index("journey_items_week").on(t.week)],
);

/**
 * The Sunday-night weekly recap, one per week (keyed by Monday). Written by Claude from the week's days
 * and Claude Code work. `hash` fingerprints the week's days, so a changed day means write it again.
 */
export const weekRecaps = sqliteTable("week_recaps", {
  week: text("week").primaryKey(),
  title: text("title").notNull(),
  /** what went well, a few sentences in Siddh's voice */
  good: text("good").notNull(),
  /** what didn't, same voice */
  bad: text("bad").notNull(),
  /** JSON arrays of strings */
  tips: text("tips").notNull().default("[]"),
  themes: text("themes").notNull().default("[]"),
  shipped: text("shipped").notNull().default("[]"),
  /** the project each shipped line belongs to, same order as shipped; "" when it has none */
  shippedIn: text("shipped_in").notNull().default("[]"),
  hash: text("hash").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * The weekly Idea to Making nudge, one per week (keyed by Monday). `picks` is a JSON array of
 * { ideaId, step }, best first; `idx` is the one showing (Swap moves it on).
 */
export const ideaNudges = sqliteTable("idea_nudges", {
  week: text("week").primaryKey(),
  picks: text("picks").notNull(),
  idx: integer("idx").notNull().default(0),
  status: text("status", { enum: ["open", "accepted", "skipped"] })
    .notNull()
    .default("open"),
  source: text("source", { enum: ["claude", "auto"] }).notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/** Meals on the Nutrition page. Health only: a meal never changes a day's result. */
export const meals = sqliteTable(
  "meals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    /** minutes from that day's midnight */
    at: integer("at").notNull(),
    name: text("name").notNull(),
    kcal: integer("kcal").notNull(),
    protein: integer("protein").notNull().default(0),
    carbs: integer("carbs").notNull().default(0),
    fat: integer("fat").notNull().default(0),
    /** a guess, not from a label */
    estimate: integer("estimate", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("meals_date").on(t.date)],
);

/** Water drunk, one row per day (millilitres). */
export const water = sqliteTable("water", {
  date: text("date").primaryKey(),
  ml: integer("ml").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * One goal a month (the monthly challenge). Stack suggests one on the 1st; you can swap it.
 * Progress is never stored: it is counted from days, ideas and workouts.
 */
export const challenges = sqliteTable("challenges", {
  /** YYYY-MM */
  month: text("month").primaryKey(),
  kind: text("kind", { enum: ["posts", "work", "wins", "weekendWins", "lift", "sessions"] }).notNull(),
  target: real("target").notNull(),
  exercise: text("exercise"),
  source: text("source", { enum: ["suggested", "set"] }).notNull(),
  note: text("note").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * Finished Claude threads, on the day they finished (4 AM cutoff). One row per thread per day, so
 * reading the same night twice changes nothing, and a thread finished again later keeps both days.
 * A record only: nothing in packages/core that decides a result reads this table.
 */
export const claudeThreads = sqliteTable(
  "claude_threads",
  {
    date: text("date").notNull(),
    /** Claude's own id for the thread */
    id: text("id").notNull(),
    title: text("title").notNull(),
    project: text("project").notNull(),
    projectId: text("project_id").notNull(),
    /** ISO times as Claude gives them; null when unknown */
    startedAt: text("started_at"),
    resolvedAt: text("resolved_at"),
    /** JSON array of message times */
    times: text("times").notNull().default("[]"),
    /** worked on this day, not finished yet */
    open: integer("open", { mode: "boolean" }).notNull().default(false),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.date, t.id] })],
);

/** Days a project's threads were read, so "no threads" and "not read yet" never look the same. */
export const threadReads = sqliteTable(
  "thread_reads",
  {
    date: text("date").notNull(),
    projectId: text("project_id").notNull(),
    readAt: text("read_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.date, t.projectId] })],
);
