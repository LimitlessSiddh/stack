import { spawn } from "node:child_process";
import {
  addDays,
  contentHash,
  factBullets,
  isWon,
  logicalToday,
  parseBullets,
  summaryPrompt,
  type DayLog,
} from "@stack/core";
import { loadDays, saveSummary, type Db } from "@stack/db";

/** Asks Claude for bullets. Throws with a plain reason when it can't. */
export type Writer = (prompt: string) => Promise<string[]>;

/** Asks Claude and gets its reply text back. Throws with a plain reason when it can't. */
export type TextWriter = (prompt: string) => Promise<string>;

/** Run the Claude Code CLI signed in with your own plan. No API key, no per-call cost. */
export function claudeText(timeoutMs = 120_000): TextWriter {
  return (prompt) =>
    new Promise((resolve, reject) => {
      const child = spawn("claude", ["-p", prompt, "--output-format", "json"], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      let out = "";
      let err = "";
      const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(
          new Error(
            (e as NodeJS.ErrnoException).code === "ENOENT"
              ? "Claude Code isn't installed or not on PATH"
              : e.message,
          ),
        );
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        let result: string;
        try {
          result = String((JSON.parse(out) as { result?: unknown }).result ?? "");
        } catch {
          result = out;
        }
        if (code !== 0) {
          const detail = result || err;
          if (/authenticat|oauth|log ?in|unauthori[sz]ed|\b401\b/i.test(detail))
            return reject(new Error("Claude Code is signed out. Open Terminal, run claude, then /login"));
          if (/usage limit|rate limit|quota/i.test(detail))
            return reject(new Error("Claude Code hit your plan's usage limit"));
          return reject(
            new Error(code === null ? "Claude took too long" : `Claude failed: ${detail.slice(0, 200)}`),
          );
        }
        resolve(result);
      });
    });
}

export function claudeWriter(timeoutMs = 120_000): Writer {
  const ask = claudeText(timeoutMs);
  return async (prompt) => {
    const bullets = parseBullets(await ask(prompt));
    if (!bullets) throw new Error("Claude's reply had no bullets");
    return bullets;
  };
}

/** Days that need a (new) summary: anything changed since its last summary in the lookback window. */
export function staleDays(logs: Map<string, DayLog>, today: string, now: Date, lookbackDays = 14): DayLog[] {
  const from = addDays(today, -lookbackDays);
  // today is summarized from 11 PM on; earlier runs leave it alone
  const includeToday = now.getHours() >= 23 || logicalToday(now) !== today;
  return [...logs.values()].filter(
    (l) =>
      l.date >= from &&
      (l.date < today || (l.date === today && includeToday)) &&
      (l.entries.length > 0 || l.diary.trim() || l.rest) &&
      l.summaryHash !== contentHash(l),
  );
}

export interface SummaryRun {
  written: { date: string; source: "claude" | "auto" }[];
  problem: string | null;
}

export async function writeSummaries(
  db: Db,
  opts: { now?: Date; writer?: Writer; dates?: string[]; force?: boolean } = {},
): Promise<SummaryRun> {
  const now = opts.now ?? new Date();
  const today = logicalToday(now);
  const writer = opts.writer ?? claudeWriter();
  const logs = loadDays(db, addDays(today, -400), today);
  const todo = opts.dates
    ? opts.dates
        .map((d) => logs.get(d))
        .filter((l): l is DayLog => !!l && (opts.force || l.summaryHash !== contentHash(l)))
    : staleDays(logs, today, now);
  const run: SummaryRun = { written: [], problem: null };
  for (const log of todo) {
    let bullets: string[];
    let source: "claude" | "auto" = "claude";
    // rest days and empty days need no Claude: their plain bullets are final
    const plain = !!log.rest || (!log.entries.length && !log.diary.trim());
    if (plain) {
      bullets = factBullets(log);
      source = "auto";
    } else if (run.problem) {
      // Claude already failed this run; don't wait on it again for every day
      bullets = factBullets(log);
      source = "auto";
    } else {
      try {
        bullets = await writer(
          summaryPrompt(log, isWon(log.date, log.entries, !!log.workoutOff) ? "won" : "lost"),
        );
      } catch (e) {
        run.problem = (e as Error).message;
        bullets = factBullets(log);
        source = "auto";
      }
    }
    // a fallback summary keeps no hash, so the next run tries Claude again
    saveSummary(db, log.date, bullets, source, source === "claude" || plain ? contentHash(log) : "");
    run.written.push({ date: log.date, source });
  }
  return run;
}
