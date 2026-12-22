import { describe, expect, it } from "vitest";
import {
  JOURNEY_RULES,
  parseRecap,
  recapPrompt,
  recapWeeks,
  shippedGroups,
  type RecapFacts,
} from "./index.js";

const facts = (over: Partial<RecapFacts> = {}): RecapFacts => ({
  week: "2026-12-07",
  effort: { wins: 4, losses: 3, rest: 0, workHours: 24, hoursGoal: 28 },
  days: [
    {
      date: "2026-12-07",
      result: "won",
      log: {
        date: "2026-12-07",
        entries: [{ pillar: "work", label: "Tutoring", amount: 4 }],
        diary: "felt good today",
        rest: null,
        workoutOff: null,
        editedAt: null,
        summary: ["You won the day."],
        summaryAt: null,
        summaryHash: null,
      },
      ideas: ["Top 5 Québécois athletes"],
      workouts: ["Shoulders + Arms, 60 min"],
      focus: [],
    },
    { date: "2026-12-12", result: "nolog", log: undefined, ideas: [], workouts: [], focus: [] },
  ],
  work: [
    {
      project: "stack",
      days: ["2026-12-08"],
      minutes: 40,
      task: "Import ideas into the vault",
      said: ["ok great now put all my ideas in"],
      prs: [{ url: "https://github.com/x/y/pull/3", title: "Add an ideas vault", merged: true }],
    },
  ],
  ...over,
});

describe("weekly recap prompt", () => {
  it("hands Claude the record as fixed facts and both sources", () => {
    const p = recapPrompt(facts());
    expect(p).toContain("4 won, 3 lost, 0 rest");
    expect(p).toContain("24 of a 28 h goal");
    expect(p).toContain("Mon 2026-12-07: WON");
    expect(p).toContain("Sat 2026-12-12: LOST (nothing logged)");
    expect(p).toContain('"""felt good today"""');
    expect(p).toContain("Idea saved: Top 5 Québécois athletes");
    expect(p).toContain("Workout: Shoulders + Arms, 60 min");
    expect(p).toContain('Siddh: "ok great now put all my ideas in"');
    expect(p).toContain("PR merged: Add an ideas vault");
    expect(p).toContain("first person");
    expect(p).toContain('"good"');
    expect(p).toContain('"bad"');
    expect(p).toContain('"tips"');
    // the title is asked for last, so it's written to match the good and bad text
    expect(p.indexOf('"title"')).toBeGreaterThan(p.indexOf('"bad"'));
    expect(p).toContain("must match what good and bad say");
    // the title names what he worked on, not the record
    expect(p).toContain("Not the win/loss record");
  });

  it("says when there's no Claude work, and caps a huge week", () => {
    expect(recapPrompt(facts({ work: [] }))).toContain("(none found)");
    const big = Array.from({ length: 2000 }, (_, i) => ({
      ...facts().work[0]!,
      minutes: i,
      task: "x".repeat(300),
    }));
    const p = recapPrompt(facts({ work: big }));
    expect(p.length).toBeLessThanOrEqual(60_000);
    expect(p).toContain("~1999 min");
    expect(p).toContain("Reply with JSON only");
  });
});

describe("parseRecap", () => {
  it("reads the JSON, trims to the page's limits and drops em dashes", () => {
    const r = parseRecap(
      `Here you go:\n{"title":"${"t".repeat(90)}","good":"Won Mon to Thu — felt locked in.","bad":"Weekend fell off.","tips":["Work out before tutoring on Fridays","Log Saturday even if it's a rest day","Work out before tutoring on Fridays"],"themes":["Stack","Stack","Tutoring"],"shipped":["Ideas vault"]}`,
    );
    expect(r?.title).toHaveLength(JOURNEY_RULES.maxTitle);
    expect(r?.good).toBe("Won Mon to Thu, felt locked in.");
    expect(r?.bad).toBe("Weekend fell off.");
    expect(r?.tips).toEqual(["Work out before tutoring on Fridays", "Log Saturday even if it's a rest day"]);
    expect(r?.themes).toEqual(["Stack", "Tutoring"]);
    expect(r?.shipped).toEqual(["Ideas vault"]);
    expect(r?.shippedIn).toEqual([""]);
  });

  it("keeps each shipped line with its project, and drops repeats and empty lines", () => {
    const reply = JSON.stringify({
      title: "t",
      good: "g",
      bad: "b",
      tips: ["x"],
      themes: ["Flow"],
      shipped: [
        { text: "Fixed the Board", project: "Flow" },
        { text: "Fixed the Board", project: "Stack" },
        { text: " ", project: "Flow" },
        null,
        "Resume",
        { text: "Pitch deck" },
      ],
    });
    const r = parseRecap(reply);
    expect(r?.shipped).toEqual(["Fixed the Board", "Resume", "Pitch deck"]);
    expect(r?.shippedIn).toEqual(["Flow", "", ""]);
  });

  it("refuses replies missing the title, the good, the bad or the tips", () => {
    expect(parseRecap("no json")).toBeNull();
    expect(parseRecap('{"title":"x","good":"y"}')).toBeNull();
    expect(parseRecap('{"title":"x","good":"y","bad":"z","tips":[]}')).toBeNull();
    expect(parseRecap('{"good":"y","bad":"z"}')).toBeNull();
    expect(parseRecap("{bad json}")).toBeNull();
  });
});

describe("shippedGroups", () => {
  it("makes one group per project, any case, biggest first, with the leftovers last", () => {
    const { groups, also } = shippedGroups({
      themes: ["flow fixes", "Gym"],
      shipped: ["Challenge", "HUD", "Resume", "Work timer", "Flow: fixed the Board", "Morning scan"],
      shippedIn: ["More on Stack", "More on Stack", "", "Stack", "Flow fixes", "flow fixes"],
    });
    expect(groups).toEqual([
      { project: "Flow fixes", items: ["Fixed the Board", "Morning scan"] },
      { project: "Stack", items: ["Work timer"] },
      { project: "More on Stack", items: ["Challenge", "HUD"] },
      { project: "More", items: ["Resume"] },
    ]);
    expect(also).toEqual(["Gym"]);
  });

  it("puts everything under More for a recap saved before projects, and nothing for an empty week", () => {
    expect(shippedGroups({ themes: ["Stack"], shipped: ["A", "B"], shippedIn: [] })).toEqual({
      groups: [{ project: "More", items: ["A", "B"] }],
      also: ["Stack"],
    });
    expect(shippedGroups({ themes: [], shipped: [], shippedIn: [] })).toEqual({ groups: [], also: [] });
  });
});

describe("recapWeeks", () => {
  it("does last week every run, and this week from 11 PM Sunday", () => {
    // Sunday Dec 20, journey started Dec 7
    expect(recapWeeks("2026-12-20", 22, "2026-12-07")).toEqual(["2026-12-07"]);
    expect(recapWeeks("2026-12-20", 23, "2026-12-07")).toEqual(["2026-12-07", "2026-12-14"]);
    // Monday after: last week is the one that just ended
    expect(recapWeeks("2026-12-21", 4, "2026-12-07")).toEqual(["2026-12-14"]);
  });

  it("never reaches before the journey's first week", () => {
    expect(recapWeeks("2026-12-13", 23, "2026-12-07")).toEqual(["2026-12-07"]);
    expect(recapWeeks("2026-12-10", 9, "2026-12-07")).toEqual([]);
  });
});
