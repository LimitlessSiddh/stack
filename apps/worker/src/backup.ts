import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { keyOf } from "@stack/core";
import { REPO_ROOT, type Db } from "@stack/db";

export const BACKUP_DIR = resolve(REPO_ROOT, "data/backups");

/** A consistent copy of the database (safe while the app is running). Keeps the newest `keep`. */
export async function backup(db: Db, dir = BACKUP_DIR, keep = 30, now = new Date()): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `stack-${keyOf(now)}.db`);
  await db.$client.backup(file);
  const old = readdirSync(dir)
    .filter((f) => /^stack-\d{4}-\d{2}-\d{2}\.db$/.test(f))
    .sort()
    .reverse()
    .slice(keep);
  for (const f of old) rmSync(join(dir, f));
  return file;
}
