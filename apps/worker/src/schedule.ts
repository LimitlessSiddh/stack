import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join, resolve } from "node:path";
import { REPO_ROOT } from "@stack/db";

/**
 * Background jobs on the Mac, run by launchd (built into macOS, free).
 *
 * - app: keeps Stack running at http://localhost:8788, starts at login, restarts if it stops.
 * - nightly: 11:30 PM and 4:10 AM, and at login. Writes Claude's summaries for days that changed, the weekly
 *   recap on Sunday night (recap.ts), and backs up the database. launchd runs a missed time when the Mac wakes, so a Mac asleep at 11:30 catches up.
 * - lastcall: 8 PM and 11 PM. Tells your phone what's left to win today (see lastcall.ts).
 * - brief: 9 AM every day (morning brief) and 5 PM Friday (weekend shield). See brief.ts.
 * - widget: every 10 minutes. Keeps the iPhone widget's "what's left to win today" fresh (see widget.ts).
 * - threads: every 10 minutes. Picks up the finished Claude threads a scheduled Claude task saved (see threads.ts).
 */
export const LABEL_PREFIX = "com.stack";
export const NIGHTLY_TIMES: [number, number][] = [
  [23, 30],
  [4, 10],
];

export const LAST_CALL_TIMES: [number, number][] = [
  [20, 0],
  [23, 0],
];

/** hour, minute, and optionally a weekday (0 = Sunday) */
export type JobTime = [hour: number, minute: number, weekday?: number];

export const BRIEF_JOB_TIMES: JobTime[] = [
  [9, 0],
  [17, 0, 5],
];

export interface JobSpec {
  label: string;
  args: string[];
  times?: JobTime[];
  /** run every this many seconds */
  interval?: number;
  keepAlive?: boolean;
  runAtLoad: boolean;
  log: string;
}

export interface Paths {
  node: string;
  repo: string;
  logDir: string;
  agentsDir: string;
}

export function defaultPaths(): Paths {
  return {
    node: process.execPath,
    repo: REPO_ROOT,
    logDir: resolve(REPO_ROOT, "data/logs"),
    agentsDir: join(homedir(), "Library/LaunchAgents"),
  };
}

export function jobSpecs(p: Paths): JobSpec[] {
  const tsx = ["--import", "tsx"];
  return [
    {
      label: `${LABEL_PREFIX}.app`,
      args: [p.node, ...tsx, join(p.repo, "apps/api/src/main.ts")],
      keepAlive: true,
      runAtLoad: true,
      log: join(p.logDir, "app.log"),
    },
    {
      label: `${LABEL_PREFIX}.nightly`,
      args: [p.node, ...tsx, join(p.repo, "apps/worker/src/cli.ts"), "nightly", "--scheduled"],
      times: NIGHTLY_TIMES,
      runAtLoad: true,
      log: join(p.logDir, "nightly.log"),
    },
    {
      label: `${LABEL_PREFIX}.lastcall`,
      args: [p.node, ...tsx, join(p.repo, "apps/worker/src/cli.ts"), "lastcall", "--scheduled"],
      times: LAST_CALL_TIMES,
      runAtLoad: false,
      log: join(p.logDir, "lastcall.log"),
    },
    {
      label: `${LABEL_PREFIX}.brief`,
      args: [p.node, ...tsx, join(p.repo, "apps/worker/src/cli.ts"), "brief", "--scheduled"],
      times: BRIEF_JOB_TIMES,
      runAtLoad: false,
      log: join(p.logDir, "brief.log"),
    },
    {
      label: `${LABEL_PREFIX}.widget`,
      args: [p.node, ...tsx, join(p.repo, "apps/worker/src/cli.ts"), "widget", "--scheduled"],
      interval: 600,
      runAtLoad: true,
      log: join(p.logDir, "widget.log"),
    },
    {
      label: `${LABEL_PREFIX}.threads`,
      args: [p.node, ...tsx, join(p.repo, "apps/worker/src/cli.ts"), "threads", "--scheduled"],
      interval: 600,
      runAtLoad: true,
      log: join(p.logDir, "threads.log"),
    },
  ];
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The launchd property list for one job. */
export function plist(j: JobSpec, p: Paths): string {
  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">`,
    `<plist version="1.0">`,
    `<dict>`,
    `  <key>Label</key><string>${esc(j.label)}</string>`,
    `  <key>ProgramArguments</key>`,
    `  <array>`,
    ...j.args.map((a) => `    <string>${esc(a)}</string>`),
    `  </array>`,
    `  <key>WorkingDirectory</key><string>${esc(p.repo)}</string>`,
    `  <key>EnvironmentVariables</key>`,
    `  <dict>`,
    // launchd starts jobs with a bare PATH; keep node's folder and ~/.local/bin (where claude lives) on it
    `    <key>PATH</key><string>${esc(`${resolve(p.node, "..")}:${join(homedir(), ".local/bin")}:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin`)}</string>`,
    `  </dict>`,
  ];
  if (j.times) {
    lines.push(`  <key>StartCalendarInterval</key>`, `  <array>`);
    for (const [h, m, wd] of j.times)
      lines.push(
        `    <dict>${wd === undefined ? "" : `<key>Weekday</key><integer>${wd}</integer>`}<key>Hour</key><integer>${h}</integer><key>Minute</key><integer>${m}</integer></dict>`,
      );
    lines.push(`  </array>`);
  }
  if (j.interval) lines.push(`  <key>StartInterval</key><integer>${j.interval}</integer>`);
  if (j.keepAlive)
    lines.push(`  <key>KeepAlive</key><true/>`, `  <key>ThrottleInterval</key><integer>10</integer>`);
  lines.push(
    `  <key>RunAtLoad</key><${j.runAtLoad}/>`,
    ...(j.keepAlive
      ? []
      : [`  <key>ProcessType</key><string>Background</string>`, `  <key>LowPriorityIO</key><true/>`]),
    `  <key>StandardOutPath</key><string>${esc(j.log)}</string>`,
    `  <key>StandardErrorPath</key><string>${esc(j.log)}</string>`,
    `</dict>`,
    `</plist>`,
    ``,
  );
  return lines.join("\n");
}

const domain = () => `gui/${userInfo().uid}`;
const launchctl = (...args: string[]) => spawnSync("launchctl", args, { encoding: "utf8" });

function requireMac() {
  if (process.platform !== "darwin")
    throw new Error("Background jobs use macOS launchd; run this on the Mac.");
}

export function install(p = defaultPaths()): string[] {
  requireMac();
  if (!existsSync(join(p.repo, "node_modules/tsx")))
    throw new Error("Dependencies are missing. Run pnpm install first.");
  mkdirSync(p.logDir, { recursive: true });
  mkdirSync(p.agentsDir, { recursive: true });
  return jobSpecs(p).map((j) => {
    const file = join(p.agentsDir, `${j.label}.plist`);
    launchctl("bootout", `${domain()}/${j.label}`);
    writeFileSync(file, plist(j, p));
    const r = launchctl("bootstrap", domain(), file);
    if (r.status !== 0) throw new Error(`launchd refused ${j.label}: ${(r.stderr || r.stdout).trim()}`);
    return `${j.label}: installed`;
  });
}

export function remove(p = defaultPaths()): string[] {
  requireMac();
  return jobSpecs(p).map((j) => {
    launchctl("bootout", `${domain()}/${j.label}`);
    const file = join(p.agentsDir, `${j.label}.plist`);
    if (existsSync(file)) rmSync(file);
    return `${j.label}: removed`;
  });
}

/** Restart the app after an update. */
export function restartApp(): void {
  requireMac();
  launchctl("kickstart", "-k", `${domain()}/${LABEL_PREFIX}.app`);
}

export interface JobState {
  label: string;
  installed: boolean;
  loaded: boolean;
  staleNode: boolean;
  lastExit: string | null;
}

export function status(p = defaultPaths()): JobState[] {
  return jobSpecs(p).map((j) => {
    const file = join(p.agentsDir, `${j.label}.plist`);
    const installed = existsSync(file);
    const node = installed
      ? /<array>\s*<string>([^<]+)<\/string>/.exec(readFileSync(file, "utf8"))?.[1]
      : null;
    const r = process.platform === "darwin" ? launchctl("print", `${domain()}/${j.label}`) : null;
    return {
      label: j.label,
      installed,
      loaded: r?.status === 0,
      staleNode: !!node && !existsSync(node),
      lastExit: r?.stdout.match(/last exit code = (.+)/)?.[1]?.trim() ?? null,
    };
  });
}

/** Keep log files small. */
export function trimLog(file: string, maxBytes = 1_000_000, keepBytes = 200_000) {
  try {
    if (!existsSync(file) || statSync(file).size <= maxBytes) return;
    const buf = readFileSync(file);
    const tail = buf.subarray(buf.length - keepBytes);
    writeFileSync(file, tail.subarray(tail.indexOf(10) + 1));
  } catch {
    /* not worth failing a run over */
  }
}

/** A banner in Notification Center. Best effort, Mac only. */
export function notify(title: string, body: string) {
  if (process.platform !== "darwin") return;
  const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  spawnSync("osascript", ["-e", `display notification ${q(body)} with title ${q(title)}`]);
}
