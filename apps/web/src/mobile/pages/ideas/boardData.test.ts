import { describe, expect, it } from "vitest";
import type { Idea } from "@stack/core";
import { contentNotes, monthDay, newestFirst, notesIn, stageCounts } from "./boardData.js";

const idea = (id: number, date: string, over: Partial<Idea> = {}): Idea => ({
  id,
  date,
  text: `idea ${id}`,
  tag: "content",
  pinned: false,
  used: false,
  details: "",
  stage: "idea",
  boardX: null,
  boardY: null,
  createdAt: "",
  ...over,
});

describe("ideas board helpers", () => {
  it("formats a short month and day", () => {
    expect(monthDay("2026-12-08")).toBe("Dec 8");
    expect(monthDay("2027-01-20")).toBe("Jan 20");
  });

  it("puts the newest day first, then the newest saved", () => {
    const out = newestFirst([idea(1, "2026-12-01"), idea(3, "2026-12-08"), idea(2, "2026-12-08")]);
    expect(out.map((i) => i.id)).toEqual([3, 2, 1]);
  });

  it("keeps only content ideas and counts their stages", () => {
    const notes = contentNotes([
      idea(1, "2026-12-01"),
      idea(2, "2026-12-01", { stage: "making" }),
      idea(3, "2026-12-01", { stage: "posted", used: true }),
      idea(4, "2026-12-01", { tag: "life" }),
    ]);
    expect(notes).toHaveLength(3);
    expect(stageCounts(notes)).toEqual({ idea: 1, making: 1, posted: 1 });
  });

  it("filters a stage by search, in title or details", () => {
    const notes = [
      idea(1, "2026-12-01", { text: "Lonzo freestyle" }),
      idea(2, "2026-12-02", { details: "a lonzo clip" }),
      idea(3, "2026-12-03", { text: "Lonzo", stage: "making" }),
    ];
    expect(notesIn(notes, "idea", "lonzo").map((i) => i.id)).toEqual([2, 1]);
    expect(notesIn(notes, "making", "").map((i) => i.id)).toEqual([3]);
  });
});
