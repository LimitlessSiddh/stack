/**
 * Focus: a stat on the Health page that levels up like a game skill. It grows two ways:
 *  - a work day (4+ hours, entries add up) is worth a full level, as it always was;
 *  - focus training (meditation, reading, a walk outside…) earns a little XP, capped each day.
 * 10 XP is one level, so a work day is exactly +1 level, the same as before training existed.
 * Focus points never change a day's win or loss. The time itself can: reading or journaling also goes
 * onto Mental, meditation onto Spiritual and a walk onto Physical (focusEntry). Pure functions, no I/O.
 */
import { addDays } from "./dates.js";
import { RULES, pillarsOn, totals } from "./rules.js";
import type { DayLog, Entry, Pillar } from "./types.js";

export const FOCUS_RULES = {
  /** capped like every other stat */
  maxLevel: 100,
  xpPerLevel: 10,
  /** a day with 4+ hours of work: one full level */
  workDayXp: 10,
  /** training: 1 XP for every 5 minutes, once the activity's minimum is met */
  minutesPerXp: 5,
  /** most XP training can add in one day (about 30 minutes), so work stays the main way to grow */
  dailyTrainingXp: 6,
  /** one session, in minutes */
  maxMinutes: 240,
  /** your own activities: their minimum, in minutes */
  minCustomMinutes: 5,
  maxCustomMinutes: 120,
  maxName: 30,
  maxCustom: 40,
  /** sessions can be logged for today or this many days back */
  backDays: 1,
} as const;

export interface FocusActivity {
  /** a built-in id ("reading") or "c:<name>" for your own */
  id: string;
  name: string;
  /** a session shorter than this earns no XP */
  minMinutes: number;
  custom?: boolean;
  /** the daily win a session also counts toward; none for work sprints and your own activities */
  pillar?: Exclude<Pillar, "work">;
}

/** Quick options, each backed by research. See the PR for sources. */
export const FOCUS_ACTIVITIES: readonly FocusActivity[] = [
  { id: "meditation", name: "Meditation", minMinutes: 10, pillar: "grat" },
  { id: "breathwork", name: "Breathwork", minMinutes: 5, pillar: "grat" },
  { id: "reading", name: "Reading", minMinutes: 20, pillar: "ment" },
  { id: "walk", name: "Walk outside", minMinutes: 20, pillar: "ex" },
  { id: "yoga", name: "Stretch or yoga", minMinutes: 15, pillar: "ex" },
  { id: "sprint", name: "Phone-free sprint", minMinutes: 25 },
  { id: "journal", name: "Journaling", minMinutes: 10, pillar: "ment" },
  { id: "drill", name: "Skill drill", minMinutes: 15, pillar: "ment" },
];

export interface FocusSession {
  id: number;
  date: string;
  activity: string;
  minutes: number;
}

/** A session with what it earned, for the history list. */
export interface FocusSessionOut extends FocusSession {
  name: string;
  minMinutes: number;
  /** XP it added to Focus (0 when under the minimum, past the daily cap, or outside the journey) */
  xp: number;
  /** true when it met the minimum but the day's training cap was already full */
  capped: boolean;
}

export interface FocusState {
  /** 0-100 */
  level: number;
  /** total XP, never lost */
  xp: number;
  /** XP into the current level, 0-9 (0 at the cap) */
  intoLevel: number;
  /** work days with 4+ hours so far (not capped) */
  days: number;
  /** work hours logged today */
  todayHours: number;
  /** today is already a work day */
  today: boolean;
  /** training XP earned today, 0 to the daily cap */
  todayTraining: number;
  /** all XP earned today (work day + training) */
  todayXp: number;
  /** days in a row with any Focus XP, ending today (or yesterday while today is still open) */
  streak: number;
  /** the last day with any Focus XP */
  last: string | null;
}

export const focusCustomId = (name: string) => `c:${cleanName(name).toLowerCase()}`;
const cleanName = (name: string) => name.trim().replace(/\s+/g, " ");

/** Every activity by id: the built-in ones plus your own (archived ones too, so old sessions keep their name). */
export function activityMap(custom: readonly FocusActivity[] = []): Map<string, FocusActivity> {
  const m = new Map<string, FocusActivity>(FOCUS_ACTIVITIES.map((a) => [a.id, a]));
  for (const a of custom) if (!m.has(a.id)) m.set(a.id, { ...a, custom: true });
  return m;
}

/** XP a session is worth on its own, before the daily cap. */
export function sessionXp(minutes: number, minMinutes: number): number {
  if (!(minutes >= minMinutes) || minutes <= 0) return 0;
  return Math.floor(Math.min(minutes, FOCUS_RULES.maxMinutes) / FOCUS_RULES.minutesPerXp);
}

/** A day with 4+ hours of work that isn't a rest day. */
export const isFocusDay = (log: DayLog) => !log.rest && totals(log.entries).workHours >= RULES.workHours;

/**
 * What each session earned. Sessions on a day fill the cap in the order they were logged (by id).
 * Only days from `start` up to `today` count.
 */
export function scoreSessions(
  sessions: readonly FocusSession[],
  custom: readonly FocusActivity[],
  start: string,
  today: string,
): FocusSessionOut[] {
  const acts = activityMap(custom);
  const used = new Map<string, number>();
  const out = [...sessions]
    .sort((a, b) => a.id - b.id)
    .map((s) => {
      const a = acts.get(s.activity);
      const name = a?.name ?? s.activity.replace(/^c:/, "");
      const minMinutes = a?.minMinutes ?? FOCUS_RULES.minCustomMinutes;
      const raw = s.date < start || s.date > today ? 0 : sessionXp(s.minutes, minMinutes);
      const room = FOCUS_RULES.dailyTrainingXp - (used.get(s.date) ?? 0);
      const xp = Math.max(0, Math.min(raw, room));
      used.set(s.date, (used.get(s.date) ?? 0) + xp);
      return { ...s, name, minMinutes, xp, capped: raw > xp };
    });
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}

/**
 * Focus as of `today`. Work days and training both count, only from `start` (your first day) up to today.
 */
export function focusStats(
  logs: Iterable<DayLog>,
  start: string,
  today: string,
  sessions: readonly FocusSession[] = [],
  custom: readonly FocusActivity[] = [],
): FocusState {
  const work = new Set<string>();
  const xpOn = new Map<string, number>();
  const add = (d: string, xp: number) => xp > 0 && xpOn.set(d, (xpOn.get(d) ?? 0) + xp);
  let todayHours = 0;
  for (const l of logs) {
    if (l.date < start || l.date > today) continue;
    if (l.date === today) todayHours = totals(l.entries).workHours;
    if (isFocusDay(l)) {
      work.add(l.date);
      add(l.date, FOCUS_RULES.workDayXp);
    }
  }
  let todayTraining = 0;
  for (const s of scoreSessions(sessions, custom, start, today)) {
    add(s.date, s.xp);
    if (s.date === today) todayTraining += s.xp;
  }
  const xp = [...xpOn.values()].reduce((a, b) => a + b, 0);
  const raw = Math.floor(xp / FOCUS_RULES.xpPerLevel);
  const level = Math.min(FOCUS_RULES.maxLevel, raw);
  let streak = 0;
  for (let d = xpOn.has(today) ? today : addDays(today, -1); xpOn.has(d); d = addDays(d, -1)) streak++;
  return {
    level,
    xp,
    intoLevel: level >= FOCUS_RULES.maxLevel ? 0 : xp % FOCUS_RULES.xpPerLevel,
    days: work.size,
    todayHours,
    today: work.has(today),
    todayTraining,
    todayXp: xpOn.get(today) ?? 0,
    streak,
    last: [...xpOn.keys()].sort().pop() ?? null,
  };
}

/**
 * The day's entries after a focus session is added (sign 1) or removed (sign -1). Same name adds onto
 * that row. Returns null when nothing changes: no win for this activity, a day before the four wins,
 * or no room left.
 * @param others sessions of the same activity still on that day, so removing one keeps a shared Spiritual row
 */
export function focusEntry(
  entries: readonly Entry[],
  a: FocusActivity,
  s: Pick<FocusSession, "date" | "minutes">,
  sign: 1 | -1,
  others = 0,
): Entry[] | null {
  const p = a.pillar;
  if (!p || !pillarsOn(s.date).includes("ment")) return null;
  const i = entries.findIndex((e) => e.pillar === p && e.label.trim().toLowerCase() === a.name.toLowerCase());
  const row = entries[i];
  if (p === "grat") {
    if (sign < 0) return row && !others ? entries.filter((_, j) => j !== i) : null;
    if (row || entries.filter((e) => e.pillar === p).length >= RULES.maxEntriesPerPillar) return null;
    return [...entries, { pillar: p, label: a.name, amount: 0 }];
  }
  if (!row) {
    if (sign < 0 || s.minutes < RULES.minExerciseMinutes) return null;
    if (entries.filter((e) => e.pillar === p).length >= RULES.maxEntriesPerPillar) return null;
    return [...entries, { pillar: p, label: a.name, amount: s.minutes }];
  }
  const amount = Math.min(RULES.maxExerciseMinutesPerEntry, row.amount + sign * s.minutes);
  return amount < RULES.minExerciseMinutes
    ? entries.filter((_, j) => j !== i)
    : entries.map((e, j) => (j === i ? { ...e, amount } : e));
}

/** Why a session can't be saved, in plain words, or null. */
export function focusSessionProblem(
  s: { date: string; activity: string; minutes: number },
  today: string,
  acts: Map<string, FocusActivity>,
): string | null {
  if (!acts.has(s.activity)) return "Pick an activity.";
  if (!Number.isInteger(s.minutes) || s.minutes < 1) return "Set the minutes.";
  if (s.minutes > FOCUS_RULES.maxMinutes)
    return `Keep one session under ${FOCUS_RULES.maxMinutes / 60} hours.`;
  if (s.date > today) return "You can't log a day that hasn't happened yet.";
  if (s.date < addDays(today, -FOCUS_RULES.backDays))
    return "Log focus sessions on the day, or the day after.";
  return null;
}

/** Why your own activity can't be added, or null. */
export function focusActivityProblem(
  a: { name: string; minMinutes: number },
  existing: readonly FocusActivity[],
): string | null {
  const name = cleanName(a.name);
  if (!name) return "Give it a name.";
  if (name.length > FOCUS_RULES.maxName) return `Keep the name under ${FOCUS_RULES.maxName} characters.`;
  if (
    !Number.isInteger(a.minMinutes) ||
    a.minMinutes < FOCUS_RULES.minCustomMinutes ||
    a.minMinutes > FOCUS_RULES.maxCustomMinutes
  )
    return `The minimum is ${FOCUS_RULES.minCustomMinutes} to ${FOCUS_RULES.maxCustomMinutes} minutes.`;
  const id = focusCustomId(name);
  if (
    FOCUS_ACTIVITIES.some((x) => x.name.toLowerCase() === name.toLowerCase()) ||
    existing.some((x) => x.id === id)
  )
    return "You already have that one.";
  if (existing.length >= FOCUS_RULES.maxCustom) return "That's a lot of activities. Remove one first.";
  return null;
}
