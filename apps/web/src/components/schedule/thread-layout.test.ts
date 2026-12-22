import { describe, expect, it } from "vitest";
import type { DayThread, Span } from "@stack/core";
import { MIN_BAR, layoutThreads, threadLine, threadsNote } from "./thread-layout.js";

const HOUR = 56;
const LABEL = 44;
const thread = (id: string, active: Span[], over: Partial<DayThread> = {}): DayThread => ({
  id,
  title: id,
  project: "Stack",
  url: "",
  startedAt: null,
  resolvedAt: null,
  at: active[0]?.start ?? null,
  finished: active.at(-1)?.end ?? null,
  active,
  startedOn: null,
  ...over,
});
const lay = (...t: DayThread[]) => layoutThreads(t, HOUR, LABEL, 12);
const DAY = 17 * HOUR;

function expectNoOverlap(l: ReturnType<typeof lay>) {
  l.labels.forEach((x, i) => {
    expect(x.top).toBeGreaterThanOrEqual(i ? l.labels[i - 1]!.top + LABEL : 0);
    expect(x.top + LABEL).toBeLessThanOrEqual(l.height);
  });
}

describe("placing threads beside the schedule", () => {
  it("puts a bar at the exact times and lines the title up with the start", () => {
    const l = lay(thread("a", [{ start: 600, end: 660 }]));
    expect(l.bars).toEqual([{ ids: ["a"], top: 56, height: 56, col: 0 }]);
    expect(l.labels[0]!.top).toBe(46);
    expect(l.leads[0]).toMatchObject({ from: 58, to: 58 });
  });

  it("keeps labels apart when ten threads finish within minutes", () => {
    const l = lay(
      ...Array.from({ length: 10 }, (_, i) =>
        thread(`t${i}`, [{ start: 733 + (i >> 2), end: 733 + (i >> 2) }]),
      ),
    );
    expectNoOverlap(l);
    expect(l.height).toBe(DAY);
  });

  it("pushes labels back up at the end of the day", () => {
    const l = lay(...[1540, 1550, 1558].map((m) => thread(String(m), [{ start: m, end: m }])));
    expectNoOverlap(l);
    expect(l.labels.at(-1)!.top).toBe(DAY - LABEL);
  });

  it("grows only when the day can't hold every label", () => {
    const l = lay(
      ...Array.from({ length: 30 }, (_, i) => thread(`t${i}`, [{ start: 700 + i, end: 700 + i }])),
    );
    expectNoOverlap(l);
    expect(l.height).toBe(30 * LABEL);
  });

  it("gives threads active at the same time their own column, the later one inside", () => {
    const l = lay(
      thread("a", [{ start: 600, end: 700 }]),
      thread("b", [{ start: 650, end: 720 }]),
      thread("c", [{ start: 760, end: 800 }]),
    );
    expect(l.bars.map((b) => b.col)).toEqual([1, 0, 0]);
    expect(l.cols).toBe(2);
  });

  it("ties a thread's stretches together and keeps others out of its column", () => {
    const l = lay(
      thread("a", [
        { start: 600, end: 620 },
        { start: 900, end: 910 },
      ]),
      thread("b", [{ start: 700, end: 720 }]),
    );
    expect(l.links).toEqual([{ ids: ["a"], top: 56, height: 5 * HOUR + (10 / 60) * HOUR, col: 1 }]);
    expect(l.bars.map((b) => `${b.ids}${b.col}`)).toEqual(["a1", "a1", "b0"]);
  });

  it("keeps a one-message thread visible and inside the day", () => {
    const l = lay(thread("a", [{ start: 1560, end: 1560 }]));
    expect(l.bars[0]).toMatchObject({ top: DAY - MIN_BAR, height: MIN_BAR });
  });

  it("clips a stretch that starts before 9 AM, and still lists one that's fully outside", () => {
    const l = lay(thread("early", [{ start: 420, end: 450 }]), thread("a", [{ start: 500, end: 600 }]));
    expect(l.bars).toEqual([{ ids: ["a"], top: 0, height: 56, col: 0 }]);
    expect(l.labels.map((x) => x.thread.id)).toEqual(["early", "a"]);
    expectNoOverlap(l);
  });

  it("sets threads with no time aside instead of guessing", () => {
    const l = lay(thread("a", []));
    expect(l.labels).toEqual([]);
    expect(l.unknown.map((t) => t.id)).toEqual(["a"]);
  });
});

/** A line's straight pieces, in the lane's own units: bars left of 0, lanes from 1, labels at 100. */
type Piece = { x1: number; x2: number; y1: number; y2: number };
const pieces = (d: ReturnType<typeof lay>["leads"][number]): Piece[] => [
  { x1: -d.col - 1, x2: -d.col - 1, y1: Math.min(d.from, d.top), y2: d.from },
  { x1: -d.col - 1, x2: d.lane + 1, y1: d.from, y2: d.from },
  { x1: d.lane + 1, x2: d.lane + 1, y1: Math.min(d.from, d.to), y2: Math.max(d.from, d.to) },
  { x1: d.lane + 1, x2: 100, y1: d.to, y2: d.to },
];
const touch = (a: Piece, b: Piece) => a.x1 <= b.x2 && b.x1 <= a.x2 && a.y1 <= b.y2 && b.y1 <= a.y2;

describe("the lines from bars to titles", () => {
  it("draws one bar and one stem for threads closed in the same moment", () => {
    const l = lay(...[734, 734, 735, 736].map((m, i) => thread(`t${i}`, [{ start: m, end: m }])));
    expect(l.bars).toHaveLength(1);
    expect(new Set(l.leads.map((d) => `${d.from} ${d.lane} ${d.col}`)).size).toBe(1);
    expect(l.leads[0]!.to).toBe(l.leads[0]!.from);
  });

  it("never crosses or shares a path with another line or bar, on 400 made-up days", () => {
    let seed = 11;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let day = 0; day < 400; day++) {
      const busy = 540 + rnd(960);
      const threads = Array.from({ length: 1 + rnd(16) }, (_, i) => {
        const start = rnd(2) ? Math.min(1555, busy + rnd(50)) : 540 + rnd(1015);
        const end = Math.min(1560, start + (rnd(3) ? rnd(8) : rnd(200)));
        return thread(`t${i}`, [{ start, end }]);
      }).sort((a, b) => a.at! - b.at! || a.finished! - b.finished!);
      const l = lay(...threads);
      expectNoOverlap(l);
      const bars = l.bars.map((b) => ({
        b,
        box: { x1: -b.col - 1, x2: -b.col - 1, y1: b.top, y2: b.top + b.height },
      }));
      l.leads.forEach((a, i) => {
        for (const { b, box } of bars)
          if (!b.ids.includes(a.id)) expect(pieces(a).some((p) => touch(p, box))).toBe(false);
        for (const c of l.leads.slice(i + 1)) {
          if (a.from === c.from && a.lane === c.lane && a.col === c.col) continue; // one stem, on purpose
          expect(pieces(a).some((p) => pieces(c).some((q) => touch(p, q)))).toBe(false);
        }
      });
    }
  });
});

describe("what a thread says", () => {
  it("names start and finish, never a length", () => {
    expect(threadLine(thread("a", [{ start: 989, end: 1007 }]))).toBe("4:29 PM · finished 4:47 PM");
  });
  it("names the earlier day it started", () => {
    const t = thread("a", [], { at: 734, finished: 734, startedOn: "2026-12-14" });
    expect(threadLine(t)).toBe("Started Dec 14 · finished 12:14 PM");
  });
  it("says when a time is unknown", () => {
    expect(threadLine(thread("a", []))).toBe("Time unknown");
    expect(threadLine(thread("a", [{ start: 600, end: 610 }], { finished: null }))).toBe(
      "10 AM · finish time unknown",
    );
  });
});

describe("a day with no threads", () => {
  const note = (date: string, readAt: string | null) => threadsNote(date, "2026-12-21", readAt, "12:45 AM");
  it("tells an empty day from one that was never read", () => {
    expect(note("2026-12-20", "x")).toBe("No threads finished");
    expect(note("2026-12-20", null)).toBe("Threads weren't read for this day");
    expect(note("2026-12-21", null)).toMatch(/after 12:45 AM/);
    expect(note("2026-12-22", null)).toBeNull();
  });
});
