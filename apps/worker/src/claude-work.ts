import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { keyOf, type ClaudeSession } from "@stack/core";

/**
 * The work Siddh did with Claude in a time window, read from Claude Code's own transcripts on the Mac
 * (~/.claude/projects/<folder>/<session>.jsonl). Free and local: desktop Code sessions and this
 * project's threads (which run on the Mac) all land there. Nothing is sent anywhere but the recap prompt.
 */
export const CLAUDE_PROJECTS = join(homedir(), ".claude/projects");

/** Gaps longer than this between two lines of a session count as a break, not work. */
const IDLE_MS = 10 * 60_000;

interface Line {
  type?: string;
  timestamp?: string;
  cwd?: string;
  isSidechain?: boolean;
  message?: { content?: unknown };
  prUrl?: string;
}

const textOf = (content: unknown): string =>
  typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content
          .filter(
            (p): p is { type: string; text: string } => p?.type === "text" && typeof p.text === "string",
          )
          .map((p) => p.text)
          .join(" ")
      : "";

const unescape = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .trim();

/**
 * One prompt split into what Siddh typed and the task brief. Project threads wrap his words in
 * <message from="human">…</message> and the brief in <note>…</note>; a plain prompt is all his.
 */
export function readPrompt(raw: string): { said: string[]; task: string; wrapped: boolean } {
  const wrapped = /<(wake|relay)\b/.test(raw);
  if (!wrapped) {
    const said = raw.replace(/@"[^"]*"/g, "").trim();
    return { said: said && !said.startsWith("<") ? [said] : [], task: "", wrapped };
  }
  const said = [...raw.matchAll(/<message\b[^>]*from="human"[^>]*>([\s\S]*?)<\/message>/g)].map((m) =>
    unescape(m[1]!),
  );
  const task = unescape(/<note>([\s\S]*?)<\/note>/.exec(raw)?.[1] ?? "");
  return { said: said.filter((s) => s && !s.startsWith("[Image")), task, wrapped };
}

/** One transcript file to a session, or null when it isn't real work in the window. */
export function readSession(text: string, project: string, from: Date, to: Date): ClaudeSession | null {
  const times: number[] = [];
  const said: string[] = [];
  const prs = new Set<string>();
  let task = "";
  let wrapped = false;
  let prompts = 0;
  for (const row of text.split("\n")) {
    if (!row.trim()) continue;
    let l: Line;
    try {
      l = JSON.parse(row) as Line;
    } catch {
      continue;
    }
    if (l.isSidechain) continue;
    const t = l.timestamp ? Date.parse(l.timestamp) : NaN;
    if (!Number.isFinite(t) || t < from.getTime() || t >= to.getTime()) continue;
    times.push(t);
    if (l.type === "pr-link" && l.prUrl) prs.add(l.prUrl);
    if (l.type !== "user") continue;
    const raw = textOf(l.message?.content);
    // tool results and hook output come back as user lines with no typed text
    if (!raw.trim() || raw.startsWith("<system-reminder>") || raw.startsWith("<command-")) continue;
    prompts++;
    const p = readPrompt(raw);
    wrapped ||= p.wrapped;
    if (!task && p.task) task = p.task;
    said.push(...p.said);
  }
  // ponytail: a one-prompt run with no thread wrapper is an automated `claude -p` call (nightly summary,
  // Flow research), not Siddh working. A real one-message desktop chat is missed; fine for a weekly recap.
  if (!times.length || (!wrapped && prompts < 2)) return null;
  times.sort((a, b) => a - b);
  let ms = 0;
  for (let i = 1; i < times.length; i++) ms += Math.min(times[i]! - times[i - 1]!, IDLE_MS);
  return {
    project,
    days: [...new Set(times.map((t) => keyOf(new Date(t - 4 * 3600_000))))],
    minutes: Math.max(1, Math.round(ms / 60_000)),
    task,
    said: [...new Set(said)],
    prs: [...prs].map((url) => ({ url, title: "", merged: false })),
  };
}

/** "-Users-siddhpatel-outputs-stack" → "stack" */
const projectName = (dir: string) => dir.split("-").filter(Boolean).at(-1) ?? dir;

/** Every session with work between from and to. Files untouched since before `from` are skipped. */
export function readClaudeWork(from: Date, to: Date, root = CLAUDE_PROJECTS): ClaudeSession[] {
  let dirs: string[];
  try {
    dirs = readdirSync(root);
  } catch {
    return [];
  }
  const out: ClaudeSession[] = [];
  for (const dir of dirs) {
    let files: string[];
    try {
      files = readdirSync(join(root, dir)).filter((f) => f.endsWith(".jsonl"));
    } catch {
      continue;
    }
    for (const f of files) {
      const path = join(root, dir, f);
      if (statSync(path).mtimeMs < from.getTime()) continue;
      const s = readSession(readFileSync(path, "utf8"), projectName(dir), from, to);
      if (s) out.push(s);
    }
  }
  return out;
}

export type PrLookup = (url: string) => { title: string; merged: boolean } | null;

/** PR title and state from GitHub, through the gh CLI already signed in on the Mac. Best effort. */
export const ghPr: PrLookup = (url) => {
  const r = spawnSync("gh", ["pr", "view", url, "--json", "title,state"], {
    encoding: "utf8",
    timeout: 15_000,
  });
  if (r.status !== 0) return null;
  try {
    const j = JSON.parse(r.stdout) as { title?: string; state?: string };
    return { title: j.title ?? "", merged: j.state === "MERGED" };
  } catch {
    return null;
  }
};

/** Fill in PR titles, one lookup per PR. */
export function withPrTitles(work: ClaudeSession[], lookup: PrLookup = ghPr): ClaudeSession[] {
  const seen = new Map<string, ReturnType<PrLookup>>();
  return work.map((s) => ({
    ...s,
    prs: s.prs.map((p) => {
      if (!seen.has(p.url)) seen.set(p.url, lookup(p.url));
      return { ...p, ...(seen.get(p.url) ?? {}) };
    }),
  }));
}
