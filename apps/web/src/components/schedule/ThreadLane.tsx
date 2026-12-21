import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { planRange } from "../plan-ui.js";
import { planClock, type DayThread } from "@stack/core";
import { layoutThreads, stamp, threadLine } from "./thread-layout.js";
import "./threads.css";

/** a label is a title line and a time line */
const LABEL = 44;
const ANCHOR = 12;
/** bar columns, then room for the line that ties a bar to its label */
const BAR = 7;
const LEAD = 28;

/**
 * Finished threads on the same hours as the plan. No boxes, so they never look like something you
 * planned: a thin bar marks the real times, a line leads to the title.
 */
export function ThreadLane({
  threads,
  hourPx,
  picked,
  onPick,
}: {
  threads: DayThread[];
  hourPx: number;
  picked: string | null;
  onPick: (id: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const l = layoutThreads(threads, hourPx, LABEL, ANCHOR);
  const rail = Math.max(1, l.cols) * BAR;
  const lit = hover ?? picked;
  const cls = (id: string) => (lit === id ? " lit" : lit ? " dim" : "");
  return (
    <div className="tl" role="group" aria-label="Finished threads">
      <div className="tl-day" style={{ height: l.height + 1 }}>
        <svg className="tl-leads" width={rail + LEAD} height={l.height} aria-hidden>
          {l.labels.map(({ thread, top, mark }) => (
            <path
              key={thread.id}
              className={cls(thread.id)}
              d={`M${rail} ${mark + 0.5}H${rail + 6}L${rail + LEAD - 10} ${top + ANCHOR + 0.5}H${rail + LEAD - 4}`}
            />
          ))}
        </svg>
        {l.links.map((b) => (
          <i
            key={b.id}
            className={`tl-link${cls(b.id)}`}
            style={{ top: b.top, height: b.height, left: rail - (b.col + 1) * BAR }}
          />
        ))}
        {l.bars.map((b) => (
          <i
            key={`${b.id}-${b.top}`}
            className={`tl-bar${cls(b.id)}`}
            style={{ top: b.top, height: b.height, left: rail - (b.col + 1) * BAR }}
            onPointerEnter={() => setHover(b.id)}
            onPointerLeave={() => setHover(null)}
          />
        ))}
        {l.labels.map(({ thread, top }) => (
          <ThreadLabel
            key={thread.id}
            t={thread}
            cls={cls(thread.id)}
            style={{ position: "absolute", top, left: rail + LEAD, right: 0, height: LABEL }}
            picked={picked === thread.id}
            onPick={onPick}
            onHover={setHover}
          />
        ))}
      </div>
      {l.unknown.length ? (
        <div className="tl-unknown" style={{ paddingLeft: rail + LEAD }}>
          {l.unknown.map((t) => (
            <ThreadLabel
              key={t.id}
              t={t}
              cls={cls(t.id)}
              style={{ height: LABEL }}
              picked={picked === t.id}
              onPick={onPick}
              onHover={setHover}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ThreadLabel({
  t,
  cls,
  style,
  picked,
  onPick,
  onHover,
}: {
  t: DayThread;
  cls: string;
  style: React.CSSProperties;
  picked: boolean;
  onPick: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  return (
    <button
      className={`tl-label${cls}`}
      style={style}
      aria-pressed={picked}
      onClick={() => onPick(t.id)}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(t.id)}
      onPointerLeave={() => onHover(null)}
    >
      <span className="tl-t">{t.title}</span>
      <span className="tl-when">{threadLine(t)}</span>
    </button>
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
        <dd>{t.resolvedAt ? stamp(t.resolvedAt) : "Time unknown"}</dd>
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
        Open in Claude
        <ExternalLink className="i s" strokeWidth={1.75} aria-hidden />
      </a>
    </div>
  );
}
