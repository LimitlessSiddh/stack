import { ChevronUp } from "lucide-react";
import { MUSCLE_NAMES, type WorkoutReport as Report } from "@stack/core";
import { fmtMinutes, shortDate } from "../format.js";

/** Ten segments, one per level in the current tier; the next one fills with XP toward it. */
function TierBar({ level, into }: { level: number; into: number }) {
  const lit = level >= 100 ? 10 : level % 10;
  return (
    <div className="segbar rbar" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i}>
          <b style={{ width: `${i < lit ? 100 : i === lit ? into : 0}%` }} />
        </i>
      ))}
    </div>
  );
}

/** What one workout earned: XP, level-ups and each exercise. Shown under its day. */
export function WorkoutReport({ r }: { r: Report }) {
  const meta = [shortDate(r.date), r.minutes > 0 ? fmtMinutes(r.minutes) : null, `${r.sets} sets`]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className="wreport" aria-label={`Workout report: ${r.name}`}>
      <div className="wr-head">
        <div>
          <div className="wr-t">Workout complete</div>
          <div className="wr-s">{meta}</div>
        </div>
        <div className="wr-xp">
          +{r.xp}
          <span>XP</span>
        </div>
      </div>
      {r.levels.length > 0 && (
        <>
          <h3 className="sec">
            <span>{r.levelUps ? "Level ups" : "Levels"}</span>
            <span>
              {r.levelUps} of {r.levels.length} {r.levels.length === 1 ? "muscle" : "muscles"}
            </span>
          </h3>
          <div className="wr-levels">
            {r.levels.map((l) => (
              <div className="wr-lv" key={l.muscle}>
                <div>
                  <div className="wr-n">{MUSCLE_NAMES[l.muscle]}</div>
                  <div className="wr-gain">
                    <ChevronUp className="i s" strokeWidth={2.5} aria-hidden />+{l.xp} XP
                  </div>
                </div>
                <div className="wr-mid">
                  <TierBar level={l.to} into={l.into} />
                  <div className="wr-next">
                    {l.to >= 100 ? "Max level" : `${l.toNext} XP to level ${l.to + 1}`}
                  </div>
                </div>
                <div className="wr-val">
                  <span>{l.to > l.from ? `Up from ${l.from}` : "Level"}</span>
                  <b>{l.to}</b>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <h3 className="sec">
        <span>Exercises</span>
        <span>{r.lines.length}</span>
      </h3>
      <div className="wr-lines">
        {r.lines.map((l, i) => (
          <div className="wr-line" key={`${l.exercise}-${i}`}>
            <div>
              <div className="wr-n">{l.name}</div>
              <div className="wr-s">
                {l.sets} · {MUSCLE_NAMES[l.muscle]}
              </div>
            </div>
            <b>+{l.xp}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
