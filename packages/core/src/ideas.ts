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
  /** the long description a content idea can carry */
  maxDetails: 2000,
} as const;

/** Where a content idea is: just an idea, being made, or posted. Posted is the same as "used". */
export const IDEA_STAGES = ["idea", "making", "posted"] as const;
export type IdeaStage = (typeof IDEA_STAGES)[number];
export const IDEA_STAGE_NAMES: Record<IdeaStage, string> = {
  idea: "Idea",
  making: "Making",
  posted: "Posted",
};

export interface Idea {
  id: number;
  /** the day it was saved to (YYYY-MM-DD) */
  date: string;
  text: string;
  tag: IdeaTag;
  pinned: boolean;
  used: boolean;
  /** longer description (content ideas) */
  details: string;
  stage: IdeaStage;
  /** where the note sits on the Content board; null means "place me" */
  boardX: number | null;
  boardY: number | null;
  createdAt: string;
}

export const isIdeaStage = (s: unknown): s is IdeaStage =>
  typeof s === "string" && (IDEA_STAGES as readonly string[]).includes(s);

export type IdeaPatch = Partial<
  Pick<Idea, "text" | "tag" | "pinned" | "used" | "details" | "stage" | "boardX" | "boardY">
>;

/**
 * Keep "posted" and "used" saying the same thing: setting the stage sets used, and marking an idea
 * used (or not) moves its stage to posted (or back to idea).
 */
export function syncStage(patch: IdeaPatch, current: Pick<Idea, "stage">): IdeaPatch {
  const out = { ...patch };
  if (out.stage !== undefined) out.used = out.stage === "posted";
  else if (out.used !== undefined) {
    if (out.used) out.stage = "posted";
    else if (current.stage === "posted") out.stage = "idea";
  }
  return out;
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
  q: { text?: string; tag?: IdeaTag | "all"; hideUsed?: boolean; stage?: IdeaStage | "all" },
): boolean {
  if (q.tag && q.tag !== "all" && idea.tag !== q.tag) return false;
  if (q.stage && q.stage !== "all" && idea.stage !== q.stage) return false;
  if (q.hideUsed && idea.used) return false;
  const needle = cleanIdeaText(q.text ?? "").toLowerCase();
  return !needle || idea.text.toLowerCase().includes(needle) || idea.details.toLowerCase().includes(needle);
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

/* ---------- the Content board ---------- */

export const BOARD = {
  /** grid cell for Tidy and for placing new notes, in board units */
  cellW: 232,
  cellH: 186,
  cols: 5,
  noteW: 204,
  noteH: 150,
  /** positions stay inside this box so a note can't get lost far away */
  limit: 20000,
} as const;

/** Grid spot n (0 = top left), five across. */
export const boardCell = (n: number) => ({
  x: (n % BOARD.cols) * BOARD.cellW,
  y: Math.floor(n / BOARD.cols) * BOARD.cellH,
});

/** The first grid spot no note is sitting on (a note counts if it is within 70% of a cell). */
export function freeBoardSpot(placed: { x: number; y: number }[]): { x: number; y: number } {
  for (let n = 0; ; n++) {
    const c = boardCell(n);
    const taken = placed.some(
      (p) => Math.abs(p.x - c.x) < BOARD.cellW * 0.7 && Math.abs(p.y - c.y) < BOARD.cellH * 0.7,
    );
    if (!taken) return c;
  }
}

const byNewest = (a: Idea, b: Idea) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id);

/** Tidy: newest first, five across. */
export function tidyBoard(ideas: Idea[]): Map<number, { x: number; y: number }> {
  return new Map([...ideas].sort(byNewest).map((i, n) => [i.id, boardCell(n)]));
}

/** Give every unplaced note the next open spot, newest first. Returns only the new positions. */
export function placeNew(ideas: Idea[]): Map<number, { x: number; y: number }> {
  const placed = ideas
    .filter((i) => i.boardX !== null && i.boardY !== null)
    .map((i) => ({ x: i.boardX!, y: i.boardY! }));
  const out = new Map<number, { x: number; y: number }>();
  for (const i of [...ideas].sort(byNewest)) {
    if (i.boardX !== null && i.boardY !== null) continue;
    const spot = freeBoardSpot(placed);
    placed.push(spot);
    out.set(i.id, spot);
  }
  return out;
}
