import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Play, Plus, Square, Timer, X } from "lucide-react";
import { RULES, TIMER_RULES, fmtMinutes, liveMinutes, type RunningTimer } from "@stack/core";
import { ApiError, discardTimer, startTimer, stopTimer, useTimer, type TimerStopped } from "../api.js";
import { shortDate } from "../format.js";
import { Ico } from "./Ideas.js";

/** Re-renders every second while a timer runs. */
export function useNow(on: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** 1:23:05 */
export function clock(t: RunningTimer, now: Date): string {
  const s = Math.max(0, Math.floor((now.getTime() - new Date(t.startedAt).getTime()) / 1000));
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

/** What the toast says after a stop. */
export function stoppedText(r: TimerStopped, today: string): string {
  const got = r.logged.filter((l) => l.minutes > 0);
  if (!got.length) return "Under a minute, so nothing was logged.";
  const where = got
    .map(
      (l) =>
        `${fmtMinutes(l.minutes)}${got.length > 1 ? ` to ${l.date === today ? "today" : shortDate(l.date)}` : ""}`,
    )
    .join(" and ");
  return r.capped
    ? `Timer was left on, so it stopped at ${TIMER_RULES.maxHours} h. Logged ${where}. Fix the day if that's off.`
    : `Logged ${where} of ${r.label}.`;
}

/** Live minutes the running timer adds to this day, for the Work bar. */
export function useLiveWork(date: string): number {
  const { data } = useTimer();
  const now = useNow(!!data?.timer);
  return liveMinutes(data?.timer ?? null, date, now);
}

/**
 * Start and stop work on the Work pillar. One tap on a name starts it; Stop puts the time on the day.
 * `beforeStop` saves anything the day editor still has waiting, `afterStop` reloads it.
 */
export function WorkTimer({
  today,
  labels,
  beforeStop,
  afterStop,
}: {
  today: string;
  /** names already on today's Work pillar, offered first */
  labels: string[];
  beforeStop: () => Promise<void>;
  afterStop: (msg: string) => Promise<void>;
}) {
  const qc = useQueryClient();
  const { data } = useTimer();
  const t = data?.timer ?? null;
  const now = useNow(!!t);
  const [own, setOwn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (own !== null) input.current?.focus();
  }, [own]);

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't reach Stack. Is the app running?");
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ["timer"] });
    }
  };
  const start = (label: string) =>
    run(async () => {
      const r = await startTimer(label);
      qc.setQueryData(["timer"], r);
      setOwn(null);
    });
  const stop = () =>
    run(async () => {
      await beforeStop();
      const r = await stopTimer();
      qc.setQueryData(["timer"], { timer: null });
      await afterStop(stoppedText(r, today));
    });
  const drop = () =>
    run(async () => {
      await discardTimer();
      qc.setQueryData(["timer"], { timer: null });
    });

  if (!data) return null;
  if (t)
    return (
      <div className="wt on" role="timer" aria-label={`${t.label} timer`}>
        <span className="wt-dot" aria-hidden />
        <span className="wt-l">
          <span className="wt-k">Timing</span>
          <span className="tt">{t.label}</span>
        </span>
        <span className="wt-clock">{clock(t, now)}</span>
        <button className="btn primary sm" onClick={stop} disabled={busy}>
          <Ico I={Square} cls="i s" />
          Stop
        </button>
        <button className="wt-x" aria-label="Throw away this timer" onClick={drop} disabled={busy}>
          <Ico I={X} cls="i s" />
        </button>
        {err && <p className="err wt-err">{err}</p>}
      </div>
    );

  const names = [...new Set([...labels, ...TIMER_RULES.labels].map((l) => l.trim()).filter(Boolean))].slice(
    0,
    3,
  );
  return (
    <div className="wt">
      <span className="wt-k">
        <Ico I={Timer} cls="i s" />
        Timer
      </span>
      {own === null ? (
        <div className="adds">
          {names.map((l) => (
            <button className="chip" key={l} onClick={() => start(l)} disabled={busy}>
              <Ico I={Play} cls="i s" />
              {l}
            </button>
          ))}
          <button className="chip own" aria-label="Time something else" onClick={() => setOwn("")}>
            <Ico I={Plus} cls="i s" />
          </button>
        </div>
      ) : (
        <form
          className="wt-own"
          onSubmit={(e) => {
            e.preventDefault();
            if (own.trim()) void start(own);
          }}
        >
          <input
            ref={input}
            value={own}
            maxLength={RULES.maxLabelLength}
            placeholder="What are you working on?"
            aria-label="What are you working on?"
            onChange={(e) => setOwn(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setOwn(null)}
          />
          <button className="btn primary sm" disabled={!own.trim() || busy}>
            <Ico I={Play} cls="i s" />
            Start
          </button>
        </form>
      )}
      {err && <p className="err wt-err">{err}</p>}
    </div>
  );
}

/** The running timer in the top bar, on every page. Tapping it opens the day. */
export function TimerPill({ onOpen }: { onOpen: () => void }) {
  const { data } = useTimer();
  const t = data?.timer ?? null;
  const now = useNow(!!t);
  if (!t) return null;
  return (
    <button className="wt-pill" onClick={onOpen} aria-label={`${t.label} timer running, open today`}>
      <span className="wt-dot" aria-hidden />
      <span className="tt">{t.label}</span>
      <span className="wt-clock">{clock(t, now)}</span>
    </button>
  );
}
