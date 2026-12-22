import {
  RULES,
  briefDue,
  computeStats,
  dayViews,
  logicalToday,
  monthOf,
  morningBrief,
  restCreditsUsed,
  shieldCall,
  weekendShield,
  type BriefKind,
} from "@stack/core";
import { challengeFor, desc, eq, getPlan, loadDays, schema, startDate, type Db } from "@stack/db";
import { ensureTopic, sendNtfy, type Sender } from "./lastcall.js";

/**
 * The 9 AM morning brief and the Friday 5 PM weekend shield, sent to the same ntfy topic as Last call.
 * Each is sent at most once a day.
 */
const JOB = "brief";

function alreadySent(db: Db, date: string, kind: BriefKind): boolean {
  return db
    .select({ note: schema.jobRuns.note })
    .from(schema.jobRuns)
    .where(eq(schema.jobRuns.job, JOB))
    .orderBy(desc(schema.jobRuns.id))
    .limit(10)
    .all()
    .some((r) => r.note === `${date} ${kind}: sent`);
}

export interface BriefOptions {
  now?: Date;
  send?: Sender;
  /** send this kind now, whatever the time (for a test) */
  force?: BriefKind;
}

/** One run: works out what's due, sends at most one message, and records it. */
export async function runBrief(db: Db, opts: BriefOptions = {}): Promise<string> {
  const now = opts.now ?? new Date();
  const kind = opts.force ?? briefDue(now);
  if (!kind) return "not time yet";
  const today = logicalToday(now);
  if (!opts.force && alreadySent(db, today, kind)) return `${today} ${kind}: already sent`;

  const logs = loadDays(db);
  const start = startDate(db, today);
  const views = start <= today ? dayViews(logs, start, today, start, today) : [];
  const month = [...logs.values()].filter((l) => monthOf(l.date) === monthOf(today));
  const restLeft = Math.max(0, RULES.restDaysPerMonth - restCreditsUsed(month, today));
  const msg =
    kind === "morning"
      ? morningBrief({
          today,
          views,
          stats: computeStats(logs, start, today),
          plan: getPlan(db, today),
          restLeft,
          challenge: challengeFor(db, monthOf(today), today),
        })
      : shieldCall(weekendShield(views, today), restLeft);

  const note = (s: string) => `${today} ${kind}: ${s}`;
  const record = (ok: boolean, n: string) =>
    db
      .insert(schema.jobRuns)
      .values({ job: JOB, startedAt: now.toISOString(), finishedAt: new Date().toISOString(), ok, note: n })
      .run();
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
