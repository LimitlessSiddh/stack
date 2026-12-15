import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readClaudeWork, readPrompt, readSession, withPrTitles } from "./claude-work.js";

const from = new Date("2026-12-07T09:00:00Z");
const to = new Date("2026-12-14T09:00:00Z");
const line = (o: object) => JSON.stringify(o);
const user = (t: string, content: unknown) => line({ type: "user", timestamp: t, message: { content } });
const WAKE =
  '<relay from="coordinator"><note>Build the ideas vault</note></relay>' +
  '<wake><message trigger="true" from="human" trust="principal">can u add my ideas &amp; notes</message></wake>';

describe("readPrompt", () => {
  it("splits a project thread into Siddh's words and the task", () => {
    expect(readPrompt(WAKE)).toEqual({
      said: ["can u add my ideas & notes"],
      task: "Build the ideas vault",
      wrapped: true,
    });
  });
  it("keeps a plain prompt as his words", () => {
    expect(readPrompt('@"/tmp/a.png" fix the calendar')).toEqual({
      said: ["fix the calendar"],
      task: "",
      wrapped: false,
    });
  });
});

describe("readSession", () => {
  it("counts active minutes with breaks capped, and collects PRs", () => {
    const text = [
      user("2026-12-08T15:00:00Z", WAKE),
      line({ type: "assistant", timestamp: "2026-12-08T15:05:00Z" }),
      // a 2 hour gap counts as 10 minutes
      user("2026-12-08T17:05:00Z", [{ type: "text", text: "ok merge" }]),
      line({ type: "pr-link", timestamp: "2026-12-08T17:06:00Z", prUrl: "https://github.com/a/b/pull/1" }),
      line({ type: "pr-link", timestamp: "2026-12-08T17:07:00Z", prUrl: "https://github.com/a/b/pull/1" }),
      user("2026-12-08T17:07:00Z", [{ type: "tool_result", content: "x" }]),
      "not json",
    ].join("\n");
    const s = readSession(text, "stack", from, to)!;
    expect(s.minutes).toBe(17);
    expect(s.task).toBe("Build the ideas vault");
    expect(s.said).toEqual(["can u add my ideas & notes", "ok merge"]);
    expect(s.prs).toEqual([{ url: "https://github.com/a/b/pull/1", title: "", merged: false }]);
    expect(s.days).toEqual(["2026-12-08"]);
  });

  it("skips one-shot automated runs and work outside the week", () => {
    expect(
      readSession(user("2026-12-08T15:00:00Z", "You write a short summary"), "stack", from, to),
    ).toBeNull();
    expect(readSession(user("2026-12-01T15:00:00Z", WAKE), "stack", from, to)).toBeNull();
  });
});

describe("readClaudeWork", () => {
  it("reads every project folder and names it by its last part", () => {
    const root = mkdtempSync(join(tmpdir(), "cw-"));
    mkdirSync(join(root, "-Users-me-outputs-stack"));
    writeFileSync(join(root, "-Users-me-outputs-stack", "a.jsonl"), user("2026-12-09T15:00:00Z", WAKE));
    writeFileSync(join(root, "-Users-me-outputs-stack", "notes.txt"), "ignored");
    const work = readClaudeWork(from, to, root);
    expect(work.map((w) => w.project)).toEqual(["stack"]);
    expect(readClaudeWork(from, to, join(root, "missing"))).toEqual([]);
  });

  it("fills PR titles once per PR and survives a failed lookup", () => {
    let calls = 0;
    const s = { project: "p", days: [], minutes: 1, task: "", said: [] };
    const pr = { url: "u", title: "", merged: false };
    const out = withPrTitles(
      [
        { ...s, prs: [pr] },
        { ...s, prs: [pr, { ...pr, url: "bad" }] },
      ],
      (url) => (calls++, url === "u" ? { title: "Add vault", merged: true } : null),
    );
    expect(calls).toBe(2);
    expect(out[1]!.prs).toEqual([
      { url: "u", title: "Add vault", merged: true },
      { url: "bad", title: "", merged: false },
    ]);
  });
});
