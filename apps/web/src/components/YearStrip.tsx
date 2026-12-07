import { useEffect, useRef } from "react";
import { addDays, dateOf, keyOf } from "@stack/core";
import { useDays } from "../api.js";
import { MONTHS } from "../format.js";
import type { PeekTarget } from "./Peek.js";

/** Every day of the year as a green or red square, so a slump can't hide. */
export function YearStrip({ today, onPeek }: { today: string; onPeek: (t: PeekTarget | null) => void }) {
  const year = dateOf(today).getFullYear();
  const jan1 = keyOf(new Date(year, 0, 1));
  const from = addDays(jan1, -dateOf(jan1).getDay());
  const to = keyOf(new Date(year, 11, 31));
  const { data } = useDays(from, to);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth;
  }, [data]);
  const before = (data ?? []).filter((d) => d.date < today);
  const w = before.filter((d) => d.result === "won").length;
  const l = before.filter((d) => d.result === "lost" || d.result === "nolog").length;
  return (
    <div className="year">
      <div className="year-head">
        <h3>{year} so far</h3>
        <span className="sub">
          {w}–{l} before today
        </span>
      </div>
      <div className="strip-box" ref={box}>
        <div className="strip" onMouseLeave={() => onPeek(null)}>
          {(data ?? []).map((d) => {
            const r = d.result === "nolog" ? "lost" : d.result;
            const cls =
              d.date.slice(0, 4) !== String(year) || r === "future"
                ? "future"
                : r === "live" || r === "before"
                  ? ""
                  : r;
            const interactive = !!d.log || d.result === "nolog";
            return (
              <i
                key={d.date}
                className={`sq ${cls}${d.date === today ? " today" : ""}`}
                onMouseEnter={
                  interactive
                    ? (e) => onPeek({ day: d, rect: e.currentTarget.getBoundingClientRect() })
                    : () => onPeek(null)
                }
              />
            );
          })}
        </div>
        <div className="months">
          {MONTHS.map((m) => (
            <span key={m}>{m.slice(0, 3)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
