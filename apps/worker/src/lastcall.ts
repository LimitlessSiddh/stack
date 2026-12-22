import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  RULES,
  callDue,
  lastCall,
  liveMinutes,
  logicalToday,
  monthOf,
  restCreditsUsed,
  type CallKind,
  type LastCall,
} from "@stack/core";
import {
  REPO_ROOT,
  desc,
  eq,
  getSetting,
  getTimer,
  loadDay,
  loadDays,
  schema,
  setSetting,
  type Db,
} from "@stack/db";

/**
 * Sends Last call to your phone through ntfy (free app, no account): https://ntfy.sh
 * The topic is a long random name kept in settings, so only you can read it.
 */
export const NTFY_SERVER = "https://ntfy.sh";
const TOPIC_KEY = "ntfy_topic";
const JOB = "lastcall";
const ICON = join(REPO_ROOT, "apps/worker/assets/stack-icon.png");

export type Sender = (topic: string, msg: LastCall) => Promise<void>;

/** Posts the message with Stack's icon attached, so it shows next to the text on the phone. */
export const sendNtfy: Sender = async (topic, msg) => {
  const q = new URLSearchParams({ title: msg.title, message: msg.body, filename: "stack.png" });
  const res = await fetch(`${NTFY_SERVER}/${topic}?${q}`, { method: "PUT", body: readFileSync(ICON) });
  if (!res.ok) throw new Error(`ntfy said ${res.status}: ${(await res.text()).slice(0, 200)}`);
};

/** The phone topic, made once. */
export function ensureTopic(db: Db): string {
  let t = getSetting(db, TOPIC_KEY);
  if (!t) {
    t = `stack-${randomBytes(12).toString("hex")}`;
    setSetting(db, TOPIC_KEY, t);
  }
  return t;
}

/** Was this call (or the final one, which comes after it) already sent for this day? */
function alreadySent(db: Db, date: string, kind: CallKind): boolean {
  const runs = db
    .select({ note: schema.jobRuns.note })
    .from(schema.jobRuns)
    .where(eq(schema.jobRuns.job, JOB))
    .orderBy(desc(schema.jobRuns.id))
    .limit(10)
    .all();
  const kinds: CallKind[] = kind === "first" ? ["first", "final"] : ["final"];
  return runs.some((r) => kinds.some((k) => r.note === `${date} ${k}: sent`));
}

export interface CallOptions {
  now?: Date;
  send?: Sender;
  /** send today's message now, whatever the time (for a test) */
  force?: boolean;
}

/** One run: works out what's due, sends at most one message, and records it. Returns what happened. */
export async function runLastCall(db: Db, opts: CallOptions = {}): Promise<string> {
  const now = opts.now ?? new Date();
  const kind = callDue(now) ?? (opts.force ? "first" : null);
  if (!kind) return "not time yet";
  const date = logicalToday(now);
  if (!opts.force && alreadySent(db, date, kind)) return `${date} ${kind}: already sent`;
  const used = restCreditsUsed(loadDays(db, `${monthOf(date)}-01`, `${monthOf(date)}-31`).values(), date);
  const msg = lastCall(
    date,
    loadDay(db, date),
    kind,
    Math.max(0, RULES.restDaysPerMonth - used),
    now,
    liveMinutes(getTimer(db), date, now),
  );
  const note = (s: string) => `${date} ${kind}: ${s}`;
  const record = (ok: boolean, n: string) =>
    db
      .insert(schema.jobRuns)
      .values({ job: JOB, startedAt: now.toISOString(), finishedAt: new Date().toISOString(), ok, note: n })
      .run();

  if (!msg) {
    record(true, note("nothing to send"));
    return note("nothing to send (won or rest day)");
  }
  try {
    await (opts.send ?? sendNtfy)(ensureTopic(db), msg);
  } catch (e) {
    record(false, note(`failed: ${(e as Error).message}`));
    throw e;
  }
  const done = opts.force ? "test sent" : "sent";
  record(true, note(done));
  return `${note(done)}\n${msg.title}\n${msg.body}`;
}
