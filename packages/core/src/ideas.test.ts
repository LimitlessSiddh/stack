import { describe, expect, it } from "vitest";
import {
  IDEA_RULES,
  cleanIdeaText,
  ideaCounts,
  ideaProblem,
  matchIdea,
  pickIdea,
  sortIdeas,
  type Idea,
} from "./ideas.js";

const idea = (id: number, date: string, over: Partial<Idea> = {}): Idea => ({
  id,
  date,
  text: `idea ${id}`,
  tag: "random",
  pinned: false,
  used: false,
  createdAt: "",
  ...over,
});

describe("ideas", () => {
  it("cleans and checks text", () => {
    expect(cleanIdeaText("  clip   series\n on bad beats ")).toBe("clip series on bad beats");
    expect(ideaProblem("   ")).toMatch(/Type the idea/);
    expect(ideaProblem("x".repeat(IDEA_RULES.maxLength))).toBeNull();
    expect(ideaProblem("x".repeat(IDEA_RULES.maxLength + 1))).toMatch(/280/);
    expect(ideaProblem("ok", IDEA_RULES.maxPerDay)).toMatch(/50 ideas a day/);
    expect(ideaProblem("ok", IDEA_RULES.maxPerDay - 1)).toBeNull();
  });

  it("filters by text, tag and used", () => {
    const a = idea(1, "2026-12-01", { text: "Short on the rating rule", tag: "content" });
    expect(matchIdea(a, { text: "RATING" })).toBe(true);
    expect(matchIdea(a, { text: "gym" })).toBe(false);
    expect(matchIdea(a, { tag: "build" })).toBe(false);
    expect(matchIdea(a, { tag: "all" })).toBe(true);
    expect(matchIdea({ ...a, used: true }, { hideUsed: true })).toBe(false);
  });

  it("puts open pinned ideas first, then newest", () => {
    const list = [
      idea(1, "2026-12-01"),
      idea(2, "2026-12-03"),
      idea(3, "2026-11-20", { pinned: true }),
      idea(4, "2026-12-03"),
      idea(5, "2026-12-05", { pinned: true, used: true }),
    ];
    expect(sortIdeas(list).map((i) => i.id)).toEqual([3, 5, 4, 2, 1]);
  });

  it("counts tags", () => {
    const c = ideaCounts([idea(1, "d", { tag: "content" }), idea(2, "d", { tag: "content" }), idea(3, "d")]);
    expect(c).toEqual({ content: 2, build: 0, money: 0, life: 0, random: 1 });
  });

  it("shuffles open ideas only and never repeats the one showing", () => {
    const list = [idea(1, "d"), idea(2, "d", { used: true }), idea(3, "d")];
    expect(pickIdea(list, 1, () => 0)!.id).toBe(3);
    expect(pickIdea(list, 3, () => 0.99)!.id).toBe(1);
    expect(pickIdea([idea(1, "d")], 1)!.id).toBe(1);
    expect(pickIdea([idea(1, "d", { used: true })], null)).toBeNull();
  });
});
