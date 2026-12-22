import { useRef, useState } from "react";
import { Check, Plus, Utensils } from "lucide-react";
import { planClock, type DayThread, type PlanBlock, type PlanItem, type Span } from "@stack/core";
import { BlockIcon, KIND_NAME, Priority, inDay, planRange } from "../plan-ui.js";
import { clickSpan, hourLines, lengthLabel, minuteAt, nudgeSpan, pxAt, sameSpan } from "./grid-math.js";
import { useGridDrag } from "./useGridDrag.js";
import { ThreadList } from "./ThreadList.js";
import type { Selection } from "./useSchedule.js";

/** pixels per hour on the desktop grid: 9 AM to 2 AM is 952 px */
export const DESK_HOUR = 56;

interface Props {
  items: PlanItem[];
  blocks: PlanBlock[];
  /** the plan minute now, or -Infinity on another day */
  minute: number;
  sel: Selection;
  /** a Top 3 row hovered above, lit up here */
  hl: PlanItem | null;
  onSelect: (s: Selection) => void;
  onMove: (id: number, span: Span) => void;
  onTick: (b: PlanItem) => void;
  onDelete: (id: number) => void;
  /** a finished day: nothing can be added, moved or changed, only ticked */
  locked: boolean;
  threads: DayThread[];
  thread: string | null;
  onThread: (id: string) => void;
  /** open time clicked or dragged: where the new block goes */
  onCreate: (span: Span) => void;
}

/** What fits inside a block this many pixels tall. */
const fit = (px: number) => (px < 26 ? "xs" : px < 46 ? "row" : "tall");
const keyOf = (b: PlanItem) => (b.id != null ? `id-${b.id}` : `${b.kind}-${b.start}-${b.title}`);

/**
 * The day from 9 AM to 2 AM like a calendar's day view, and the place you edit it: drag open time to
 * add a block, drag a block to move it, drag an edge to change its length, click to open it.
 * Lunch and dinner are fixed. Arrow keys move the focused block (Alt+arrows change its end).
 */
export function DayGrid({
  items,
  blocks,
  minute,
  sel,
  hl,
  onSelect,
  onMove,
  onTick,
  onDelete,
  onCreate,
  locked,
  threads,
  thread,
  onThread,
}: Props) {
  const lane = useRef<HTMLDivElement>(null);
  const drag = useGridDrag({
    grid: lane,
    hourPx: DESK_HOUR,
    blocks,
    onMove,
    onPick: (id) => {
      onSelect({ mode: "edit", id });
      lane.current?.querySelector<HTMLElement>(`[data-block="${id}"]`)?.focus({ preventScroll: true });
    },
    // a click makes a half hour where you clicked; a drag makes what you dragged
    onCreate: (span, m) => {
      const s = span ?? clickSpan(blocks, m);
      if (s) onCreate(s);
    },
  });
  const y = (m: number) => pxAt(m, DESK_HOUR);
  // where a click would add a block, under a resting mouse
  const [hover, setHover] = useState<Span | null>(null);
  const trackHover = (e: React.PointerEvent) => {
    if (locked || e.pointerType !== "mouse" || e.buttons || e.target !== e.currentTarget)
      return setHover(null);
    const m = minuteAt(e.clientY - e.currentTarget.getBoundingClientRect().top, DESK_HOUR);
    const s = clickSpan(blocks, m);
    setHover((h) => (h && s && sameSpan(h, s) ? h : s));
  };
  const lines = hourLines();
  const d = drag.draft;
  const moving = d && d.gesture.kind !== "create" ? d.gesture.id : null;
  // the block that's being made: a drag, or one waiting in the editor
  const fresh = d?.gesture.kind === "create" ? d.span : sel?.mode === "new" ? sel.span : null;

  const keys = (e: React.KeyboardEvent, b: PlanItem) => {
    const id = b.id!;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      return onDelete(id);
    }
    if (e.key === "Escape") return onSelect(null);
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const delta = (e.key === "ArrowUp" ? -1 : 1) * (e.shiftKey ? 15 : 5);
    const span = nudgeSpan(blocks, id, delta, e.altKey ? "end" : "move");
    if (span && !sameSpan(span, b)) onMove(id, span);
  };

  const still = threads.filter((t) => t.open).length;
  return (
    <div className={`dg${threads.length ? " with-threads" : ""}`} style={{ minHeight: y(lines.at(-1)!) + 1 }}>
      {threads.length ? (
        <div className="dg-heads">
          <span>Planned</span>
          <span>
            Threads
            {threads.length > still ? <b className="done">{threads.length - still} finished</b> : null}
            {still ? <b className="open">{still} open</b> : null}
          </span>
        </div>
      ) : null}
      <div className="dg-hours" aria-hidden>
        {lines.map((m) => (
          <span key={m} style={{ top: y(m) }}>
            {planClock(m)}
          </span>
        ))}
      </div>
      <div
        style={{ height: y(lines.at(-1)!) + 1 }}
        className={`dg-lane${d ? " is-dragging" : ""}${locked ? " locked" : ""}`}
        ref={lane}
        onPointerDown={(e) => {
          setHover(null);
          if (!locked) drag.onOpen(e);
        }}
        onPointerMove={trackHover}
        onPointerLeave={() => setHover(null)}
        role="group"
        aria-label={`Schedule, 9 AM to 2 AM.${locked ? "" : " Drag open time to add a block."}`}
      >
        {lines.map((m) => (
          <i key={m} className="dg-line" style={{ top: y(m) }} />
        ))}
        {lines.slice(0, -1).map((m) => (
          <i key={`h${m}`} className="dg-line half" style={{ top: y(m + 30) }} />
        ))}

        {moving != null
          ? items
              .filter((b) => b.id === moving)
              .map((b) => (
                <i
                  key="ghost"
                  className="dg-ghost"
                  style={{ top: y(b.start), height: y(b.end) - y(b.start) }}
                />
              ))
          : null}

        {items.map((b) => {
          if (b.kind === "meal")
            return (
              <div
                key={keyOf(b)}
                className="dg-b k-meal"
                style={{ top: y(b.start), height: y(b.end) - y(b.start) }}
              >
                <span className="dg-in row">
                  <Utensils className="i s" strokeWidth={1.75} aria-hidden />
                  <span className="tt">{b.title}</span>
                  <span className="when">{planRange(b.start, b.end)}</span>
                </span>
              </div>
            );
          const saved = b.id != null;
          const isDrag = saved && moving === b.id;
          const at = isDrag ? d!.span : b;
          const h = y(at.end) - y(at.start);
          const size = fit(h);
          const now = !isDrag && b.start <= minute && minute < b.end;
          const picked = sel?.mode === "edit" && sel.id === b.id;
          const lit = !!hl && hl.start === b.start && hl.title === b.title;
          const cls = [
            "dg-b",
            `k-${b.kind}`,
            size,
            b.done ? "is-done" : "",
            now ? "is-now" : "",
            picked ? "is-picked" : "",
            lit ? "is-hl" : "",
            isDrag ? "is-drag" : "",
            saved ? "" : "is-saving",
          ].join(" ");
          const tag = KIND_NAME[b.kind];
          const range = planRange(at.start, at.end);
          return (
            <div key={keyOf(b)} className={cls} style={{ top: y(at.start), height: h }}>
              <button
                className="dg-hit"
                data-block={b.id}
                disabled={!saved}
                aria-label={`${b.title}, ${range}${b.done ? ", done" : ""}.${locked ? "" : " Enter to edit, arrows to move, Delete to remove."}`}
                aria-pressed={picked}
                onPointerDown={(e) => saved && !locked && drag.onBlock(e, b as PlanBlock)}
                onClick={(e) => e.detail === 0 && saved && !locked && onSelect({ mode: "edit", id: b.id! })}
                onKeyDown={(e) => saved && !locked && keys(e, b)}
              >
                <span className={`dg-in ${size}`}>
                  <span className="dg-line1">
                    <Priority n={b.priority} />
                    <span className="tt">{b.title}</span>
                    {size !== "tall" ? <span className="when">{range}</span> : null}
                  </span>
                  {size === "tall" ? (
                    <span className="dg-line2">
                      <span className="when">{range}</span>
                      <span className="len">{lengthLabel(at.end - at.start)}</span>
                      {tag ? <span className="tag">{tag}</span> : null}
                    </span>
                  ) : null}
                </span>
              </button>
              {b.kind !== "free" ? (
                <button
                  className="dg-tick"
                  aria-label={b.done ? `Undo ${b.title}` : `Mark ${b.title} done`}
                  aria-pressed={b.done}
                  disabled={!saved}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onTick(b)}
                >
                  {b.done ? <Check strokeWidth={2.5} aria-hidden /> : <BlockIcon b={b} />}
                </button>
              ) : (
                <span className="dg-tick" aria-hidden>
                  <BlockIcon b={b} />
                </span>
              )}
              {saved && !locked ? (
                <>
                  <span
                    className="dg-edge top"
                    onPointerDown={(e) => drag.onEdge(e, b as PlanBlock, "start")}
                    aria-hidden
                  />
                  <span
                    className="dg-edge bottom"
                    onPointerDown={(e) => drag.onEdge(e, b as PlanBlock, "end")}
                    aria-hidden
                  />
                </>
              ) : null}
            </div>
          );
        })}

        {fresh ? (
          <div
            className={`dg-b is-new ${fit(y(fresh.end) - y(fresh.start))}`}
            style={{ top: y(fresh.start), height: y(fresh.end) - y(fresh.start) }}
            aria-hidden
          >
            <span className="dg-in row">
              <span className="tt">New block</span>
              <span className="when">{planRange(fresh.start, fresh.end)}</span>
            </span>
          </div>
        ) : null}

        {hover && !d && !fresh ? (
          <div
            className="dg-hover"
            style={{ top: y(hover.start), height: y(hover.end) - y(hover.start) }}
            aria-hidden
          >
            <Plus strokeWidth={2} />
            {planRange(hover.start, hover.end)}
          </div>
        ) : null}

        {inDay(minute) ? (
          <div
            className="dg-now"
            style={{ top: y(minute) }}
            role="img"
            aria-label={`Now, ${planClock(minute)}`}
          >
            <i />
          </div>
        ) : null}
      </div>
      {threads.length ? <ThreadList threads={threads} picked={thread} onPick={onThread} /> : null}
    </div>
  );
}
