import { describe, expect, it } from "vitest";
import {
  activeSpans,
  dayThread,
  dayThreads,
  threadDate,
  threadProblem,
  type ClaudeThread,
} from "./threads.js";

/** local time in December 2026 */
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const thread = (o: Partial<ClaudeThread> = {}): ClaudeThread => ({
  id: "cmsg_a",
  title: "Fix the badges",
  project: "Stack",
  projectId: "chan_1",
  startedAt: at(18, 16, 29),
  resolvedAt: at(18, 16, 47),
  times: [at(18, 16, 29), at(18, 16, 40), at(18, 16, 46)],
  open: false,
  ...o,
});

describe("the day a thread belongs to", () => {
  it("is the day it finished, with 4 AM as the line", () => {
    expect(threadDate(at(18, 12))).toBe("2026-12-18");
    expect(threadDate(at(19, 1, 20))).toBe("2026-12-18");
    expect(threadDate(at(19, 3, 59))).toBe("2026-12-18");
    expect(threadDate(at(19, 4))).toBe("2026-12-19");
  });
});

describe("active stretches", () => {
  it("joins close messages and splits on a long gap", () => {
    const times = [at(18, 12, 8), at(18, 10, 24), at(18, 10, 31), at(18, 12, 13)];
    expect(activeSpans(times, "2026-12-18")).toEqual([
      { start: 624, end: 631 },
      { start: 728, end: 733 },
    ]);
  });
  it("joins a gap of exactly 20 minutes and splits at 21", () => {
    expect(activeSpans([at(18, 10), at(18, 10, 20)], "2026-12-18")).toHaveLength(1);
    expect(activeSpans([at(18, 10), at(18, 10, 21)], "2026-12-18")).toHaveLength(2);
  });
  it("runs past midnight in one stretch and leaves other days out", () => {
    const times = [at(17, 23), at(18, 23, 50), at(19, 0, 5), at(19, 0, 20), at(19, 5)];
    expect(activeSpans(times, "2026-12-18")).toEqual([{ start: 23 * 60 + 50, end: 24 * 60 + 20 }]);
  });
});

describe("a thread on a day", () => {
  it("sits where it was first active, with its real finish", () => {
    expect(dayThread(thread(), "2026-12-18")).toMatchObject({ at: 989, finished: 1007 });
  });
  it("sits at the first message that day when it started earlier", () => {
    const t = thread({
      startedAt: at(14, 18, 27),
      times: [at(14, 18, 27), at(18, 12, 14)],
      resolvedAt: at(18, 12, 15),
    });
    expect(dayThread(t, "2026-12-18")).toMatchObject({
      at: 734,
      active: [{ start: 734, end: 734 }],
    });
  });
  it("uses the first message when it came before the recorded start", () => {
    const t = thread({ startedAt: at(18, 3, 22), times: [at(17, 23, 7)], resolvedAt: at(18, 12, 13) });
    expect(dayThread(t, "2026-12-18").startedAt).toBe(at(17, 23, 7));
  });
  it("falls back to the finish when nothing was sent that day", () => {
    const t = thread({ startedAt: at(14, 18), times: [at(14, 18)] });
    expect(dayThread(t, "2026-12-18")).toMatchObject({ at: 1007, active: [] });
  });
  it("ignores messages sent after it finished", () => {
    const t = thread({ times: [at(18, 16, 29), at(18, 20)] });
    expect(dayThread(t, "2026-12-18").active).toEqual([{ start: 989, end: 989 }]);
  });
  it("keeps unknown times unknown", () => {
    const t = thread({ startedAt: null, resolvedAt: null, times: [] });
    expect(dayThread(t, "2026-12-18")).toMatchObject({
      at: null,
      finished: null,
      startedAt: null,
    });
  });
  it("shows an open thread on a day it was worked on, with no finish", () => {
    const t = thread({ resolvedAt: null, open: true });
    expect(dayThread(t, "2026-12-18")).toMatchObject({
      open: true,
      at: 989,
      finished: null,
    });
  });
  it("is no longer open on earlier days once it finishes", () => {
    const t = thread({ resolvedAt: at(20, 11), times: [at(18, 16, 29), at(20, 10)] });
    expect(dayThread(t, "2026-12-18")).toMatchObject({
      open: false,
      at: 989,
      finished: null,
      active: [{ start: 989, end: 989 }],
    });
  });
  it("links a chat outside any project to the chat itself", () => {
    expect(dayThread(thread({ id: "session_1" }), "2026-12-18").url).toBe("https://claude.ai/code/session_1");
  });
  it("lists a day in order, unknown times last", () => {
    const list = dayThreads(
      [
        thread({ id: "x", startedAt: null, resolvedAt: null, times: [] }),
        thread({ id: "late" }),
        thread({ id: "early", startedAt: at(18, 9), times: [at(18, 9)] }),
      ],
      "2026-12-18",
    );
    expect(list.map((t) => t.id)).toEqual(["early", "late", "x"]);
  });
});

describe("times that don't add up", () => {
  it("catches a finish before the start, and anything after the read", () => {
    const read = at(18, 17);
    expect(threadProblem(thread(), read)).toBeNull();
    expect(threadProblem(thread({ startedAt: at(18, 16, 50) }), read)).toMatch(/before it starts/);
    expect(threadProblem(thread(), at(18, 16))).toMatch(/after it was read/);
    expect(threadProblem(thread({ open: true }), read)).toMatch(/both open and finished/);
    expect(threadProblem(thread({ times: [at(18, 18)] }), read)).toMatch(/message/);
  });
});
