import { useEffect, useRef } from "react";
import { Check, Moon, Utensils } from "lucide-react";
import { planClock, type PlanItem } from "@stack/core";
import { KIND_NAME, inDay, tickable } from "../../../components/plan-ui.js";
import { blockBox, blockState, dashRange, hourMarks, nowChip, y } from "./timelineMath.js";

const key = (b: PlanItem) => `${b.start}-${b.title}`;

function Block({ b, minute, nowBlock, onTick }: Props & { b: PlanItem }) {
  const { top, height, size } = blockBox(b);
  const style = { top, height };
  const range = dashRange(b.start, b.end);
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
  const cls = `mt-b ${size} ${state}`;
  if (!tickable(b))
    return (
      <div className={cls} style={style}>
        {body}
      </div>
    );
  return (
    <button
      className={cls}
      style={style}
      aria-pressed={b.done}
      aria-label={`${b.title}, ${range}. ${b.done ? "Done. Tap to undo." : "Tap when done."}`}
      onClick={() => onTick(b)}
    >
      {body}
    </button>
  );
}

interface Props {
  items: PlanItem[];
  /** the plan minute now, or -Infinity on another day */
  minute: number;
  /** the block under way, outlined */
  nowBlock: PlanItem | null;
  onTick: (b: PlanItem) => void;
}

/** The day from 9 AM to 2 AM like Calendar's day view: hours down the side, blocks sized by length. */
export function Timeline({ items, minute, nowBlock, onTick }: Props) {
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
    <section className="mt-day" aria-label="Schedule" style={{ height: y(marks.at(-1)!) + 20 }}>
      <div className="mt-in">
        {marks.map((m) => (
          <div className="mt-hour" key={m} style={{ top: y(m) }} aria-hidden>
            <span className="m-num">{planClock(m)}</span>
            <i />
          </div>
        ))}
        <ol className="mt-blocks">
          {items.map((b) => (
            <li key={key(b)}>
              <Block b={b} items={items} minute={minute} nowBlock={nowBlock} onTick={onTick} />
            </li>
          ))}
        </ol>
        {showNow && (
          <div className="mt-now" style={{ top: y(minute) }} role="img" aria-label={`Now, ${planClock(minute)}`}>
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
