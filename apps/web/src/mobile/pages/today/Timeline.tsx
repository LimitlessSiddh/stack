import { useEffect, useRef } from "react";
import { Check, Moon, Utensils } from "lucide-react";
import { planClock, type PlanBlock, type PlanItem, type Span } from "@stack/core";
import { KIND_NAME, inDay } from "../../../components/plan-ui.js";
import { clickSpan } from "../../../components/schedule/grid-math.js";
import { useGridDrag } from "../../../components/schedule/useGridDrag.js";
import { HOUR, blockBox, blockState, dashRange, hourMarks, nowChip, y } from "./timelineMath.js";

const key = (b: PlanItem) => (b.id != null ? `id-${b.id}` : `${b.kind}-${b.start}-${b.title}`);

type BlockProps = {
  b: PlanItem;
  minute: number;
  nowBlock: PlanItem | null;
  /** where the block sits while it's dragged */
  at?: Span;
  picked: boolean;
  onPress: (e: React.PointerEvent, b: PlanBlock) => void;
  onPick: (id: number) => void;
  locked: boolean;
};

function Block({ b, minute, nowBlock, at, picked, onPress, onPick, locked }: BlockProps) {
  const { top, height, size } = blockBox(at ? { ...b, ...at } : b);
  const style = { top, height };
  const range = dashRange(at?.start ?? b.start, at?.end ?? b.end);
  if (b.kind === "meal")
    return (
      <div className="mt-b meal" style={style}>
        <Utensils className="m-i s" strokeWidth={1.75} aria-hidden />
        <span className="mt-t">{b.title}</span>
        <span className="mt-when m-num">{range}</span>
      </div>
    );
  const state = b.kind === "free" ? "free" : blockState(b, minute, nowBlock);
  const tag = KIND_NAME[b.kind];
  const check = b.done ? <Check className="mt-ok" strokeWidth={2.25} aria-hidden /> : null;
  const free = b.kind === "free" ? <Moon className="m-i s" strokeWidth={1.75} aria-hidden /> : null;
  const when = `${range}${state === "now" ? " · now" : ""}`;
  const body =
    size === "tall" ? (
      <>
        <span className="mt-col">
          <span className="mt-line">
            {check}
            {free}
            <span className="mt-t">{b.title}</span>
          </span>
          <span className="mt-when m-num">{when}</span>
        </span>
        {tag ? <span className="mt-tag">{tag}</span> : null}
      </>
    ) : (
      <>
        {check}
        {free}
        <span className="mt-t">{b.title}</span>
        <span className="mt-when m-num">{when}</span>
        {tag && size === "row" ? <span className="mt-tag">{tag}</span> : null}
      </>
    );
  const cls = `mt-b ${size} ${state}${at ? " lifted" : ""}${picked ? " picked" : ""}${b.id == null ? " saving" : ""}`;
  return (
    <button
      className={cls}
      style={style}
      disabled={b.id == null || locked}
      aria-label={`${b.title}, ${range}${b.done ? ", done" : ""}.${locked ? "" : " Tap to edit, hold to move."}`}
      onPointerDown={(e) => b.id != null && onPress(e, b as PlanBlock)}
      onClick={(e) => e.detail === 0 && b.id != null && onPick(b.id)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {body}
    </button>
  );
}

interface Props {
  /** a finished day: read only */
  locked: boolean;
  items: PlanItem[];
  blocks: PlanBlock[];
  /** the plan minute now, or -Infinity on another day */
  minute: number;
  /** the block under way, outlined */
  nowBlock: PlanItem | null;
  /** the block open in the sheet */
  pickedId: number | null;
  /** a new block waiting in the sheet */
  pending: Span | null;
  onPick: (id: number) => void;
  onCreate: (span: Span) => void;
  onMove: (id: number, span: Span) => void;
}

/**
 * The day from 9 AM to 2 AM like Calendar's day view: hours down the side, blocks sized by length.
 * Tap a block to edit it, hold it to drag it somewhere else, tap open time to add one there.
 */
export function Timeline({
  locked,
  items,
  blocks,
  minute,
  nowBlock,
  pickedId,
  pending,
  onPick,
  onCreate,
  onMove,
}: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const drag = useGridDrag({
    grid,
    hourPx: HOUR,
    blocks,
    onMove,
    onPick,
    onCreate: (span, m) => {
      const s = span ?? clickSpan(blocks, m);
      if (s) onCreate(s);
    },
  });
  const d = drag.draft;
  const moving = d && d.gesture.kind !== "create" ? d.gesture.id : null;
  const fresh = d?.gesture.kind === "create" ? d.span : pending;
  const showNow = inDay(minute);
  const marks = hourMarks();
  const now = useRef<HTMLSpanElement>(null);
  const scrolled = useRef(false);
  // bring the now line into view once, when the day opens
  useEffect(() => {
    if (scrolled.current || !showNow || !now.current) return;
    scrolled.current = true;
    const r = now.current.getBoundingClientRect();
    const target = scrollY + r.top - innerHeight * 0.38;
    if (target > 0) scrollTo({ top: target, behavior: "instant" });
  }, [showNow]);
  return (
    <section
      className={`mt-day${d ? " dragging" : ""}`}
      aria-label="Schedule"
      style={{ height: y(marks.at(-1)!) + 20 }}
    >
      <div
        className="mt-in"
        ref={grid}
        onPointerDown={locked ? undefined : drag.onOpen}
        onContextMenu={(e) => e.preventDefault()}
      >
        {marks.map((m) => (
          <div className="mt-hour" key={m} style={{ top: y(m) }} aria-hidden>
            <span className="m-num">{planClock(m)}</span>
            <i />
          </div>
        ))}
        <ol className="mt-blocks">
          {items.map((b) => (
            <li key={key(b)}>
              {moving != null && b.id === moving ? (
                <i className="mt-ghost" style={{ top: y(b.start) + 1, height: y(b.end) - y(b.start) - 2 }} />
              ) : null}
              <Block
                b={b}
                minute={minute}
                nowBlock={nowBlock}
                at={moving != null && b.id === moving ? d!.span : undefined}
                picked={pickedId != null && b.id === pickedId}
                onPress={drag.onBlock}
                onPick={onPick}
                locked={locked}
              />
            </li>
          ))}
        </ol>
        {fresh ? (
          <div
            className="mt-b mt-new row"
            style={{ top: y(fresh.start) + 1, height: Math.max(14, y(fresh.end) - y(fresh.start) - 2) }}
            aria-hidden
          >
            <span className="mt-t">New block</span>
            <span className="mt-when m-num">{dashRange(fresh.start, fresh.end)}</span>
          </div>
        ) : null}
        {showNow && (
          <div
            className="mt-now"
            style={{ top: y(minute) }}
            role="img"
            aria-label={`Now, ${planClock(minute)}`}
          >
            <span ref={now} className="m-num">
              {nowChip(minute)}
            </span>
            <i />
          </div>
        )}
      </div>
    </section>
  );
}
