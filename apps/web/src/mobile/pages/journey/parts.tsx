import { Check } from "lucide-react";
import type { DayResult, OpenItem } from "@stack/core";
import { daysSaid, pipOf } from "./helpers.js";

/** Seven squares, Monday to Sunday. */
export function Pips({ days, big }: { days: DayResult[]; big?: boolean }) {
  if (big)
    return (
      <div className="mj-strip" role="img" aria-label={daysSaid(days)}>
        {days.map((d, i) => (
          <span key={i}>
            <i className={`mj-pip ${pipOf(d)}`} />
            <span className="mj-strip-l">{"MTWTFSS"[i]}</span>
          </span>
        ))}
      </div>
    );
  return (
    <span className="mj-pips" role="img" aria-label={daysSaid(days)}>
      {days.map((d, i) => (
        <i key={i} className={`mj-pip ${pipOf(d)}`} />
      ))}
    </span>
  );
}

/** "4–3": wins and losses, the dash quiet. */
export function Record({ wins, losses, tone }: { wins: number; losses: number; tone?: boolean }) {
  return (
    <>
      <span className={tone && wins ? "mj-w" : undefined}>{wins}</span>
      <span className="mj-dash">–</span>
      <span className={tone && losses ? "mj-l" : undefined}>{losses}</span>
    </>
  );
}

/** One objective with a 44 pt checkbox. Shows ticked while it saves. */
export function Objective({ o, busy, tick }: { o: OpenItem; busy: boolean; tick: (o: OpenItem) => void }) {
  const on = o.done !== busy;
  return (
    <li className={`mj-obj${on ? " done" : ""}`}>
      <button
        className="mj-box"
        role="checkbox"
        aria-checked={on}
        aria-label={o.text}
        aria-busy={busy || undefined}
        onClick={() => !busy && tick(o)}
      >
        <i aria-hidden>{on ? <Check strokeWidth={1.75} /> : null}</i>
      </button>
      <span className="mj-obj-t">
        <span>{o.text}</span>
        <span className="mj-obj-w">Week {o.no}</span>
      </span>
    </li>
  );
}
