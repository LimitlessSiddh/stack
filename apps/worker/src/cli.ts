import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { isDateKey, isWeekKey, logicalToday } from "@stack/core";
import { eq, jobRuns, lastRun, openDb, schema } from "@stack/db";
import { backup } from "./backup.js";
import { defaultPaths, install, notify, remove, restartApp, status, trimLog } from "./schedule.js";
import { NTFY_SERVER, ensureTopic, runLastCall } from "./lastcall.js";
import { runBrief } from "./brief.js";
import { writeNudge } from "./nudge.js";
import { runWidgetPush, setWidgetTopic } from "./widget.js";
import { writeRecaps } from "./recap.js";
import { writeSummaries } from "./summary.js";
import { pullThreads } from "./threads.js";

const [cmd, ...rest] = process.argv.slice(2);
const scheduled = rest.includes("--scheduled");
const stamp = () => new Date().toLocaleString();

async function nightly() {
  const db = openDb();
  const started = new Date().toISOString();
  const id = db
    .insert(jobRuns)
    .values({ job: "nightly", startedAt: started })
    .returning({ id: jobRuns.id })
    .get().id;
  let ok = true;
  const notes: string[] = [];
  try {
    const run = await writeSummaries(db);
    notes.push(
      `${run.written.length} summaries (${run.written.filter((w) => w.source === "claude").length} by Claude)`,
    );
    if (run.problem) {
      ok = false;
      notes.push(run.problem);
      if (scheduled) notify("Stack", `Summary used plain bullets: ${run.problem}`);
    }
  } catch (e) {
    ok = false;
    notes.push(`summaries failed: ${(e as Error).message}`);
  }
  try {
    // after the day summaries, so Sunday's own bullets are in the week's recap
    const r = await writeRecaps(db);
    if (r.written.length) notes.push(`recap ${r.written.join(", ")}`);
    if (r.problem) {
      ok = false;
      notes.push(`recap: ${r.problem}`);
      if (scheduled) notify("Stack", `Weekly recap didn't write: ${r.problem}`);
    }
  } catch (e) {
    ok = false;
    notes.push(`recap failed: ${(e as Error).message}`);
  }
  try {
    // after the recap; a no-op once this week (or, Sunday night, next week) has its pick
    const n = await writeNudge(db);
    if (n.note !== "already picked") notes.push(`nudge ${n.week}: ${n.note}`);
  } catch (e) {
    ok = false;
    notes.push(`nudge failed: ${(e as Error).message}`);
  }
  try {
    notes.push(`backup ${await backup(db)}`);
  } catch (e) {
    ok = false;
    notes.push(`backup failed: ${(e as Error).message}`);
  }
  db.update(schema.jobRuns)
    .set({ finishedAt: new Date().toISOString(), ok, note: notes.join("; ") })
    .where(eq(schema.jobRuns.id, id))
    .run();
  console.log(`[${stamp()}] nightly: ${notes.join("; ")}`);
  if (scheduled) trimLog(join(defaultPaths().logDir, "nightly.log"));
}

async function main() {
  switch (cmd) {
    case "nightly":
      return nightly();
    case "summary": {
      const db = openDb();
      const date = rest.find(isDateKey);
      const run = await writeSummaries(db, {
        dates: date ? [date] : undefined,
        force: rest.includes("--force"),
      });
      console.log(
        run.written.length
          ? run.written.map((w) => `${w.date}: ${w.source}`).join("\n")
          : "Nothing to write.",
      );
      if (run.problem) console.log(`Problem: ${run.problem}`);
      return;
    }
    case "recap": {
      const db = openDb();
      const week = rest.find(isDateKey);
      if (week && !isWeekKey(week)) return console.log("Use the week's Monday, YYYY-MM-DD.");
      const run = await writeRecaps(db, {
        weeks: week ? [week] : undefined,
        force: rest.includes("--force"),
      });
      console.log(run.written.length ? `Wrote ${run.written.join(", ")}` : "Nothing to write.");
      if (run.problem) console.log(`Problem: ${run.problem}`);
      return;
    }
    case "nudge": {
      const n = await writeNudge(openDb(), { force: rest.includes("--force") });
      return console.log(`${n.week}: ${n.note}`);
    }
    case "backup":
      return console.log(`Saved ${await backup(openDb())}`);
    case "lastcall": {
      const db = openDb();
      if (rest[0] === "setup")
        return console.log(
          `In the ntfy app, subscribe to this topic:\n${ensureTopic(db)}\n(server ${NTFY_SERVER})`,
        );
      try {
        console.log(`[${stamp()}] ${await runLastCall(db, { force: rest[0] === "test" })}`);
      } catch (e) {
        if (scheduled) notify("Stack", `Last call didn't reach your phone: ${(e as Error).message}`);
        throw e;
      } finally {
        if (scheduled) trimLog(join(defaultPaths().logDir, "lastcall.log"));
      }
      return;
    }
    case "brief": {
      const db = openDb();
      const force = rest[0] === "test" ? (rest[1] === "shield" ? "shield" : "morning") : undefined;
      try {
        console.log(`[${stamp()}] ${await runBrief(db, { force })}`);
      } catch (e) {
        if (scheduled) notify("Stack", `The brief didn't reach your phone: ${(e as Error).message}`);
        throw e;
      } finally {
        if (scheduled) trimLog(join(defaultPaths().logDir, "brief.log"));
      }
      return;
    }
    case "widget": {
      const db = openDb();
      if (rest[0] === "setup") {
        setWidgetTopic(db, rest[1] ?? "");
        return console.log("Widget topic saved.");
      }
      try {
        const note = await runWidgetPush(db, { force: rest.includes("--force") });
        // every 10 minutes: keep the log to real sends and problems
        if (!scheduled || note !== "no change") console.log(`[${stamp()}] widget: ${note}`);
      } finally {
        if (scheduled) trimLog(join(defaultPaths().logDir, "widget.log"));
      }
      return;
    }
    case "threads": {
      try {
        const run = await pullThreads(openDb());
        // every 10 minutes: keep the log to real changes and problems
        if (!scheduled || run.files || run.problems.length) console.log(`[${stamp()}] threads: ${run.note}`);
        if (scheduled && run.problems.length)
          notify("Stack", `Some threads weren't saved: ${run.problems[0]}`);
      } finally {
        if (scheduled) trimLog(join(defaultPaths().logDir, "threads.log"));
      }
      return;
    }
    case "schedule": {
      const sub = rest[0] ?? "status";
      if (sub === "install") return console.log(install().join("\n"));
      if (sub === "remove") return console.log(remove().join("\n"));
      if (sub === "restart") return restartApp();
      return console.log(
        status()
          .map(
            (s) =>
              `${s.label}: ${s.loaded ? "running" : s.installed ? "installed, not loaded" : "not installed"}${s.staleNode ? " (node moved, reinstall)" : ""}`,
          )
          .join("\n"),
      );
    }
    case "health": {
      const db = openDb();
      const lines = [`Today (4 AM cutoff): ${logicalToday(new Date())}`];
      for (const s of process.platform === "darwin" ? status() : [])
        lines.push(
          `${s.label}: ${s.loaded ? "ok" : "NOT RUNNING"}${s.staleNode ? " (reinstall: node moved)" : ""}`,
        );
      const r = lastRun(db, "nightly");
      lines.push(
        r
          ? `Last nightly: ${r.startedAt} ${r.ok ? "ok" : "PROBLEM"}: ${r.note ?? ""}`
          : "Last nightly: never",
      );
      const c = spawnSync("claude", ["--version"], { encoding: "utf8" });
      lines.push(c.status === 0 ? `Claude Code: ${c.stdout.trim()}` : "Claude Code: not found");
      try {
        const res = await fetch(`http://127.0.0.1:${process.env.API_PORT ?? 8788}/api/health`);
        lines.push(`App: ${res.ok ? "running on http://localhost:8788" : `error ${res.status}`}`);
      } catch {
        lines.push("App: not running");
      }
      const lc = lastRun(db, "lastcall");
      lines.push(
        lc ? `Last call: ${lc.startedAt} ${lc.ok ? "ok" : "PROBLEM"}: ${lc.note ?? ""}` : "Last call: never",
      );
      const b = lastRun(db, "brief");
      lines.push(b ? `Brief: ${b.startedAt} ${b.ok ? "ok" : "PROBLEM"}: ${b.note ?? ""}` : "Brief: never");
      const t = lastRun(db, "threads");
      lines.push(
        t
          ? `Threads: ${t.startedAt} ${t.ok ? "ok" : "PROBLEM"}: ${t.note ?? ""}`
          : "Threads: none picked up yet",
      );
      return console.log(lines.join("\n"));
    }
    default:
      console.log(
        "Commands: nightly | summary [YYYY-MM-DD] [--force] | recap [Monday] [--force] | nudge [--force] | backup | lastcall [setup|test] | brief [test [shield]] | widget [setup <topic>] [--force] | threads | schedule [install|remove|restart|status] | health",
      );
  }
}

main().catch((e) => {
  console.error(`[${stamp()}] ${cmd} failed: ${(e as Error).message}`);
  process.exit(1);
});
