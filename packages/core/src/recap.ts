/**
 * The weekly recap: written by Claude every Sunday night from two things only.
 *   1. What Stack recorded each day that week (pillars, diary, nightly bullets, ideas, workouts, focus).
 *   2. The work Siddh did with Claude that week (Claude Code sessions on the Mac and the PRs they opened).
 * The week's record and hours are decided in code (journey.ts weekEffort) and handed to Claude as fixed
 * facts. The recap is words only.
 */
import { addDays, dateOf, weekStart } from "./dates.js";
import { JOURNEY_RULES, weekLabel, weekRange, type WeekEffort } from "./journey.js";
import { factBullets, winRules } from "./summary.js";
import type { DayLog, DayResult } from "./types.js";

/** A saved recap: title, what went well, what didn't, tips for next week, worked on, shipped. */
export interface WeekRecap {
  /** the week's Monday */
  week: string;
  title: string;
  /** what I did good, 2 to 3 sentences */
  good: string;
  /** what I did bad, 2 to 3 sentences */
  bad: string;
  /** what to focus on next week and which mistakes not to repeat, 2 to 4 short lines */
  tips: string[];
  themes: string[];
  shipped: string[];
  /** the project each shipped line belongs to, same order as shipped; "" when it has none */
  shippedIn: string[];
  createdAt: string;
  updatedAt: string;
}

export type RecapText = Pick<
  WeekRecap,
  "title" | "good" | "bad" | "tips" | "themes" | "shipped" | "shippedIn"
>;

export interface RecapDay {
  log: DayLog | undefined;
  date: string;
  result: DayResult;
  ideas: string[];
  workouts: string[];
  focus: string[];
}

/** One Claude Code session (or project thread) that week, read from the Mac's local transcripts. */
export interface ClaudeSession {
  /** the folder it ran in, e.g. "stack" */
  project: string;
  /** days it was active, YYYY-MM-DD */
  days: string[];
  minutes: number;
  /** the task it was given (a project thread's brief), when there is one */
  task: string;
  /** what Siddh typed, word for word, oldest first */
  said: string[];
  prs: { url: string; title: string; merged: boolean }[];
}

export interface RecapFacts {
  week: string;
  effort: WeekEffort;
  days: RecapDay[];
  work: ClaudeSession[];
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const cut = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const RESULT: Partial<Record<DayResult, string>> = {
  won: "WON",
  lost: "LOST",
  nolog: "LOST (nothing logged)",
  rest: "REST DAY",
  live: "in progress",
  before: "before the journey started",
};

// ponytail: hard cap so a huge week can't blow past the CLI's argument limit; trims Claude work first
const MAX_PROMPT = 60_000;

function dayBlock(d: RecapDay): string[] {
  const out = [`${DOW[dateOf(d.date).getDay()]} ${d.date}: ${RESULT[d.result] ?? d.result}`];
  if (d.log) {
    out.push(...factBullets(d.log).map((b) => `  - ${b}`));
    if (d.log.diary.trim()) out.push(`  - Diary (his words): """${cut(d.log.diary, 1500)}"""`);
    if (d.log.summary?.length) out.push(`  - Nightly summary: ${d.log.summary.join(" ")}`);
  }
  for (const w of d.workouts) out.push(`  - Workout: ${w}`);
  for (const f of d.focus) out.push(`  - Focus: ${f}`);
  for (const i of d.ideas) out.push(`  - Idea saved: ${cut(i, 200)}`);
  return out;
}

function sessionBlock(s: ClaudeSession): string[] {
  const out = [`- [${s.project}] ${s.days.map((d) => DOW[dateOf(d).getDay()]).join("/")}, ~${s.minutes} min`];
  if (s.task) out.push(`  Task: ${cut(s.task, 300)}`);
  for (const q of s.said.slice(0, 4)) out.push(`  Siddh: "${cut(q, 200)}"`);
  for (const p of s.prs) out.push(`  PR ${p.merged ? "merged" : "opened"}: ${p.title || p.url}`);
  return out;
}

/** The prompt for the Sunday recap. Numbers are facts from code; Claude only writes words. */
export function recapPrompt(f: RecapFacts): string {
  const e = f.effort;
  const head = [
    "You write the weekly recap in Siddh's personal life log, Stack. He wins a day by doing all of:",
    // a week that crosses into 2027 is judged by its later days' rules in words; results are already decided
    `${winRules(addDays(f.week, 6))}.`,
    "",
    `Week: ${weekLabel(f.week)} (${weekRange(f.week)}, Monday to Sunday).`,
    `Record (decided in code, use exactly, never recompute): ${e.wins} won, ${e.losses} lost, ${e.rest} rest.`,
    `Work hours logged: ${e.workHours} of a ${e.hoursGoal} h goal.`,
    "",
    "WHAT STACK RECORDED, DAY BY DAY:",
    ...f.days.flatMap(dayBlock),
    "",
    "WORK HE DID WITH CLAUDE THIS WEEK (Claude Code sessions on his Mac, with his own messages):",
  ];
  const tail = [
    "",
    "Write the recap AS SIDDH, in first person, like he's texting a friend about his week.",
    "Voice: casual, plain words, short sentences, contractions. Copy how he actually talks in his diary and",
    "messages above. No em dashes, no emoji, no hype words (crushed, journey, momentum, leveled up, grind),",
    "no corporate words, no advice, nothing that sounds like an AI wrote it.",
    "Blend both sources: what he did each day in Stack and what he built or figured out with Claude.",
    "Be specific: name the real projects, numbers and moments. Only say what the facts above show.",
    "",
    "Reply with JSON only:",
    "{",
    '  "good": "what he did good this week, 2 to 3 sentences, real wins and specifics",',
    '  "bad": "what he did bad this week, 2 to 3 sentences, honest about misses, no beating himself up",',
    '  "tips": ["2 to 4 tips for next week, each one short line under 100 characters: what to focus on and',
    "  which of this week's mistakes not to repeat, tied to what actually happened (e.g. the day or pillar he",
    '  missed), plain and doable, written to himself"],',
    '  "themes": ["2 to 6 things he worked on, 1 to 4 words each"],',
    '  "shipped": [{"text": "one thing finished or merged this week, under 45 characters, only if the facts show it",',
    '  "project": "what it belongs to, 1 to 3 words. Use the exact words from themes when one fits, and give',
    '  related things the same project, so there are 2 to 6 projects in total"}],',
    `  "title": "written LAST, after good and bad: his title for the week, under ${JOURNEY_RULES.maxTitle} characters,`,
    "  no quotes. Name the 1 to 3 specific things he worked on or built that week, the real project and feature",
    "  names (made-up example of the shape: Shipped the podcast page and studied for the bio exam). Not the win/loss record, no numbers of days won or",
    '  lost, no vague words like solid week or grind. It must match what good and bad say and name only things they mention."',

    "}",
  ];
  const fixed = head.join("\n").length + tail.join("\n").length;
  const work: string[] = [];
  let used = fixed;
  // longest sessions first, so a cap drops the small stuff
  for (const s of [...f.work].sort((a, b) => b.minutes - a.minutes)) {
    const lines = sessionBlock(s);
    const size = lines.join("\n").length + 1;
    if (used + size > MAX_PROMPT) break;
    work.push(...lines);
    used += size;
  }
  if (!work.length) work.push("(none found)");
  return [...head, ...work, ...tail].join("\n");
}

const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
const list = (v: unknown, max: number, len: number) =>
  Array.isArray(v) ? [...new Set(v.map(clean).filter(Boolean))].slice(0, max).map((s) => cut(s, len)) : [];

/** Shipped lines with their project. A plain string (an older or sloppy reply) has no project. */
function shippedList(v: unknown): Pick<RecapText, "shipped" | "shippedIn"> {
  const out = new Map<string, string>();
  for (const x of Array.isArray(v) ? (v as unknown[]) : []) {
    const o = (typeof x === "object" && x !== null ? x : { text: x }) as Record<string, unknown>;
    const text = cut(clean(o.text), JOURNEY_RULES.maxItem);
    if (text && !out.has(text)) out.set(text, cut(clean(o.project), JOURNEY_RULES.maxTheme));
  }
  const rows = [...out].slice(0, JOURNEY_RULES.maxShipped);
  return { shipped: rows.map(([t]) => t), shippedIn: rows.map(([, p]) => p) };
}

/** Pull the recap out of Claude's reply, trimmed to what the Journey page can hold. Null if unusable. */
export function parseRecap(reply: string): RecapText | null {
  const m = reply.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
  const R = JOURNEY_RULES;
  const title = cut(clean(j.title).replace(/^["']|["']$/g, ""), R.maxTitle);
  const text = (v: unknown) => cut(clean(v).replace(/\s*[—–]\s*/g, ", "), R.maxSummary);
  const good = text(j.good);
  const bad = text(j.bad);
  const tips = list(j.tips, 4, R.maxItem);
  if (!title || !good || !bad || !tips.length) return null;
  return {
    title,
    good,
    bad,
    tips,
    themes: list(j.themes, 6, R.maxTheme),
    ...shippedList(j.shipped),
  };
}

export interface ShippedGroup {
  project: string;
  items: string[];
}

const key = (s: string) => s.toLowerCase();

/** "Flow: fixed the Board" under a project reads "Fixed the Board": the card already names it. */
const dropPrefix = (s: string) => {
  const m = s.match(/^[^:]{2,20}: (.+)$/);
  return m ? m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1) : s;
};

/**
 * What shipped, one group per project, biggest first. Catch-alls ("More on Stack") go last, then lines
 * with no project under "More". `also` is what he worked on that has no group of its own.
 */
export function shippedGroups(r: Pick<WeekRecap, "shipped" | "shippedIn" | "themes">): {
  groups: ShippedGroup[];
  also: string[];
} {
  const by = new Map<string, ShippedGroup>();
  const rest: string[] = [];
  r.shipped.forEach((text, i) => {
    const project = r.shippedIn[i] ?? "";
    if (!project) return void rest.push(text);
    const g = by.get(key(project)) ?? { project, items: [] };
    g.items.push(dropPrefix(text));
    by.set(key(project), g);
  });
  const catchAll = (g: ShippedGroup) => Number(/^more\b/i.test(g.project));
  const groups = [...by.values()].sort(
    (a, b) => catchAll(a) - catchAll(b) || b.items.length - a.items.length,
  );
  if (rest.length) groups.push({ project: "More", items: rest });
  return { groups, also: r.themes.filter((t) => !by.has(key(t))) };
}

/**
 * Which weeks the nightly run should recap: this week from 11 PM on its Sunday, and last week (a catch-up
 * when the Mac slept through Sunday night, or a redo when days changed after the recap).
 */
export function recapWeeks(today: string, hour: number, start: string): string[] {
  const mon = weekStart(today);
  const out = [addDays(mon, -7)];
  if (dateOf(today).getDay() === 0 && hour >= 23) out.push(mon);
  return out.filter((w) => w >= weekStart(start));
}
