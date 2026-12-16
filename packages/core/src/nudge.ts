/**
 * Idea to Making nudge: once a week Stack picks one content idea from the vault and hands it a first
 * step, so ideas actually move to Making. Claude picks and writes the step; code decides which ideas
 * can be picked and keeps the state. Words only: nothing here touches a day's result.
 */
import { addDays, dateOf, weekStart } from "./dates.js";
import type { Idea } from "./ideas.js";

export interface NudgePick {
  ideaId: number;
  /** one small first step, in Siddh's voice */
  step: string;
}

export type NudgeStatus = "open" | "accepted" | "skipped";

export interface Nudge {
  /** the week's Monday */
  week: string;
  /** best first; Swap moves to the next one */
  picks: NudgePick[];
  index: number;
  status: NudgeStatus;
  /** "claude", or "auto" when Claude couldn't run */
  source: "claude" | "auto";
}

export const NUDGE_RULES = { picks: 3, maxStep: 140, poolForPrompt: 60 } as const;

/** Ideas that can be picked: content, still at the Idea stage. */
export const nudgePool = (ideas: Idea[]): Idea[] =>
  ideas.filter((i) => i.tag === "content" && i.stage === "idea" && !i.used);

/**
 * Which week to pick for right now: the current week, or next week from 11 PM Sunday, so the pick is
 * there when Monday starts (the Sunday-night job runs at 11:30 PM).
 */
export function nudgeWeek(today: string, hour: number): string {
  const mon = weekStart(today);
  return dateOf(today).getDay() === 0 && hour >= 23 ? addDays(mon, 7) : mon;
}

/** The pick showing now, skipping any idea that moved on (made, posted, deleted) since. */
export function currentPick(n: Nudge, ideas: Idea[]): { pick: NudgePick; idea: Idea; left: number } | null {
  const pool = new Map(nudgePool(ideas).map((i) => [i.id, i]));
  const live = n.picks.filter((p) => pool.has(p.ideaId));
  if (!live.length) return null;
  const at = n.picks[n.index % n.picks.length];
  const pick = at && pool.has(at.ideaId) ? at : live[0]!;
  return { pick, idea: pool.get(pick.ideaId)!, left: live.length };
}

const cut = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** The prompt: pick the ideas most worth making this week and write each one first step. */
export function nudgePrompt(pool: Idea[]): string {
  const list = [...pool]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(-NUDGE_RULES.poolForPrompt)
    .map(
      (i) =>
        `- id ${i.id} (saved ${i.date}): ${cut(i.text, 200)}${i.details ? ` | notes: ${cut(i.details, 300)}` : ""}`,
    );
  return [
    "Siddh makes short-form video as SiddhScripted: sports and sports-betting culture comedy for guys",
    "18-24 who talk picks in the group chat. Mostly sports, some betting humour (as a self-roast, never a",
    "strategy). Montreal first. Test for every video: would he send it to the group chat?",
    "",
    "These are his content ideas that haven't been started yet:",
    ...list,
    "",
    `Pick the ${NUDGE_RULES.picks} best ones to start this week, best first: the one most likely to land and`,
    "easiest to get going. For each, write ONE first step he can do in under 30 minutes today",
    "(write the 3-second hook, film a rough take, pull 3 clips, draft the on-screen text...).",
    `Each step under ${NUDGE_RULES.maxStep} characters, in his voice: casual, like texting the boys, a`,
    "little funny, plain words. No emoji, no em dashes, no hashtags, no corporate words.",
    "",
    'Reply with JSON only: [{"id": 12, "step": "..."}, ...]',
  ].join("\n");
}

/** Read Claude's reply. Keeps only real ids from the pool and usable steps. Null if nothing usable. */
export function parseNudge(reply: string, pool: Idea[]): NudgePick[] | null {
  const m = reply.match(/\[[\s\S]*\]/);
  if (!m) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(m[0]);
  } catch {
    return null;
  }
  if (!Array.isArray(raw)) return null;
  const ids = new Set(pool.map((i) => i.id));
  const out: NudgePick[] = [];
  for (const r of raw as { id?: unknown; step?: unknown }[]) {
    const id = Number(r?.id);
    const step = typeof r?.step === "string" ? cut(r.step.replace(/[—–]/g, ","), NUDGE_RULES.maxStep) : "";
    if (!ids.has(id) || !step || out.some((p) => p.ideaId === id)) continue;
    out.push({ ideaId: id, step });
    if (out.length === NUDGE_RULES.picks) break;
  }
  return out.length ? out : null;
}

/** When Claude can't run: the oldest waiting ideas, with a plain first step. */
export function autoNudge(pool: Idea[]): NudgePick[] {
  return [...pool]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id))
    .slice(0, NUDGE_RULES.picks)
    .map((i) => ({
      ideaId: i.id,
      step: "Write the first line you'd say on camera, then film one rough take.",
    }));
}

/** The idea's description once it moves to Making: the first step on top, the old notes kept. */
export const withFirstStep = (details: string, step: string): string =>
  [`First step: ${step}`, details.trim()].filter(Boolean).join("\n\n");
