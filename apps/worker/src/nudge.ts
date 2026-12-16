import { autoNudge, logicalToday, nudgePool, nudgePrompt, nudgeWeek, parseNudge } from "@stack/core";
import { getNudge, listIdeas, saveNudge, type Db } from "@stack/db";
import { claudeText, type TextWriter } from "./summary.js";

export interface NudgeRun {
  week: string;
  /** what happened, in a few words */
  note: string;
}

/**
 * Pick this week's idea to move to Making (from 11 PM Sunday, next week's). Once per week; `force`
 * picks again. Claude picks and writes the first step; if it can't, the oldest ideas get a plain step.
 */
export async function writeNudge(
  db: Db,
  opts: { now?: Date; writer?: TextWriter; force?: boolean } = {},
): Promise<NudgeRun> {
  const now = opts.now ?? new Date();
  const week = nudgeWeek(logicalToday(now), now.getHours());
  if (!opts.force && getNudge(db, week)) return { week, note: "already picked" };
  const pool = nudgePool(listIdeas(db));
  if (!pool.length) return { week, note: "no content ideas waiting" };
  try {
    const picks = parseNudge(await (opts.writer ?? claudeText(180_000))(nudgePrompt(pool)), pool);
    if (!picks) throw new Error("Claude's pick wasn't usable");
    saveNudge(db, week, picks, "claude");
    return { week, note: `picked ${picks.length} by Claude` };
  } catch (e) {
    saveNudge(db, week, autoNudge(pool), "auto");
    return { week, note: `picked oldest (${(e as Error).message})` };
  }
}
