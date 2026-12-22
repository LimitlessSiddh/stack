import { spawnSync } from "node:child_process";
import { z } from "zod";
import { THREAD_RULES, daysBetween, isDateKey, threadDate, threadProblem } from "@stack/core";
import { eq, getSetting, jobRuns, saveThreads, setSetting, type Db } from "@stack/db";
import { backup } from "./backup.js";

/**
 * Picks up Claude threads for the Today page: the finished ones, and the ones still open.
 *
 * Only Claude can see when a thread was resolved, and this Mac is often asleep at night, so the work is
 * split. A scheduled Claude task reads each project's threads at 12:45 AM and saves one JSON file per
 * project per day on the private `threads-data` branch. This job runs whenever the Mac is awake and
 * copies new files into the database. Plain code, no Claude, and safe to run any number of times.
 */
const REPO = "LimitlessSiddh/stack";
export const THREADS_BRANCH = "threads-data";
const SEEN = "threads_seen";

const iso = z.iso.datetime({ offset: true });
const dateKey = z.string().refine(isDateKey, "not a real date");

const ThreadSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().trim().min(1).max(THREAD_RULES.maxTitle),
  startedAt: iso.nullable(),
  resolvedAt: iso.nullable(),
  times: z.array(iso).max(5000),
  open: z.boolean().default(false),
});

/** What the scheduled Claude task saves. `from` and `to` are the days it read, 4 AM to 4 AM. */
const FileSchema = z.object({
  v: z.literal(1),
  project: z.string().trim().min(1).max(100),
  projectId: z.string().min(1).max(200),
  from: dateKey,
  to: dateKey,
  readAt: iso,
  threads: z.array(z.unknown()),
});

export interface StoredFile {
  path: string;
  /** changes whenever the content does */
  sha: string;
  text: () => string;
}
/** Lists the saved files. Swapped out in tests. */
export type ThreadSource = () => StoredFile[];

function gh(path: string, raw = false): string {
  const r = spawnSync(
    "gh",
    ["api", ...(raw ? ["-H", "Accept: application/vnd.github.raw"] : []), `repos/${REPO}/${path}`],
    { encoding: "utf8", timeout: 20_000, maxBuffer: 20_000_000 },
  );
  if (r.status !== 0) throw new Error((r.stderr || r.error?.message || "gh failed").trim().split("\n")[0]);
  return r.stdout;
}

export const githubFiles: ThreadSource = () => {
  const tree = JSON.parse(gh(`git/trees/${THREADS_BRANCH}?recursive=1`)) as {
    tree: { path: string; type: string; sha: string }[];
  };
  return tree.tree
    .filter((f) => f.type === "blob" && f.path.endsWith(".json"))
    .map((f) => ({ path: f.path, sha: f.sha, text: () => gh(`git/blobs/${f.sha}`, true) }));
};

/** One file's text to threads that can be saved, and what was wrong with the rest. */
export function readThreadFile(text: string) {
  const f = FileSchema.parse(JSON.parse(text));
  const days = daysBetween(f.from, f.to);
  if (!days.length || days.length > 31) throw new Error("its days don't add up");
  const problems: string[] = [];
  const threads = f.threads.flatMap((raw) => {
    const p = ThreadSchema.safeParse(raw);
    if (!p.success) {
      problems.push(`a thread has a bad ${p.error.issues[0]!.path.join(".") || "shape"}`);
      return [];
    }
    const t = { ...p.data, project: f.project, projectId: f.projectId };
    const outside = t.resolvedAt && !days.includes(threadDate(t.resolvedAt));
    const idle = t.open && !t.times.some((x) => days.includes(threadDate(x)));
    const wrong = outside
      ? "finished on a day that wasn't read"
      : idle
        ? "is open but has no messages on the days read"
        : threadProblem(t, f.readAt);
    if (wrong) problems.push(`"${t.title}" ${wrong}`);
    return wrong ? [] : [t];
  });
  return { projectId: f.projectId, days, readAt: f.readAt, threads, problems };
}

export interface ThreadsRun {
  /** files read this time */
  files: number;
  added: number;
  problems: string[];
  note: string;
}

/** Copy files not seen before into the database. Backs up first, and only when there's something to save. */
export async function pullThreads(
  db: Db,
  opts: { source?: ThreadSource; backup?: (db: Db) => Promise<string>; now?: Date } = {},
): Promise<ThreadsRun> {
  const files = (opts.source ?? githubFiles)();
  const seen = new Set(JSON.parse(getSetting(db, SEEN) ?? "[]") as string[]);
  // oldest first, so when two files hold the same thread the newest read wins
  const fresh = files.filter((f) => !seen.has(f.sha)).sort((a, b) => a.path.localeCompare(b.path));
  if (!fresh.length) return { files: 0, added: 0, problems: [], note: "nothing new" };

  const startedAt = (opts.now ?? new Date()).toISOString();
  const id = db.insert(jobRuns).values({ job: "threads", startedAt }).returning({ id: jobRuns.id }).get().id;
  const problems: string[] = [];
  const reads: ReturnType<typeof readThreadFile>[] = [];
  for (const f of fresh) {
    let text: string;
    try {
      text = f.text();
    } catch (e) {
      // not marked as seen, so the next run tries again
      problems.push(`${f.path}: ${(e as Error).message}`);
      continue;
    }
    // a file that can't be used is looked at again only when its content changes
    seen.add(f.sha);
    try {
      const read = readThreadFile(text);
      reads.push(read);
      problems.push(...read.problems);
    } catch (e) {
      problems.push(
        `${f.path}: ${e instanceof z.ZodError ? "not the expected format" : (e as Error).message}`,
      );
    }
  }
  if (reads.length) await (opts.backup ?? backup)(db);
  const added = reads.reduce((n, r) => n + saveThreads(db, r), 0);
  const live = new Set(files.map((f) => f.sha));
  setSetting(db, SEEN, JSON.stringify([...seen].filter((s) => live.has(s))));
  const note = [`${added} new from ${fresh.length} file${fresh.length === 1 ? "" : "s"}`, ...problems].join(
    "; ",
  );
  db.update(jobRuns)
    .set({ finishedAt: new Date().toISOString(), ok: !problems.length, note })
    .where(eq(jobRuns.id, id))
    .run();
  return { files: fresh.length, added, problems, note };
}
