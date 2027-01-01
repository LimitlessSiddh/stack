import { useEffect, useState } from "react";
import { PILLAR_NAME, hits, pillarsOn, totals } from "@stack/core";
import type { DayOut } from "../api.js";
import { fmtHours, fmtMinutes, shortDate } from "../format.js";

export interface PeekTarget {
  day: DayOut;
  rect: DOMRect;
}

const LABEL = { won: "Won", lost: "Lost", nolog: "Lost", live: "In progress", rest: "Rest day" } as const;

/** The hover card above a calendar day or year square. */
export function Peek({ target }: { target: PeekTarget | null }) {
  // remember the last card so it can fade out in place
  const [shown, setShown] = useState<PeekTarget | null>(target);
  if (target && target !== shown) setShown(target);
  useEffect(() => {
    const hide = () => setShown(null);
    addEventListener("scroll", hide, { passive: true });
    return () => removeEventListener("scroll", hide);
  }, []);
  const t = target ?? shown;
  if (!t) return <div className="peek" aria-hidden />;
  const { day, rect } = t;
  const log = day.log;
  const r = day.result as keyof typeof LABEL;
  const color = r === "won" ? "winink" : r === "lost" || r === "nolog" ? "lossink" : "mute";
  const ents = log?.entries ?? [];
  const tot = totals(ents);
  const h = hits(ents, !!log?.workoutOff);
  const names = (p: string) =>
    ents.filter((e) => e.pillar === p && e.label.trim()).map((e) => e.label.trim());
  const work = names("work");
  const W = 248;
  const left = Math.max(8, Math.min(innerWidth - W - 8, rect.left + rect.width / 2 - W / 2));
  const above = rect.top > 180;
  return (
    <div
      className={`peek${target ? " show" : ""}`}
      role="tooltip"
      style={{
        left,
        top: above ? undefined : rect.bottom + 10,
        bottom: above ? innerHeight - rect.top + 10 : undefined,
      }}
    >
      <div className="h">
        <span>{shortDate(day.date)}</span>
        <span style={{ color: `var(--${color})` }}>{LABEL[r] ?? ""}</span>
      </div>
      {log?.rest ? (
        <div className="r">
          <span>Reason</span>
          <span>{log.rest}</span>
        </div>
      ) : r === "nolog" ? (
        <div className="r">
          <span>Log</span>
          <span className="x">Nothing logged</span>
        </div>
      ) : (
        <>
          <div className="r">
            <span>{PILLAR_NAME.ex}</span>
            <span className={h.ex ? "" : "x"}>
              {names("ex").length
                ? `${fmtMinutes(tot.exMinutes)} · ${names("ex").join(", ")}`
                : log?.workoutOff
                  ? `Off · ${log.workoutOff}`
                  : "Missed"}
            </span>
          </div>
          {pillarsOn(day.date).includes("ment") && (
            <div className="r">
              <span>{PILLAR_NAME.ment}</span>
              <span className={h.ment ? "" : "x"}>
                {names("ment").length
                  ? `${fmtMinutes(tot.mentMinutes)} · ${names("ment").join(", ")}`
                  : "Missed"}
              </span>
            </div>
          )}
          <div className="r">
            <span>{PILLAR_NAME.work}</span>
            <span className={h.work ? "" : "x"}>
              {work.length
                ? `${fmtHours(tot.workHours)} · ${work.length} ${work.length > 1 ? "sessions" : "session"}`
                : "Missed"}
            </span>
          </div>
          <div className="r">
            <span>{PILLAR_NAME.grat}</span>
            <span className={h.grat ? "" : "x"}>{names("grat").join(", ") || "Missed"}</span>
          </div>
        </>
      )}
    </div>
  );
}
