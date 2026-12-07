/**
 * Ideas: content, build, business, life or random thoughts, saved to the day you had them.
 * Ideas are words only. Nothing here touches a day's result, the record or a streak.
 */

export const IDEA_TAGS = ["content", "build", "money", "life", "random"] as const;
export type IdeaTag = (typeof IDEA_TAGS)[number];

export const IDEA_TAG_NAMES: Record<IdeaTag, string> = {
  content: "Content",
  build: "Build",
  money: "Business",
  life: "Life",
  random: "Random",
};

export const IDEA_RULES = {
  maxLength: 280,
  maxPerDay: 50,
} as const;

export interface Idea {
  id: number;
  /** the day it was saved to (YYYY-MM-DD) */
  date: string;
  text: string;
  tag: IdeaTag;
  pinned: boolean;
  used: boolean;
  createdAt: string;
}

export const isIdeaTag = (s: unknown): s is IdeaTag =>
  typeof s === "string" && (IDEA_TAGS as readonly string[]).includes(s);

/** Tidy what was typed: one line, single spaces, trimmed. */
export const cleanIdeaText = (s: string): string => s.replace(/\s+/g, " ").trim();

/** Problems with an idea before it is saved, in plain words. Null means it's fine. */
export function ideaProblem(text: string, alreadyThatDay = 0): string | null {
  const t = cleanIdeaText(text);
  if (!t) return "Type the idea first.";
  if (t.length > IDEA_RULES.maxLength) return `Ideas can be up to ${IDEA_RULES.maxLength} characters.`;
  if (alreadyThatDay >= IDEA_RULES.maxPerDay) return `Up to ${IDEA_RULES.maxPerDay} ideas a day.`;
  return null;
}

/** Search and tag filter, the same on the server and in the page. */
export function matchIdea(
  idea: Idea,
  q: { text?: string; tag?: IdeaTag | "all"; hideUsed?: boolean },
): boolean {
  if (q.tag && q.tag !== "all" && idea.tag !== q.tag) return false;
  if (q.hideUsed && idea.used) return false;
  const needle = cleanIdeaText(q.text ?? "").toLowerCase();
  return !needle || idea.text.toLowerCase().includes(needle);
}

/** Pinned (and not used) first, then newest day first, newest saved first within a day. */
export function sortIdeas(ideas: Idea[]): Idea[] {
  const top = (i: Idea) => (i.pinned && !i.used ? 0 : 1);
  return [...ideas].sort(
    (a, b) => top(a) - top(b) || (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id),
  );
}

/** How many ideas carry each tag. */
export function ideaCounts(ideas: Idea[]): Record<IdeaTag, number> {
  const c = Object.fromEntries(IDEA_TAGS.map((t) => [t, 0])) as Record<IdeaTag, number>;
  for (const i of ideas) c[i.tag]++;
  return c;
}

/**
 * Pick an open idea for "Out of ideas?", never the one already showing.
 * `rand` is swappable so tests are repeatable.
 */
export function pickIdea(ideas: Idea[], notId: number | null, rand: () => number = Math.random): Idea | null {
  const open = ideas.filter((i) => !i.used);
  const pool = open.length > 1 ? open.filter((i) => i.id !== notId) : open;
  if (!pool.length) return null;
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]!;
}
