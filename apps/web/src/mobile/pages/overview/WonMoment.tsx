import { useEffect, useRef } from "react";
import { ArrowRight, Check } from "lucide-react";
import {
  RULES,
  daysBetween,
  fmtHours,
  fmtMinutes,
  pillarsOn,
  totals,
  type Entry,
  type Pillar,
  type Stats,
} from "@stack/core";
import { useOverview } from "../../../api.js";
import { BigButton, Ico } from "../../phone-ui.js";
import { NAME, dayText, wonText } from "./day-logic.js";

export interface WonInfo {
  date: string;
  entries: Entry[];
  /** a rest credit covered the workout */
  workoutOff: boolean;
  /** the record just before the save that won the day */
  before: Stats | null;
}

const names = (entries: Entry[], p: Pillar) =>
  entries
    .filter((e) => e.pillar === p && e.label.trim())
    .map((e) => e.label.trim())
    .join(", ");

/** The full-screen moment when today is won: what did it, and the record and streak before and after. */
export function WonMoment({ won, start, onDone }: { won: WonInfo; start: string; onDone: () => void }) {
  const { data } = useOverview();
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => {
    done.current?.querySelector("button")?.focus();
    const on = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [onDone]);

  const t = totals(won.entries);
  const exOff = won.workoutOff && t.exMinutes < RULES.exerciseMinutes;
  const grats = won.entries.filter((e) => e.pillar === "grat" && e.label.trim());
  const b = won.before;
  // the fresh record arrives a moment after the save; until then show where it was
  const a = data && b && data.stats.wins !== b.wins ? data.stats : null;
  const day = daysBetween(start, won.date).length;

  const rows: { p: Pillar; sub: string; val: string }[] = [
    exOff
      ? { p: "ex", sub: "Rest credit", val: "Off" }
      : { p: "ex", sub: names(won.entries, "ex") || NAME.ex, val: fmtMinutes(t.exMinutes) },
    ...(pillarsOn(won.date).includes("ment")
      ? [{ p: "ment" as const, sub: names(won.entries, "ment") || NAME.ment, val: fmtMinutes(t.mentMinutes) }]
      : []),
    { p: "work", sub: names(won.entries, "work") || NAME.work, val: fmtHours(t.workHours) },
    {
      p: "grat",
      sub:
        grats.length > 1
          ? grats
              .slice(0, -1)
              .map((e) => e.label.trim())
              .join(", ")
          : "Logged today",
      val: grats.at(-1)?.label.trim() ?? "",
    },
  ];

  return (
    <div className="mo-won" role="dialog" aria-modal="true" aria-label="Day won">
      <div className="mo-won-in">
        <p className="mo-won-date m-num">
          {dayText(won.date)}
          {day > 0 && ` · Day ${day}`}
        </p>
        <h1 className="mo-won-big">Won</h1>
        <p className="mo-won-sub">{wonText(won.date, exOff)}</p>
        <div className="mo-won-rule" aria-hidden />
        <ul className="mo-won-list">
          {rows.map((r) => (
            <li key={r.p}>
              <span className="mo-won-check" aria-hidden>
                <Check className="m-i" strokeWidth={2.5} style={{ width: 17, height: 17 }} />
              </span>
              <span className="mo-won-t">
                <span>{NAME[r.p]}</span>
                <small>{r.sub}</small>
              </span>
              <span className="mo-won-v m-num">{r.val}</span>
            </li>
          ))}
        </ul>
        {b && (
          <section className="mo-won-rec" aria-label="Record">
            <div>
              <div className="mo-lbl">Record</div>
              <div className="mo-won-ba m-num">
                <s>
                  {b.wins}–{b.losses}
                </s>
                <Ico I={ArrowRight} size={15} />
                <b>{a ? `${a.wins}–${a.losses}` : "…"}</b>
              </div>
              <div className="mo-won-note">{a ? `${b.winRate}% to ${a.winRate}% won` : " "}</div>
            </div>
            <div>
              <div className="mo-lbl">Streak</div>
              <div className="mo-won-ba m-num">
                <s>{b.streak}</s>
                <Ico I={ArrowRight} size={15} />
                <b>{a ? a.streak : "…"}</b>
              </div>
              <div className="mo-won-note">Best {a ? a.bestStreak : b.bestStreak}</div>
            </div>
          </section>
        )}
      </div>
      <div className="mo-won-foot" ref={done}>
        <BigButton onClick={onDone}>Done</BigButton>
      </div>
    </div>
  );
}
