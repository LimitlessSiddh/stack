import { describe, expect, it } from "vitest";
import { threadsNote } from "./thread-text.js";

describe("a day with no threads", () => {
  const note = (date: string, readAt: string | null) => threadsNote(date, "2026-12-21", readAt, "12:45 AM");
  it("tells an empty day from one that was never read", () => {
    expect(note("2026-12-20", "x")).toBe("No threads");
    expect(note("2026-12-20", null)).toBe("Threads weren't read for this day");
    expect(note("2026-12-21", null)).toMatch(/after 12:45 AM/);
    expect(note("2026-12-22", null)).toBeNull();
  });
});
