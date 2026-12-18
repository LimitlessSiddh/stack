import { IDEA_STAGES, dateOf, matchIdea, type Idea, type IdeaStage } from "@stack/core";
import { MONTHS } from "../../../format.js";

/** "Dec 8" for a YYYY-MM-DD key. */
export const monthDay = (k: string) => {
  const d = dateOf(k);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/** Newest day first, newest saved first within a day. */
export const newestFirst = (ideas: Idea[]) =>
  [...ideas].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));

/** Content ideas only, as the Board shows them. */
export const contentNotes = (ideas: Idea[]) => ideas.filter((i) => i.tag === "content");

/** How many content notes sit in each stage. */
export function stageCounts(notes: Idea[]): Record<IdeaStage, number> {
  const c = Object.fromEntries(IDEA_STAGES.map((s) => [s, 0])) as Record<IdeaStage, number>;
  for (const n of notes) c[n.stage]++;
  return c;
}

/** The notes in one stage that match the search, newest first. */
export const notesIn = (notes: Idea[], stage: IdeaStage, text: string) =>
  newestFirst(notes.filter((i) => matchIdea(i, { stage, text })));
