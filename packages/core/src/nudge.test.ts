import { describe, expect, it } from "vitest";
import type { Idea } from "./ideas.js";
import {
  autoNudge,
  currentPick,
  nudgePool,
  nudgePrompt,
  nudgeWeek,
  parseNudge,
  withFirstStep,
} from "./nudge.js";

const idea = (id: number, p: Partial<Idea> = {}): Idea => ({
  id,
  date: `2026-12-${String(id).padStart(2, "0")}`,
  text: `Idea ${id}`,
  tag: "content",
  pinned: false,
  used: false,
  details: "",
  stage: "idea",
  boardX: null,
  boardY: null,
  createdAt: "",
  ...p,
});

describe("idea nudge", () => {
  it("only picks content ideas still at the Idea stage", () => {
    const pool = nudgePool([
      idea(1),
      idea(2, { tag: "build" }),
      idea(3, { stage: "making" }),
      idea(4, { used: true, stage: "posted" }),
    ]);
    expect(pool.map((i) => i.id)).toEqual([1]);
  });
  it("picks for this week, and for next week from 11 PM Sunday", () => {
    expect(nudgeWeek("2026-12-16", 10)).toBe("2026-12-14");
    expect(nudgeWeek("2026-12-20", 22)).toBe("2026-12-14");
    expect(nudgeWeek("2026-12-20", 23)).toBe("2026-12-21");
  });
  it("reads Claude's reply, keeping only real ideas and usable steps", () => {
    const pool = [idea(1), idea(2), idea(3)];
    const reply =
      'Sure:\n[{"id":2,"step":"Film the hook — just one take"},{"id":99,"step":"x"},{"id":2,"step":"dupe"},{"id":1,"step":""},{"id":3,"step":"Pull 3 clips"}]';
    expect(parseNudge(reply, pool)).toEqual([
      { ideaId: 2, step: "Film the hook , just one take" },
      { ideaId: 3, step: "Pull 3 clips" },
    ]);
    expect(parseNudge("no json", pool)).toBeNull();
    expect(parseNudge('[{"id":99,"step":"x"}]', pool)).toBeNull();
  });
  it("falls back to the oldest ideas", () => {
    expect(autoNudge([idea(5), idea(2), idea(9), idea(3)]).map((p) => p.ideaId)).toEqual([2, 3, 5]);
  });
  it("skips a pick whose idea moved on", () => {
    const n = {
      week: "2026-12-14",
      picks: [
        { ideaId: 1, step: "a" },
        { ideaId: 2, step: "b" },
      ],
      index: 0,
      status: "open" as const,
      source: "claude" as const,
    };
    expect(currentPick(n, [idea(1), idea(2)])).toMatchObject({ pick: { ideaId: 1 }, left: 2 });
    expect(currentPick(n, [idea(1, { stage: "making" }), idea(2)])).toMatchObject({
      pick: { ideaId: 2 },
      left: 1,
    });
    expect(currentPick(n, [])).toBeNull();
  });
  it("puts the first step on top of the notes", () => {
    expect(withFirstStep("", "Film it")).toBe("First step: Film it");
    expect(withFirstStep("old notes", "Film it")).toBe("First step: Film it\n\nold notes");
  });
  it("gives Claude the ideas and asks for JSON", () => {
    const p = nudgePrompt([idea(7, { text: "Lonzo Ball freestyle", details: "the rap one" })]);
    expect(p).toContain("id 7 (saved 2026-12-07): Lonzo Ball freestyle | notes: the rap one");
    expect(p).toContain("JSON only");
  });
});
