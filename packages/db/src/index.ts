import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { and, asc, count, desc, eq, gte, lte } from "drizzle-orm";
import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_PROFILE,
  DEFAULT_TARGETS,
  syncStage,
  type Meal,
  type MealInput,
  type NutritionTargets,
  type DayLog,
  type RunningTimer,
  type Nudge,
  type NudgePick,
  type Entry,
  type FitnessProfile,
  type FocusActivity,
  type FocusSession,
  type Idea,
  type IdeaPatch,
  type IdeaTag,
  type Plan,
  type PlanBlock,
  type Muscle,
  type WeighIn,
  type Workout,
  type WorkoutExercise,
} from "@stack/core";
import {
  addDays,
  challengeView,
  dayViews,
  logicalToday,
  monthDays,
  monthOf,
  suggestChallenge,
  threadDate,
  type Challenge,
  type ChallengeView,
  type ClaudeThread,
} from "@stack/core";
import {
  mergeOpen,
  type JourneyInput,
  type JourneyReport,
  type RecapText,
  type WeekRecap,
} from "@stack/core";
import * as schema from "./schema.js";

export * from "./schema.js";
export { schema };
export { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const here = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(here, "../../..");
const MIGRATIONS = resolve(here, "../drizzle");

export function dbPath(path = process.env.DATABASE_PATH ?? "data/stack.db"): string {
  return path === ":memory:" ? path : isAbsolute(path) ? path : resolve(REPO_ROOT, path);
}

/** Open (and migrate) the database. Pass ":memory:" for tests. */
export function openDb(path?: string): Db {
  const file = dbPath(path);
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  // the app and the nightly job share this file; wait for a lock instead of failing
  sqlite.pragma("busy_timeout = 10000");
  const db = drizzle(sqlite, { schema }) as Db;
  migrate(db, { migrationsFolder: MIGRATIONS });
  // ideas marked used before stages existed are posted (idempotent, cheap)
  sqlite.prepare("UPDATE ideas SET stage = 'posted' WHERE used = 1 AND stage <> 'posted'").run();
  return db;
}

const parseSummary = (s: string | null): string[] | null => {
  if (!s) return null;
  try {
    const v = JSON.parse(s) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
};

/** Read days from..to (inclusive) with their entries. */
export function loadDays(db: Db, from?: string, to?: string): Map<string, DayLog> {
  const where = from && to ? and(gte(schema.days.date, from), lte(schema.days.date, to)) : undefined;
  const rows = db.select().from(schema.days).where(where).orderBy(asc(schema.days.date)).all();
  const ents = db
    .select()
    .from(schema.entries)
    .where(from && to ? and(gte(schema.entries.date, from), lte(schema.entries.date, to)) : undefined)
    .orderBy(asc(schema.entries.date), asc(schema.entries.position), asc(schema.entries.id))
    .all();
  const out = new Map<string, DayLog>();
  for (const r of rows)
    out.set(r.date, {
      date: r.date,
      entries: [],
      diary: r.diary,
      rest: r.rest,
      workoutOff: r.workoutOff,
      editedAt: r.editedAt,
      summary: parseSummary(r.summary),
      summaryAt: r.summaryAt,
      summaryHash: r.summaryHash,
    });
  for (const e of ents) out.get(e.date)?.entries.push({ pillar: e.pillar, label: e.label, amount: e.amount });
  return out;
}

export function loadDay(db: Db, date: string): DayLog | undefined {
  return loadDays(db, date, date).get(date);
}

const nowIso = () => new Date().toISOString();

/** Replace a day's entries and diary in one transaction. */
export function saveDay(
  db: Db,
  date: string,
  input: { entries: Entry[]; diary: string },
  opts: { edited: boolean },
): void {
  db.transaction((tx) => {
    const now = nowIso();
    tx.insert(schema.days)
      .values({ date, diary: input.diary, updatedAt: now, editedAt: opts.edited ? now : null })
      .onConflictDoUpdate({
        target: schema.days.date,
        set: { diary: input.diary, updatedAt: now, ...(opts.edited ? { editedAt: now } : {}) },
      })
      .run();
    tx.delete(schema.entries).where(eq(schema.entries.date, date)).run();
    input.entries.forEach((e, i) =>
      tx
        .insert(schema.entries)
        .values({ date, pillar: e.pillar, label: e.label, amount: e.amount, position: i })
        .run(),
    );
  });
}

/** Make a day a full rest day, or undo it. It replaces a workout off, so a day never holds both. */
export function setRest(db: Db, date: string, reason: string | null, opts: { edited: boolean }): void {
  const now = nowIso();
  db.insert(schema.days)
    .values({ date, rest: reason, updatedAt: now, editedAt: opts.edited ? now : null })
    .onConflictDoUpdate({
      target: schema.days.date,
      set: { rest: reason, workoutOff: null, updatedAt: now, ...(opts.edited ? { editedAt: now } : {}) },
    })
    .run();
}

/** Take a day's workout off with a rest credit, or undo it. */
export function setWorkoutOff(db: Db, date: string, reason: string | null, opts: { edited: boolean }): void {
  const now = nowIso();
  db.insert(schema.days)
    .values({ date, workoutOff: reason, updatedAt: now, editedAt: opts.edited ? now : null })
    .onConflictDoUpdate({
      target: schema.days.date,
      set: { workoutOff: reason, updatedAt: now, ...(opts.edited ? { editedAt: now } : {}) },
    })
    .run();
}

export function saveSummary(
  db: Db,
  date: string,
  bullets: string[],
  source: "claude" | "auto",
  hash: string,
): void {
  db.update(schema.days)
    .set({ summary: JSON.stringify(bullets), summaryAt: nowIso(), summarySource: source, summaryHash: hash })
    .where(eq(schema.days.date, date))
    .run();
}

export function getSetting(db: Db, key: string): string | undefined {
  return db.select().from(schema.settings).where(eq(schema.settings.key, key)).get()?.value;
}

export function setSetting(db: Db, key: string, value: string): void {
  db.insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } })
    .run();
}

const TIMER_KEY = "work_timer";

/** The running work timer, if any. Kept in settings so it survives refreshes and restarts. */
export function getTimer(db: Db): RunningTimer | null {
  const v = getSetting(db, TIMER_KEY);
  return v ? (JSON.parse(v) as RunningTimer) : null;
}

export function setTimer(db: Db, t: RunningTimer | null): void {
  if (t) setSetting(db, TIMER_KEY, JSON.stringify(t));
  else db.delete(schema.settings).where(eq(schema.settings.key, TIMER_KEY)).run();
}

/** Your first day: set once, the first time the app opens. */
export function startDate(db: Db, today: string): string {
  const s = getSetting(db, "start_date");
  if (s) return s;
  const first = db.select({ d: schema.days.date }).from(schema.days).orderBy(asc(schema.days.date)).get()?.d;
  const start = first && first < today ? first : today;
  setSetting(db, "start_date", start);
  return start;
}

export function lastRun(db: Db, job: string) {
  return db
    .select()
    .from(schema.jobRuns)
    .where(eq(schema.jobRuns.job, job))
    .orderBy(desc(schema.jobRuns.id))
    .get();
}

/* ---------- ideas ---------- */

const toIdea = (r: typeof schema.ideas.$inferSelect): Idea => ({
  id: r.id,
  date: r.date,
  text: r.text,
  tag: r.tag,
  pinned: r.pinned,
  used: r.used,
  details: r.details,
  stage: r.stage,
  boardX: r.boardX,
  boardY: r.boardY,
  createdAt: r.createdAt,
});

/** Every idea, or one day's, newest first. */
export function listIdeas(db: Db, date?: string): Idea[] {
  return db
    .select()
    .from(schema.ideas)
    .where(date ? eq(schema.ideas.date, date) : undefined)
    .orderBy(desc(schema.ideas.date), desc(schema.ideas.id))
    .all()
    .map(toIdea);
}

export function getIdea(db: Db, id: number): Idea | undefined {
  const r = db.select().from(schema.ideas).where(eq(schema.ideas.id, id)).get();
  return r ? toIdea(r) : undefined;
}

export function countIdeasOn(db: Db, date: string): number {
  return db.select({ n: count() }).from(schema.ideas).where(eq(schema.ideas.date, date)).get()?.n ?? 0;
}

export function addIdea(
  db: Db,
  date: string,
  text: string,
  tag: IdeaTag,
  extra: { details?: string; boardX?: number | null; boardY?: number | null } = {},
): Idea {
  const r = db
    .insert(schema.ideas)
    .values({ date, text, tag, ...extra, createdAt: nowIso() })
    .returning()
    .get();
  return toIdea(r);
}

export function updateIdea(db: Db, id: number, patch: IdeaPatch): Idea | undefined {
  const cur = getIdea(db, id);
  if (!cur) return undefined;
  const set: Partial<typeof schema.ideas.$inferInsert> = syncStage(patch, cur);
  if (set.used !== undefined && set.used !== cur.used) set.usedAt = set.used ? nowIso() : null;
  if (Object.keys(set).length) db.update(schema.ideas).set(set).where(eq(schema.ideas.id, id)).run();
  return getIdea(db, id);
}

export function deleteIdea(db: Db, id: number): boolean {
  return db.delete(schema.ideas).where(eq(schema.ideas.id, id)).run().changes > 0;
}

/* ---------- health ---------- */

const PROFILE_KEY = "fitness_profile";

export function getProfile(db: Db): FitnessProfile {
  const raw = getSetting(db, PROFILE_KEY);
  if (!raw) return { ...DEFAULT_PROFILE };
  try {
    return { ...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<FitnessProfile>) };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}
export function saveProfile(db: Db, p: FitnessProfile): FitnessProfile {
  setSetting(db, PROFILE_KEY, JSON.stringify(p));
  return p;
}

/** Every workout with its exercises and sets, oldest first. */
export function listWorkouts(db: Db, id?: number): (Workout & { recordedAt: string | null })[] {
  const ws = db
    .select()
    .from(schema.workouts)
    .where(id != null ? eq(schema.workouts.id, id) : undefined)
    .orderBy(asc(schema.workouts.date), asc(schema.workouts.id))
    .all();
  const sets = db
    .select()
    .from(schema.workoutSets)
    .where(id != null ? eq(schema.workoutSets.workoutId, id) : undefined)
    .orderBy(
      asc(schema.workoutSets.workoutId),
      asc(schema.workoutSets.position),
      asc(schema.workoutSets.setNo),
    )
    .all();
  const byWorkout = new Map<number, WorkoutExercise[]>();
  const lastPos = new Map<number, number>();
  for (const s of sets) {
    const list = byWorkout.get(s.workoutId) ?? [];
    if (lastPos.get(s.workoutId) !== s.position || !list.length) {
      list.push({
        exercise: s.exercise,
        ...(s.muscle ? { muscle: s.muscle as Muscle } : {}),
        sets: [],
      });
      lastPos.set(s.workoutId, s.position);
    }
    list[list.length - 1]!.sets.push({ weight: s.weight, reps: s.reps });
    byWorkout.set(s.workoutId, list);
  }
  return ws.map((w) => ({
    id: w.id,
    date: w.date,
    name: w.name,
    minutes: w.minutes,
    notes: w.notes,
    recordedAt: w.recordedAt,
    exercises: byWorkout.get(w.id) ?? [],
  }));
}

export type WorkoutInput = Omit<Workout, "id">;

/** Insert (no id) or replace a workout and its sets. Returns the id, or undefined when the id doesn't exist. */
export function saveWorkout(db: Db, input: WorkoutInput, id?: number): number | undefined {
  return db.transaction((tx) => {
    const now = nowIso();
    let wid = id;
    if (wid == null) {
      wid = tx
        .insert(schema.workouts)
        .values({
          date: input.date,
          name: input.name,
          minutes: input.minutes,
          notes: input.notes,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: schema.workouts.id })
        .get().id;
    } else {
      const r = tx
        .update(schema.workouts)
        .set({
          date: input.date,
          name: input.name,
          minutes: input.minutes,
          notes: input.notes,
          updatedAt: now,
        })
        .where(eq(schema.workouts.id, wid))
        .run();
      if (!r.changes) return undefined;
      tx.delete(schema.workoutSets).where(eq(schema.workoutSets.workoutId, wid)).run();
    }
    input.exercises.forEach((e, position) =>
      e.sets.forEach((s, setNo) =>
        tx
          .insert(schema.workoutSets)
          .values({
            workoutId: wid,
            exercise: e.exercise,
            muscle: e.exercise.startsWith("c:") ? (e.muscle ?? "core") : null,
            position,
            setNo,
            weight: s.weight,
            reps: s.reps,
          })
          .run(),
      ),
    );
    return wid;
  });
}

export function markWorkoutRecorded(db: Db, id: number): void {
  db.update(schema.workouts).set({ recordedAt: nowIso() }).where(eq(schema.workouts.id, id)).run();
}

export function deleteWorkout(db: Db, id: number): boolean {
  return db.delete(schema.workouts).where(eq(schema.workouts.id, id)).run().changes > 0;
}

export function listWeighIns(db: Db): WeighIn[] {
  return db
    .select({ date: schema.weighIns.date, weight: schema.weighIns.weight })
    .from(schema.weighIns)
    .orderBy(asc(schema.weighIns.date))
    .all();
}
export function saveWeighIn(db: Db, date: string, weight: number): void {
  db.insert(schema.weighIns)
    .values({ date, weight, createdAt: nowIso() })
    .onConflictDoUpdate({ target: schema.weighIns.date, set: { weight } })
    .run();
}
export function deleteWeighIn(db: Db, date: string): boolean {
  return db.delete(schema.weighIns).where(eq(schema.weighIns.date, date)).run().changes > 0;
}

/* ---------- plans ---------- */

const blockOut = (r: typeof schema.planBlocks.$inferSelect): PlanBlock => ({
  id: r.id,
  start: r.start,
  end: r.end,
  title: r.title,
  kind: r.kind,
  priority: r.priority,
  done: r.done,
});

/** A day's plan, or undefined when nothing is planned. */
export function getPlan(db: Db, date: string): Plan | undefined {
  const p = db.select().from(schema.plans).where(eq(schema.plans.date, date)).get();
  if (!p) return undefined;
  const blocks = db
    .select()
    .from(schema.planBlocks)
    .where(eq(schema.planBlocks.date, date))
    .orderBy(asc(schema.planBlocks.start))
    .all()
    .map(blockOut);
  return { date, dump: p.dump, blocks, updatedAt: p.updatedAt };
}

/**
 * Replace a day's plan in one transaction. Blocks keep their done mark when a block with the same
 * title and start comes back, so re-planning the rest of a day doesn't undo what's finished.
 */
export function savePlan(
  db: Db,
  date: string,
  dump: string | undefined,
  blocks: (Omit<PlanBlock, "id" | "done"> & { done?: boolean })[],
): Plan {
  db.transaction((tx) => {
    const old = tx.select().from(schema.planBlocks).where(eq(schema.planBlocks.date, date)).all();
    const wasDone = new Set(old.filter((b) => b.done).map((b) => `${b.start}|${b.title}`));
    const prev = tx.select().from(schema.plans).where(eq(schema.plans.date, date)).get();
    const updatedAt = nowIso();
    tx.insert(schema.plans)
      .values({ date, dump: dump ?? prev?.dump ?? "", updatedAt })
      .onConflictDoUpdate({ target: schema.plans.date, set: { dump: dump ?? prev?.dump ?? "", updatedAt } })
      .run();
    tx.delete(schema.planBlocks).where(eq(schema.planBlocks.date, date)).run();
    for (const b of blocks)
      tx.insert(schema.planBlocks)
        .values({
          date,
          start: b.start,
          end: b.end,
          title: b.title.trim(),
          kind: b.kind,
          priority: b.priority,
          done: b.done ?? wasDone.has(`${b.start}|${b.title.trim()}`),
        })
        .run();
  });
  return getPlan(db, date)!;
}

/** Which day a block is on, or undefined when it's gone. */
export function blockDate(db: Db, id: number): string | undefined {
  return db
    .select({ date: schema.planBlocks.date })
    .from(schema.planBlocks)
    .where(eq(schema.planBlocks.id, id))
    .get()?.date;
}

/**
 * Write a day's blocks after a hand edit, in one transaction: rows that changed are updated, new
 * ones (no id) inserted. The caller has already checked the whole day with planProblem.
 * Returns the id of the block that was added, if one was.
 */
export function writeBlocks(db: Db, date: string, blocks: readonly PlanBlock[]): number | undefined {
  let added: number | undefined;
  db.transaction((tx) => {
    const updatedAt = nowIso();
    tx.insert(schema.plans)
      .values({ date, dump: "", updatedAt })
      .onConflictDoUpdate({ target: schema.plans.date, set: { updatedAt } })
      .run();
    const old = new Map(
      tx
        .select()
        .from(schema.planBlocks)
        .where(eq(schema.planBlocks.date, date))
        .all()
        .map((r) => [r.id, r]),
    );
    for (const b of blocks) {
      const row = {
        start: b.start,
        end: b.end,
        title: b.title.trim(),
        kind: b.kind,
        priority: b.priority,
        done: b.done,
      };
      if (b.id === undefined) {
        added = tx
          .insert(schema.planBlocks)
          .values({ date, ...row })
          .returning({ id: schema.planBlocks.id })
          .get().id;
        continue;
      }
      const was = old.get(b.id);
      if (!was) continue;
      if (Object.entries(row).some(([k, v]) => was[k as keyof typeof row] !== v))
        tx.update(schema.planBlocks).set(row).where(eq(schema.planBlocks.id, b.id)).run();
    }
  });
  return added;
}

/** Take one block off its day. Returns the day, or undefined when it was already gone. */
export function deleteBlock(db: Db, id: number): string | undefined {
  const date = blockDate(db, id);
  if (!date) return undefined;
  db.transaction((tx) => {
    tx.delete(schema.planBlocks).where(eq(schema.planBlocks.id, id)).run();
    tx.update(schema.plans).set({ updatedAt: nowIso() }).where(eq(schema.plans.date, date)).run();
  });
  return date;
}

/** Tick a block off (or back on). Returns the block's date, or undefined when it's gone. */
export function setBlockDone(db: Db, id: number, done: boolean): string | undefined {
  const row = db.select().from(schema.planBlocks).where(eq(schema.planBlocks.id, id)).get();
  if (!row) return undefined;
  db.update(schema.planBlocks).set({ done }).where(eq(schema.planBlocks.id, id)).run();
  return row.date;
}

export function deletePlan(db: Db, date: string): boolean {
  return db.delete(schema.plans).where(eq(schema.plans.date, date)).run().changes > 0;
}

/* ---------- focus training (Health only: never changes a day's result) ---------- */

/** Your own focus activities. Archived ones are included only when asked (old sessions still need their name). */
export function listFocusActivities(
  db: Db,
  opts: { archived?: boolean } = {},
): (FocusActivity & { archived: boolean })[] {
  const rows = db.select().from(schema.focusActivities).orderBy(asc(schema.focusActivities.createdAt)).all();
  return rows
    .filter((r) => opts.archived || !r.archived)
    .map((r) => ({ id: r.id, name: r.name, minMinutes: r.minMinutes, custom: true, archived: r.archived }));
}
/** Add (or bring back) one of your own activities. */
export function saveFocusActivity(db: Db, a: FocusActivity): void {
  db.insert(schema.focusActivities)
    .values({ id: a.id, name: a.name, minMinutes: a.minMinutes, archived: false, createdAt: nowIso() })
    .onConflictDoUpdate({
      target: schema.focusActivities.id,
      set: { name: a.name, minMinutes: a.minMinutes, archived: false },
    })
    .run();
}
export function archiveFocusActivity(db: Db, id: string): boolean {
  return (
    db
      .update(schema.focusActivities)
      .set({ archived: true })
      .where(and(eq(schema.focusActivities.id, id), eq(schema.focusActivities.archived, false)))
      .run().changes > 0
  );
}

export function listFocusSessions(db: Db): FocusSession[] {
  return db
    .select({
      id: schema.focusSessions.id,
      date: schema.focusSessions.date,
      activity: schema.focusSessions.activity,
      minutes: schema.focusSessions.minutes,
    })
    .from(schema.focusSessions)
    .orderBy(asc(schema.focusSessions.id))
    .all();
}
export function addFocusSession(db: Db, s: Omit<FocusSession, "id">): number {
  const r = db
    .insert(schema.focusSessions)
    .values({ ...s, createdAt: nowIso() })
    .returning({ id: schema.focusSessions.id })
    .get();
  return r.id;
}
export function deleteFocusSession(db: Db, id: number): boolean {
  return db.delete(schema.focusSessions).where(eq(schema.focusSessions.id, id)).run().changes > 0;
}

/* ---------- weekly journey ---------- */

const parseList = (s: string): string[] => {
  try {
    const v = JSON.parse(s) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

function journeyOut(db: Db, w: typeof schema.journeyWeeks.$inferSelect): JourneyReport {
  const open = db
    .select()
    .from(schema.journeyItems)
    .where(eq(schema.journeyItems.week, w.week))
    .orderBy(asc(schema.journeyItems.position))
    .all()
    .map((i) => ({ id: i.id, text: i.text, done: i.done, doneAt: i.doneAt }));
  return {
    week: w.week,
    title: w.title,
    summary: w.summary,
    raw: w.raw,
    themes: parseList(w.themes),
    shipped: parseList(w.shipped),
    open,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  };
}

/** Every saved weekly report, newest first. */
export function listJourney(db: Db): JourneyReport[] {
  return db
    .select()
    .from(schema.journeyWeeks)
    .orderBy(desc(schema.journeyWeeks.week))
    .all()
    .map((w) => journeyOut(db, w));
}

export function getJourney(db: Db, week: string): JourneyReport | undefined {
  const w = db.select().from(schema.journeyWeeks).where(eq(schema.journeyWeeks.week, week)).get();
  return w ? journeyOut(db, w) : undefined;
}

/**
 * Save a week's report in one transaction, replacing any earlier one for that week. Open items that
 * come back keep their done mark (core mergeOpen).
 */
export function saveJourney(db: Db, week: string, input: JourneyInput): JourneyReport {
  db.transaction((tx) => {
    const prev = tx.select().from(schema.journeyWeeks).where(eq(schema.journeyWeeks.week, week)).get();
    const old = tx.select().from(schema.journeyItems).where(eq(schema.journeyItems.week, week)).all();
    const updatedAt = nowIso();
    const row = {
      title: input.title,
      summary: input.summary,
      raw: input.raw,
      themes: JSON.stringify(input.themes),
      shipped: JSON.stringify(input.shipped),
      updatedAt,
    };
    tx.insert(schema.journeyWeeks)
      .values({ week, ...row, createdAt: prev?.createdAt ?? updatedAt })
      .onConflictDoUpdate({ target: schema.journeyWeeks.week, set: row })
      .run();
    tx.delete(schema.journeyItems).where(eq(schema.journeyItems.week, week)).run();
    mergeOpen(old, input.open).forEach((i, position) =>
      tx
        .insert(schema.journeyItems)
        .values({ week, text: i.text, position, done: i.done, doneAt: i.doneAt })
        .run(),
    );
  });
  return getJourney(db, week)!;
}

/** Tick an open item done (or undo it). Returns its week, or undefined when it's gone. */
export function setJourneyItemDone(db: Db, id: number, done: boolean): string | undefined {
  const row = db.select().from(schema.journeyItems).where(eq(schema.journeyItems.id, id)).get();
  if (!row) return undefined;
  db.update(schema.journeyItems)
    .set({ done, doneAt: done ? (row.doneAt ?? nowIso()) : null })
    .where(eq(schema.journeyItems.id, id))
    .run();
  return row.week;
}

export function deleteJourney(db: Db, week: string): boolean {
  return db.delete(schema.journeyWeeks).where(eq(schema.journeyWeeks.week, week)).run().changes > 0;
}

/* ---------- weekly recap ---------- */

const recapOut = (r: typeof schema.weekRecaps.$inferSelect): WeekRecap & { hash: string } => ({
  week: r.week,
  title: r.title,
  good: r.good,
  bad: r.bad,
  tips: parseList(r.tips),
  themes: parseList(r.themes),
  shipped: parseList(r.shipped),
  shippedIn: parseList(r.shippedIn),
  hash: r.hash,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

/** Every recap, newest first. */
export function listRecaps(db: Db): (WeekRecap & { hash: string })[] {
  return db.select().from(schema.weekRecaps).orderBy(desc(schema.weekRecaps.week)).all().map(recapOut);
}

export function getRecap(db: Db, week: string): (WeekRecap & { hash: string }) | undefined {
  const r = db.select().from(schema.weekRecaps).where(eq(schema.weekRecaps.week, week)).get();
  return r ? recapOut(r) : undefined;
}

/** Save a week's recap, replacing any earlier one. */
export function saveRecap(db: Db, week: string, t: RecapText, hash: string): void {
  const updatedAt = nowIso();
  const row = {
    title: t.title,
    good: t.good,
    bad: t.bad,
    tips: JSON.stringify(t.tips),
    themes: JSON.stringify(t.themes),
    shipped: JSON.stringify(t.shipped),
    shippedIn: JSON.stringify(t.shippedIn),
    hash,
    updatedAt,
  };
  db.insert(schema.weekRecaps)
    .values({ week, ...row, createdAt: updatedAt })
    .onConflictDoUpdate({ target: schema.weekRecaps.week, set: row })
    .run();
}

/* ---------- Idea to Making nudge ---------- */

export function getNudge(db: Db, week: string): Nudge | undefined {
  const r = db.select().from(schema.ideaNudges).where(eq(schema.ideaNudges.week, week)).get();
  return r
    ? {
        week: r.week,
        picks: JSON.parse(r.picks) as NudgePick[],
        index: r.idx,
        status: r.status,
        source: r.source,
      }
    : undefined;
}

/** Save a week's picks fresh (open, first pick showing). */
export function saveNudge(db: Db, week: string, picks: NudgePick[], source: Nudge["source"]): void {
  const now = nowIso();
  const row = { picks: JSON.stringify(picks), idx: 0, status: "open" as const, source, updatedAt: now };
  db.insert(schema.ideaNudges)
    .values({ week, ...row, createdAt: now })
    .onConflictDoUpdate({ target: schema.ideaNudges.week, set: row })
    .run();
}

export function setNudge(db: Db, week: string, patch: { index?: number; status?: Nudge["status"] }): void {
  db.update(schema.ideaNudges)
    .set({
      ...(patch.index !== undefined ? { idx: patch.index } : {}),
      ...(patch.status ? { status: patch.status } : {}),
      updatedAt: nowIso(),
    })
    .where(eq(schema.ideaNudges.week, week))
    .run();
}

/* ---------- nutrition (Health only, never changes a day's result) ---------- */

const TARGETS_KEY = "nutrition_targets";

export function getTargets(db: Db): NutritionTargets {
  const raw = getSetting(db, TARGETS_KEY);
  if (!raw) return { ...DEFAULT_TARGETS };
  try {
    return { ...DEFAULT_TARGETS, ...(JSON.parse(raw) as Partial<NutritionTargets>) };
  } catch {
    return { ...DEFAULT_TARGETS };
  }
}
export function saveTargets(db: Db, t: NutritionTargets): NutritionTargets {
  setSetting(db, TARGETS_KEY, JSON.stringify(t));
  return t;
}

/** Every meal, oldest first. */
export function listMeals(db: Db): Meal[] {
  return db
    .select({
      id: schema.meals.id,
      date: schema.meals.date,
      at: schema.meals.at,
      name: schema.meals.name,
      kcal: schema.meals.kcal,
      protein: schema.meals.protein,
      carbs: schema.meals.carbs,
      fat: schema.meals.fat,
      estimate: schema.meals.estimate,
    })
    .from(schema.meals)
    .orderBy(asc(schema.meals.date), asc(schema.meals.at), asc(schema.meals.id))
    .all();
}
export function getMeal(db: Db, id: number): Meal | undefined {
  return listMeals(db).find((m) => m.id === id);
}
export function addMeal(db: Db, m: MealInput): number {
  return db
    .insert(schema.meals)
    .values({ ...m, createdAt: nowIso() })
    .returning({ id: schema.meals.id })
    .get().id;
}
export function updateMeal(db: Db, id: number, m: MealInput): boolean {
  return db.update(schema.meals).set(m).where(eq(schema.meals.id, id)).run().changes > 0;
}
export function deleteMeal(db: Db, id: number): boolean {
  return db.delete(schema.meals).where(eq(schema.meals.id, id)).run().changes > 0;
}

/** Water by day, in millilitres. */
export function listWater(db: Db): Map<string, number> {
  return new Map(
    db
      .select()
      .from(schema.water)
      .all()
      .map((r) => [r.date, r.ml]),
  );
}
export function setWater(db: Db, date: string, ml: number): void {
  if (ml <= 0) {
    db.delete(schema.water).where(eq(schema.water.date, date)).run();
    return;
  }
  db.insert(schema.water)
    .values({ date, ml, updatedAt: nowIso() })
    .onConflictDoUpdate({ target: schema.water.date, set: { ml, updatedAt: nowIso() } })
    .run();
}

/* ---------- monthly challenge ---------- */

export function getChallenge(db: Db, month: string): Challenge | undefined {
  const r = db.select().from(schema.challenges).where(eq(schema.challenges.month, month)).get();
  return r
    ? { month: r.month, kind: r.kind, target: r.target, exercise: r.exercise, source: r.source, note: r.note }
    : undefined;
}

/** Save a month's goal, replacing the one there. */
export function saveChallenge(db: Db, c: Challenge): Challenge {
  const now = nowIso();
  const row = {
    kind: c.kind,
    target: c.target,
    exercise: c.exercise,
    source: c.source,
    note: c.note,
    updatedAt: now,
  };
  db.insert(schema.challenges)
    .values({ month: c.month, ...row, createdAt: now })
    .onConflictDoUpdate({ target: schema.challenges.month, set: row })
    .run();
  return getChallenge(db, c.month)!;
}

/** Save Stack's suggestion only if the month has no goal yet; returns the month's goal either way. */
export function ensureChallenge(db: Db, c: Challenge): Challenge {
  db.insert(schema.challenges)
    .values({ ...c, createdAt: nowIso(), updatedAt: nowIso() })
    .onConflictDoNothing()
    .run();
  return getChallenge(db, c.month)!;
}

/** The logical day each content idea still in Posted was moved there (4 AM cutoff). */
export function postedDays(db: Db): string[] {
  return db
    .select({ at: schema.ideas.usedAt })
    .from(schema.ideas)
    .where(and(eq(schema.ideas.tag, "content"), eq(schema.ideas.stage, "posted")))
    .all()
    .flatMap((r) => (r.at ? [logicalToday(new Date(r.at))] : []));
}

/**
 * A month's challenge card as of today. The current month gets Stack's suggestion (from last month's
 * days) the first time it's asked for; a past month with no goal returns undefined.
 */
export function challengeFor(db: Db, month: string, today: string): ChallengeView | undefined {
  const all = monthDays(month);
  const start = startDate(db, today);
  let c = getChallenge(db, month);
  if (!c && month === monthOf(today)) {
    const prevFirst = `${monthOf(addDays(all[0]!, -1))}-01`;
    const prevLast = addDays(all[0]!, -1);
    const from = prevFirst < start ? start : prevFirst;
    const before =
      from <= prevLast ? dayViews(loadDays(db, from, prevLast), start, today, from, prevLast) : [];
    c = ensureChallenge(db, suggestChallenge(month, before));
  }
  if (!c) return undefined;
  const last = all.at(-1)! < today ? all.at(-1)! : today;
  const views = all[0]! <= last ? dayViews(loadDays(db, all[0], last), start, today, all[0]!, last) : [];
  return challengeView(c, { views, posts: postedDays(db), workouts: listWorkouts(db) }, today);
}

/* ---------- finished Claude threads (a record only) ---------- */

/**
 * Save the threads read from one project. Each lands on the day it finished; the same thread read
 * again updates its row. Nothing is ever deleted, so past days keep what they had. Threads with no
 * finish time go on the last day read. Returns how many rows are new.
 */
export function saveThreads(
  db: Db,
  read: { projectId: string; days: readonly string[]; readAt: string; threads: readonly ClaudeThread[] },
): number {
  const updatedAt = nowIso();
  return db.transaction((tx) => {
    const size = () => tx.select({ n: count() }).from(schema.claudeThreads).get()!.n;
    const before = size();
    const T = schema.claudeThreads;
    const lastOn = (times: readonly string[], date: string) =>
      Math.max(...times.filter((x) => threadDate(x) === date).map((x) => Date.parse(x)));
    for (const { times, ...t } of read.threads) {
      const saved = tx.select().from(T).where(eq(T.id, t.id)).all();
      const row = { ...t, times: JSON.stringify(times), updatedAt };
      // an open thread is on every day it was worked on, unless a newer read already has it finished
      const dates = t.open
        ? read.days.filter((d) => {
            const last = lastOn(times, d);
            const done = saved.find((s) => s.date === d)?.resolvedAt;
            return Number.isFinite(last) && !(done && Date.parse(done) >= last);
          })
        : [t.resolvedAt ? threadDate(t.resolvedAt) : read.days.at(-1)!];
      for (const date of dates)
        tx.insert(T)
          .values({ date, ...row })
          .onConflictDoUpdate({ target: [T.date, T.id], set: row })
          .run();
      // finished since: the days it was left open now say when
      const { resolvedAt } = t;
      if (resolvedAt)
        for (const s of saved)
          if (s.open && lastOn(JSON.parse(s.times) as string[], s.date) <= Date.parse(resolvedAt))
            tx.update(T)
              .set({ open: false, resolvedAt, title: t.title, updatedAt })
              .where(and(eq(T.id, s.id), eq(T.date, s.date), eq(T.open, true)))
              .run();
    }
    for (const date of read.days)
      tx.insert(schema.threadReads)
        .values({ date, projectId: read.projectId, readAt: read.readAt })
        .onConflictDoUpdate({
          target: [schema.threadReads.date, schema.threadReads.projectId],
          set: { readAt: read.readAt },
          setWhere: lte(schema.threadReads.readAt, read.readAt),
        })
        .run();
    return size() - before;
  });
}

/** A day's threads, and when they were last read (null: that day hasn't been read). */
export function threadsOn(db: Db, date: string): { threads: ClaudeThread[]; readAt: string | null } {
  const threads = db
    .select()
    .from(schema.claudeThreads)
    .where(eq(schema.claudeThreads.date, date))
    .all()
    .map(({ date: _date, updatedAt: _updatedAt, times, ...t }) => ({
      ...t,
      times: JSON.parse(times) as string[],
    }));
  const read = db
    .select()
    .from(schema.threadReads)
    .where(eq(schema.threadReads.date, date))
    .orderBy(desc(schema.threadReads.readAt))
    .get();
  return { threads, readAt: read?.readAt ?? null };
}
