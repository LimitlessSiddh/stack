import { Trophy } from "lucide-react";
import { MUSCLE_NAMES, exerciseInfo, fmtWeight, volume, workoutReports } from "@stack/core";
import { longDate } from "../../../format.js";
import { NavBar } from "../../phone-ui.js";
import { Segs } from "./bits.js";
import { beforeAndTop, thousands, tierFills } from "./logic.js";
import { prsOf, type Fit, type W } from "./WorkoutView.js";

/**
 * One workout, pushed from Health: time, sets and PRs, the levels it earned (from the same
 * workoutReports the Mac and the day view use), and every set.
 */
export function ReportScreen({ data, w, onBack, onEdit }: { data: Fit; w: W; onBack: () => void; onEdit: () => void }) {
  const unit = data.profile.unit;
  const r = workoutReports(data.workouts, data.weighIns, w.date, unit).find((x) => x.workoutId === w.id);
  const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0);
  const prs = prsOf(data.stats, w);
  const moved = volume(w);
  return (
    <>
      <NavBar
        back="Health"
        onBack={onBack}
        title="Workout"
        trailing={
          <button className="m-textbtn mh-navbtn" onClick={onEdit}>
            Edit
          </button>
        }
      />
      <p className="mh-rdate">
        {longDate(w.date).replace(/, (\w{3})\w* /, ", $1 ")} · {w.recordedAt ? "Counted for the day" : "Complete"}
      </p>
      <h1 className="mh-rtitle">{w.name}</h1>
      <dl className="mh-facts big">
        <div>
          <dt>Time</dt>
          <dd className="m-num">
            {w.minutes || "–"}
            {w.minutes ? <span className="u">min</span> : null}
          </dd>
        </div>
        <div>
          <dt>Sets</dt>
          <dd className="m-num">{sets}</dd>
        </div>
        <div>
          <dt>PRs</dt>
          <dd className={`m-num${prs ? " win" : ""}`}>{prs}</dd>
        </div>
      </dl>

      {r && r.levels.length ? (
        <section className="mh-sec sm" aria-label="Levels gained">
          <h2 className="mh-h3">{r.levelUps ? "Levels gained" : "Levels"}</h2>
          {r.levels.map((l) => (
            <div className="mh-lvrow" key={l.muscle}>
              <span className="t">
                <b>{MUSCLE_NAMES[l.muscle]}</b>
                <span className="m-num">{l.to > l.from ? `Level ${l.from} → ${l.to}` : `Level ${l.to}`}</span>
              </span>
              <span className="mid">
                <Segs fills={tierFills(l.to, l.into)} tone="win" />
                <span>{l.to >= 100 ? "Max level" : `${l.toNext} to level ${l.to + 1}`}</span>
              </span>
              <b className="g m-num">+{l.xp}</b>
            </div>
          ))}
        </section>
      ) : null}

      <section className="mh-sec sm" aria-label="Exercises">
        <div className="mh-h2row spread">
          <h2 className="mh-h3">Exercises</h2>
          {moved > 0 ? (
            <span className="m-num">
              {thousands(Number(fmtWeight(moved, unit)))} {unit} moved
            </span>
          ) : null}
        </div>
        {w.exercises.map((e, i) => {
          const info = exerciseInfo(e.exercise, e.muscle);
          const { before, top, pr } = beforeAndTop(data.workouts, w, e.exercise);
          const topAt = pr && top ? e.sets.findIndex((s) => s.weight === top.weight && s.reps === top.reps) : -1;
          const anyWeight = e.sets.some((s) => s.weight > 0);
          return (
            <div className="mh-exrow" key={`${e.exercise}-${i}`}>
              <div className="h">
                <b>{info.name}</b>
                {pr ? (
                  <span className="mh-pr">
                    <Trophy className="mh-ti" strokeWidth={2} aria-hidden />
                    PR
                  </span>
                ) : null}
                <span className="sp" />
                <span className="m">{MUSCLE_NAMES[info.muscle]}</span>
              </div>
              <div className="sets">
                {e.sets.map((s, k) => (
                  <span key={k} className={`mh-set m-num${k === topAt ? " pr" : ""}`}>
                    {s.weight ? (
                      <>
                        {fmtWeight(s.weight, unit)}
                        <span className="x">×</span>
                        {s.reps}
                      </>
                    ) : (
                      <>
                        {s.reps}
                        <span className="x">reps</span>
                      </>
                    )}
                  </span>
                ))}
                <span className="sp" />
                <span className="was">
                  {before != null && anyWeight
                    ? `${pr ? "was" : "best"} ${fmtWeight(before, unit)}`
                    : anyWeight
                      ? unit
                      : info.def?.bodyweight
                        ? "bodyweight"
                        : "no weight"}
                </span>
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}
