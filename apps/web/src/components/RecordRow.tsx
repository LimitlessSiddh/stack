import { Flame } from "lucide-react";
import type { Stats } from "@stack/core";
import { MONTHS } from "../format.js";
import { dateOf } from "@stack/core";

const WL = ({ w, l }: { w: number; l: number }) => (
  <>
    {w}
    <span className="dash">–</span>
    {l}
  </>
);

/** The record on top. Every stat shares the same three rows: label, figure, note. */
export function RecordRow({ s }: { s: Stats }) {
  const start = dateOf(s.start);
  const month = MONTHS[dateOf(`${s.month.key}-01`).getMonth()];
  const played = s.month.wins + s.month.losses;
  return (
    <section className="record" aria-label="Your record">
      <div className="stat">
        <span className="lbl">Record</span>
        <div className="fig">
          <WL w={s.wins} l={s.losses} />
        </div>
        <span className="note">
          Since {MONTHS[start.getMonth()]!.slice(0, 3)} {start.getDate()}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">Win streak</span>
        <div className="fig">
          {s.streak}
          <span className="u">{s.streak === 1 ? "day" : "days"}</span>
        </div>
        <span className="note">
          <Flame className="i s flame" strokeWidth={1.75} aria-hidden />
          Best {s.bestStreak}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">{month}</span>
        <div className="fig">
          <WL w={s.month.wins} l={s.month.losses} />
        </div>
        <span className="note">
          {!played ? "Day one" : s.month.losses ? `${played} days played` : "Unbeaten"}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">Days won</span>
        <div className="fig">
          {s.winRate}
          <span className="u">%</span>
        </div>
        <span className="note">
          of {s.wins + s.losses} {s.wins + s.losses === 1 ? "day" : "days"}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">Where you win</span>
        <div className="pillars">
          {(
            [
              ["Exercise", s.pillarRates.ex],
              ["Work 4 h", s.pillarRates.work],
              ["Gratitude", s.pillarRates.grat],
            ] as const
          ).map(([n, v]) => (
            <div className="prow" key={n}>
              <span>{n}</span>
              <div className="meter">
                <i style={{ width: `${v}%` }} />
              </div>
              <b>{v}%</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
