import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Briefcase, Play, Square, Trash2 } from "lucide-react";
import { PILLAR_NAME, RULES, TIMER_RULES, fmtMinutes, totals } from "@stack/core";
import { ApiError, discardTimer, startTimer, stopTimer, useDay, useTimer } from "../../../api.js";
import { clock, stoppedText, useLiveWork, useNow } from "../../../components/WorkTimer.js";
import { Sheet } from "../../phone-ui.js";

const hm = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** Start, stop or throw away the work timer, with today's Work beside it. */
export function TimerSheet({
  open,
  onClose,
  today,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  onSaved: (msg: string) => void;
}) {
  const qc = useQueryClient();
  const { data } = useTimer();
  const t = data?.timer ?? null;
  const now = useNow(open && !!t);
  const live = useLiveWork(today);
  const { data: day } = useDay(today);
  const work = (day?.log?.entries ?? []).filter((e) => e.pillar === "work");
  const logged = Math.round(totals(work).workHours * 60);
  const goal = RULES.workHours * 60;
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't reach Stack. Is the Mac awake?");
    } finally {
      setBusy(false);
    }
  };
  const start = () =>
    run(async () => {
      const r = await startTimer(label.trim());
      qc.setQueryData(["timer"], r);
      setLabel("");
    });
  const stop = () =>
    run(async () => {
      const r = await stopTimer();
      qc.setQueryData(["timer"], { timer: null });
      onSaved(stoppedText(r, today));
      onClose();
      await qc.invalidateQueries();
    });
  const drop = () =>
    run(async () => {
      await discardTimer();
      qc.setQueryData(["timer"], { timer: null });
      onSaved("Timer thrown away. Nothing was logged.");
      onClose();
    });

  const names = [
    ...new Set([...work.map((e) => e.label), ...TIMER_RULES.labels].map((l) => l.trim()).filter(Boolean)),
  ].slice(0, 6);
  const after = logged + live;
  const full = Math.max(goal, after) || 1;

  const footer = t ? (
    <div className="mt-foot">
      <button className="m-big quiet" onClick={drop} disabled={busy}>
        <Trash2 className="m-i s" strokeWidth={1.75} aria-hidden />
        Discard
      </button>
      <button className="m-big" onClick={stop} disabled={busy}>
        <Square className="m-i s" strokeWidth={1.75} fill="currentColor" aria-hidden />
        Stop and log
      </button>
    </div>
  ) : (
    <button className="m-big" onClick={start} disabled={busy || !label.trim()}>
      <Play className="m-i s" strokeWidth={1.75} fill="currentColor" aria-hidden />
      Start
    </button>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Work timer" footer={footer}>
      {t ? (
        <div className="mt-run" role="timer" aria-label={`${t.label} timer`}>
          <span className="mt-label">{t.label}</span>
          <p className="mt-clock m-num">{clock(t, now)}</p>
          <p className="mt-counts m-num">
            Counts to {PILLAR_NAME.work} · <b>{fmtMinutes(after)}</b> of {RULES.workHours} h after this
          </p>
          <span className="mt-bar" aria-hidden>
            <i style={{ width: `${(logged / full) * 100}%` }} />
            <b style={{ width: `${(live / full) * 100}%` }} />
          </span>
        </div>
      ) : (
        <form
          className="mt-pick"
          onSubmit={(e) => {
            e.preventDefault();
            if (label.trim()) void start();
          }}
        >
          <input
            className="mt-input"
            value={label}
            maxLength={RULES.maxLabelLength}
            placeholder="What are you working on?"
            aria-label="What are you working on?"
            enterKeyHint="go"
            onChange={(e) => setLabel(e.target.value)}
          />
          <div className="m-chips mt-names">
            {names.map((n) => (
              <button
                type="button"
                key={n}
                className={`m-chip${n === label.trim() ? " on" : ""}`}
                aria-pressed={n === label.trim()}
                onClick={() => setLabel(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </form>
      )}
      {err && <p className="mt-err">{err}</p>}

      <div className="mt-work">
        <div className="mt-work-h">
          <h3 className="m-h2">Today’s work</h3>
          <span className="m-num">{logged ? `${fmtMinutes(logged)} logged` : "Nothing logged"}</span>
        </div>
        <ul>
          {t && (
            <li>
              <span className="mt-ic">
                <i className="m-live-dot" />
              </span>
              <span className="mt-what">
                <span>{t.label}</span>
                <small className="m-num">Started {hm(new Date(t.startedAt))}</small>
              </span>
              <span className="m-num">{clock(t, now).replace(/:\d\d$/, "")}</span>
            </li>
          )}
          {work.map((e, i) => (
            <li key={i}>
              <span className="mt-ic">
                <Briefcase className="m-i s" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="mt-what">
                <span>{e.label || PILLAR_NAME.work}</span>
              </span>
              <span className="m-num mute">{fmtMinutes(Math.round(e.amount * 60))}</span>
            </li>
          ))}
          {!t && !work.length && <li className="mt-none">Start a timer and it lands here when you stop.</li>}
        </ul>
      </div>
    </Sheet>
  );
}
