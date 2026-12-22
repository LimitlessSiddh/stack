import { ExternalLink } from "lucide-react";
import { planRange } from "../plan-ui.js";
import { planClock, type DayThread } from "@stack/core";
import { stamp } from "./thread-text.js";
import "./threads.css";

/** A day's threads: what to pick back up first, then what got finished, each in the order it happened. */
export function ThreadList({
  threads,
  picked,
  onPick,
}: {
  threads: DayThread[];
  picked: string | null;
  onPick: (id: string) => void;
}) {
  const parts = [
    { name: "Pick back up", state: "open", list: threads.filter((t) => t.open) },
    { name: "Finished", state: "done", list: threads.filter((t) => !t.open) },
  ].filter((p) => p.list.length);
  return (
    <div className="tl" role="group" aria-label="Threads">
      {parts.map(({ name, state, list }) => (
        <section key={state} className={state} aria-label={name}>
          <h4>
            {name}
            <span>{list.length}</span>
          </h4>
          {list.map((t) => (
            <button key={t.id} className="tl-row" aria-pressed={picked === t.id} onClick={() => onPick(t.id)}>
              <span className="tl-t">{t.title}</span>
              <span className="tl-when">{t.at === null ? "Time unknown" : planClock(t.at)}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

/** One thread in full: every time Claude has for it, and a way back to it. */
export function ThreadDetail({ t }: { t: DayThread }) {
  return (
    <div className="td">
      <dl>
        <dt>Project</dt>
        <dd>{t.project}</dd>
        <dt>Started</dt>
        <dd>{t.startedAt ? stamp(t.startedAt) : "Time unknown"}</dd>
        <dt>Finished</dt>
        <dd className={t.open ? "open" : "done"}>
          {t.open ? "Still open" : t.resolvedAt ? stamp(t.resolvedAt) : "Time unknown"}
        </dd>
        {t.active.length ? (
          <>
            <dt>Active</dt>
            <dd>
              {t.active.map((s) => (
                <span key={s.start}>
                  {s.start === s.end ? planClock(s.start) : planRange(s.start, s.end)}
                </span>
              ))}
            </dd>
          </>
        ) : null}
      </dl>
      <p>Shows when the thread was active that day, not hours worked. It doesn't count toward your day.</p>
      <a className="bf-btn wide" href={t.url} target="_blank" rel="noreferrer">
        {t.open ? "Continue in Claude" : "Open in Claude"}
        <ExternalLink className="i s" strokeWidth={1.75} aria-hidden />
      </a>
    </div>
  );
}
