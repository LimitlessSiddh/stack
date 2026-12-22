import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { planRange } from "../plan-ui.js";
import { planClock, type DayThread } from "@stack/core";
import { layoutThreads, stamp, threadLine, type Lead } from "./thread-layout.js";
import "./threads.css";

/** a label is a title line and a time line */
const LABEL = 44;
const ANCHOR = 12;
/** a bar with the air around it, and the room one line needs to run down */
const COL = 10;
const BAR = 4;
const LANE = 7;
const GAP = 10;
const TICK = 16;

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
  const rail = Math.max(1, l.cols) * COL;
  // labels start after the last lane
  const text = rail + GAP + Math.max(0, l.lanes - 1) * LANE + TICK;
  const lit = hover ?? picked;
  const cls = (...ids: string[]) => (lit === null ? "" : ids.includes(lit) ? " lit" : " dim");
  const barX = (col: number) => rail - (col + 1) * COL;
  // the lit line goes last, over any stem it shares
  const leads = [...l.leads].sort((a, b) => Number(a.id === lit) - Number(b.id === lit));
  const px = (v: number) => Math.round(v) + 0.5;
  // beside its bar, or up from the top of it
  const start = (d: Lead) =>
    d.from < d.top
      ? `M${px(barX(d.col) + 1)} ${d.top}V${px(d.from)}`
      : `M${barX(d.col) + BAR + 3} ${px(d.from)}`;
  return (
    <div className="tl" role="group" aria-label="Finished threads">
      <div className="tl-day" style={{ height: l.height + 1 }}>
        <span className="tl-gutter" style={{ width: text }} aria-hidden />
        <svg className="tl-leads" width={text} height={l.height} aria-hidden>
          {leads.map((d) => (
            <path
              key={d.id}
              className={cls(d.id)}
              d={`${start(d)}H${px(rail + GAP + d.lane * LANE)}V${px(d.to)}H${text - 6}`}
            />
          ))}
        </svg>
        {l.links.map((b) => (
          <i
            key={b.ids[0]}
            className={`tl-link${cls(...b.ids)}`}
            style={{ top: b.top, height: b.height, left: barX(b.col) }}
          />
        ))}
        {l.bars.map((b) => (
          <i
            key={`${b.ids[0]}-${b.top}`}
            className={`tl-bar${cls(...b.ids)}`}
            style={{ top: b.top, height: b.height, left: barX(b.col) }}
            onPointerEnter={() => b.ids.length === 1 && setHover(b.ids[0]!)}
            onPointerLeave={() => setHover(null)}
          />
        ))}
        {l.labels.map(({ thread, top }) => (
          <ThreadLabel
            key={thread.id}
            t={thread}
            cls={cls(thread.id)}
            style={{ position: "absolute", top, left: text, right: 0, height: LABEL }}
            picked={picked === thread.id}
            onPick={onPick}
            onHover={setHover}
          />
        ))}
      </div>
      {l.unknown.length ? (
        <div className="tl-unknown" style={{ paddingLeft: text }}>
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
