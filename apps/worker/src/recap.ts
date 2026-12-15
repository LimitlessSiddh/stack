import {
  activityMap,
  addDays,
  contentHash,
  dateOf,
  dayViews,
  exerciseInfo,
  logicalToday,
  parseRecap,
  recapPrompt,
  recapWeeks,
  weekEffort,
  type ClaudeSession,
  type RecapDay,
} from "@stack/core";
import {
  getRecap,
  listFocusActivities,
  listFocusSessions,
  listIdeas,
  listWorkouts,
  loadDays,
  saveRecap,
  startDate,
  type Db,
} from "@stack/db";
import { readClaudeWork, withPrTitles } from "./claude-work.js";
import { claudeText, type TextWriter } from "./summary.js";

/** Reads the Claude work for a window. Swapped out in tests. */
export type WorkReader = (from: Date, to: Date) => ClaudeSession[];

const defaultWork: WorkReader = (from, to) => withPrTitles(readClaudeWork(from, to));

/** Fingerprint of the week's days. A day fixed after the recap means write it again. */
export function weekHash(db: Db, week: string): string {
  const logs = loadDays(db, week, addDays(week, 6));
  return [...logs.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => `${l.date}:${contentHash(l)}`)
    .join("|");
}

/** Everything Stack recorded that week, day by day. */
export function stackDays(db: Db, week: string, start: string, today: string): RecapDay[] {
  const end = addDays(week, 6);
  const logs = loadDays(db, week, end);
  const ideas = listIdeas(db).filter((i) => i.date >= week && i.date <= end);
  const workouts = listWorkouts(db).filter((w) => w.date >= week && w.date <= end);
  const names = activityMap(listFocusActivities(db, { archived: true }));
  const focus = listFocusSessions(db).filter((s) => s.date >= week && s.date <= end);
  return dayViews(logs, start, today, week, end).map((v) => ({
    date: v.date,
    log: v.log ?? undefined,
    result: v.result,
    ideas: ideas.filter((i) => i.date === v.date).map((i) => i.text),
    workouts: workouts
      .filter((w) => w.date === v.date)
      .map(
        (w) =>
          `${w.name || "Workout"}, ${w.minutes} min${w.exercises.length ? `: ${w.exercises.map((e) => exerciseInfo(e.exercise, e.muscle).name).join(", ")}` : ""}`,
      ),
    focus: focus
      .filter((s) => s.date === v.date)
      .map((s) => `${names.get(s.activity)?.name ?? s.activity} ${s.minutes} min`),
  }));
}

export interface RecapRun {
  written: string[];
  problem: string | null;
}

/**
 * Write the weekly recap. With no weeks given it does what's due (recapWeeks): this week from 11 PM
 * Sunday, and last week if it has none yet or its days changed since.
 */
export async function writeRecaps(
  db: Db,
  opts: { now?: Date; writer?: TextWriter; work?: WorkReader; weeks?: string[]; force?: boolean } = {},
): Promise<RecapRun> {
  const now = opts.now ?? new Date();
  const today = logicalToday(now);
  const start = startDate(db, today);
  const writer = opts.writer ?? claudeText(240_000);
  const work = opts.work ?? defaultWork;
  const run: RecapRun = { written: [], problem: null };
  for (const week of opts.weeks ?? recapWeeks(today, now.getHours(), start)) {
    const hash = weekHash(db, week);
    if (!opts.force && getRecap(db, week)?.hash === hash) continue;
    const logs = loadDays(db, addDays(week, -1), addDays(week, 7));
    // Claude work counts by the same 4 AM day line as Stack: Monday 4 AM to the next Monday 4 AM
    const from = dateOf(week);
    from.setHours(4);
    const to = dateOf(addDays(week, 7));
    to.setHours(4);
    try {
      const reply = await writer(
        recapPrompt({
          week,
          effort: weekEffort(logs, start, today, week),
          days: stackDays(db, week, start, today),
          work: work(from, to > now ? now : to),
        }),
      );
      const recap = parseRecap(reply);
      if (!recap) throw new Error("Claude's recap reply wasn't usable");
      saveRecap(db, week, recap, hash);
      run.written.push(week);
    } catch (e) {
      // no fallback text: a recap is only worth having in Siddh's voice. The next run tries again.
      run.problem = (e as Error).message;
      break;
    }
  }
  return run;
}
