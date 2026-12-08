import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { and, asc, count, desc, eq, gte, lte } from "drizzle-orm";
import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { syncStage, type DayLog, type Entry, type Idea, type IdeaPatch, type IdeaTag } from "@stack/core";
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

export function setRest(db: Db, date: string, reason: string | null, opts: { edited: boolean }): void {
  const now = nowIso();
  db.insert(schema.days)
    .values({ date, rest: reason, updatedAt: now, editedAt: opts.edited ? now : null })
    .onConflictDoUpdate({
      target: schema.days.date,
      set: { rest: reason, updatedAt: now, ...(opts.edited ? { editedAt: now } : {}) },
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
