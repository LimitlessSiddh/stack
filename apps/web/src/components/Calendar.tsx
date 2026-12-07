import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, dateOf, hits, keyOf, weekRecord, type DayView } from "@stack/core";
import { useDays, type DayOut } from "../api.js";
import { MONTHS, WEEKDAYS } from "../format.js";
import type { PeekTarget } from "./Peek.js";

export function gridRange(month: Date) {
  const first = keyOf(new Date(month.getFullYear(), month.getMonth(), 1));
  const last = keyOf(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  return {
    from: addDays(first, -dateOf(first).getDay()),
    to: addDays(last, 6 - dateOf(last).getDay()),
    first,
    last,
  };
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function Calendar(props: {
  month: Date;
  today: string;
  start: string;
  selected: string;
  popped: string | null;
  onMonth: (d: Date) => void;
  onSelect: (k: string) => void;
  onPeek: (t: PeekTarget | null) => void;
}) {
  const { month, today, start } = props;
  const { from, to } = gridRange(month);
  const { data } = useDays(from, to);
  const startMonth = new Date(dateOf(start).getFullYear(), dateOf(start).getMonth(), 1);
  const thisMonth = new Date(dateOf(today).getFullYear(), dateOf(today).getMonth(), 1);
  const weeks: DayOut[][] = [];
  for (let i = 0; i < (data?.length ?? 0); i += 7) weeks.push(data!.slice(i, i + 7));
  const views: DayView[] = (data ?? []).map((d) => ({ date: d.date, result: d.result, log: d.log }));

  return (
    <div>
      <div className="cal-head">
        <h2>
          {MONTHS[month.getMonth()]} {month.getFullYear()}
        </h2>
        <div className="cal-nav">
          <div className="legend">
            <span>
              <i className="sw" style={{ background: "var(--win)" }} />
              Won
            </span>
            <span>
              <i className="sw" style={{ background: "var(--loss)" }} />
              Lost
            </span>
            <span>
              <i className="sw" style={{ background: "var(--faint)" }} />
              Rest
            </span>
          </div>
          <button
            className="icon-btn"
            aria-label="Previous month"
            disabled={month <= startMonth}
            onClick={() => props.onMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            <ChevronLeft className="i" strokeWidth={1.75} />
          </button>
          <button
            className="icon-btn"
            aria-label="Next month"
            disabled={month >= thisMonth}
            onClick={() => props.onMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            <ChevronRight className="i" strokeWidth={1.75} />
          </button>
        </div>
      </div>
      <div className="grid" onMouseLeave={() => props.onPeek(null)}>
        {DOW.map((d) => (
          <div className="dow" key={d}>
            {d}
          </div>
        ))}
        <div className="dow wkh">Week</div>
        {!data &&
          Array.from({ length: 35 }, (_, i) => (
            <div
              key={i}
              className="day skeleton"
              style={i % 8 === 7 ? { visibility: "hidden" } : undefined}
            />
          ))}
        {weeks.map((w) => {
          const rec = weekRecord(views, w[0]!.date);
          return [
            ...w.map((d) => <DayCell key={d.date} d={d} {...props} />),
            <div key={`wk${w[0]!.date}`} className={`wk${rec.perfect ? " perfect" : ""}`}>
              {rec.wins + rec.losses > 0 && (
                <>
                  <b>
                    {rec.wins}–{rec.losses}
                  </b>
                  <small>{rec.perfect ? "Perfect week" : ""}</small>
                </>
              )}
            </div>,
          ];
        })}
      </div>
    </div>
  );
}

function DayCell({
  d,
  month,
  today,
  selected,
  popped,
  onSelect,
  onPeek,
}: {
  d: DayOut;
  month: Date;
  today: string;
  selected: string;
  popped: string | null;
  onSelect: (k: string) => void;
  onPeek: (t: PeekTarget | null) => void;
}) {
  const dt = dateOf(d.date);
  const out = dt.getMonth() !== month.getMonth() ? " out" : "";
  if (d.result === "future" || d.result === "before")
    return (
      <div className={`day ${d.result}${out}`}>
        <span className="n">{dt.getDate()}</span>
      </div>
    );
  const h = hits(d.log?.entries ?? []);
  const tag =
    d.date === today ? "Today" : d.result === "rest" ? "Rest" : d.result === "nolog" ? "No log" : "";
  const cls = d.result === "nolog" ? "lost nolog" : d.result;
  const label = { won: "won", lost: "lost", nolog: "nothing logged", live: "in progress", rest: "rest day" }[
    d.result
  ];
  return (
    <button
      className={`day ${cls}${out}${d.date === today ? " today" : ""}${d.date === selected ? " sel" : ""}${popped === d.date ? " pop" : ""}`}
      aria-label={`${WEEKDAYS[dt.getDay()]} ${MONTHS[dt.getMonth()]} ${dt.getDate()}, ${label}`}
      aria-pressed={d.date === selected}
      onClick={() => onSelect(d.date)}
      onMouseEnter={(e) => onPeek({ day: d, rect: e.currentTarget.getBoundingClientRect() })}
      onFocus={(e) => onPeek({ day: d, rect: e.currentTarget.getBoundingClientRect() })}
      onBlur={() => onPeek(null)}
    >
      <span className="n">{dt.getDate()}</span>
      {tag && <span className="tag">{tag}</span>}
      <span className="dots">
        {d.result !== "rest" &&
          (["ex", "work", "grat"] as const).map((p) => <i key={p} className={`dot${h[p] ? " on" : ""}`} />)}
      </span>
    </button>
  );
}
