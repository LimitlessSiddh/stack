import { useRef } from "react";
import { ChevronRight, Scale, Trophy } from "lucide-react";
import {
  MUSCLE_NAMES,
  RULES,
  SCORED,
  exerciseInfo,
  fmtSets,
  fmtWeight,
  liftProgress,
  nextGoals,
  rankOf,
  type FitnessStats,
  type FocusState,
  type Unit,
  type Workout,
} from "@stack/core";
import type { FitnessOut } from "../../../api.js";
import { Ico } from "../../phone-ui.js";
import { Figure } from "./Figure.js";
import { ProgressSection } from "./Progress.js";
import { Segs } from "./bits.js";
import { ago, fmtBw, lastAgo, levelFills, short } from "./logic.js";

export type Fit = FitnessOut;
export type W = FitnessOut["workouts"][number];

/** PRs a workout set, the same count the Mac shows on its cards. */
export const prsOf = (s: FitnessStats, w: Workout) =>
  s.lifts.reduce((n, l) => n + l.points.filter((x, i) => i > 0 && x.pr && x.workoutId === w.id).length, 0);

const exName = (w: Workout["exercises"][number]) => exerciseInfo(w.exercise, w.muscle).name;

/** The Workout side of Health: your character, stats, workouts, progress and lifts. */
export function WorkoutView({
  data,
  chart,
  onChart,
  onOpen,
  onLog,
  onWeigh,
  onFocus,
  onSaved,
}: {
  data: Fit;
  chart: string;
  onChart: (id: string) => void;
  onOpen: (w: W) => void;
  onLog: () => void;
  onWeigh: () => void;
  onFocus: () => void;
  onSaved: (out: FitnessOut, msg: string) => void;
}) {
  const { stats: s, profile: p, today } = data;
  const unit = p.unit;
  const progRef = useRef<HTMLDivElement>(null);
  const sorted = [...data.workouts].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const latest = sorted[0];
  const recent = sorted.slice(1, 5);
  const toChart = (id: string) => {
    onChart(id);
    progRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const fresh = s.muscles.filter((m) => m.fresh).map((m) => MUSCLE_NAMES[m.muscle]);

  return (
    <>
      <section className="mh-hero" aria-label="Your character">
        <div className="mh-figbox">
          <Figure
            character={s.now}
            muscles={s.muscles}
            label={`Your body.${fresh.length ? ` ${fresh.join(" and ")} set new PRs this week.` : ""}`}
          />
        </div>
        <div className="mh-tiles">
          <div className="mh-tile">
            <span className="k">Level</span>
            <b className="m-num">{s.level}</b>
            <span className="k">{rankOf(s.level)}</span>
          </div>
          <button className="mh-tile" onClick={onWeigh} aria-label="Bodyweight, weigh in">
            <span className="k">Bodyweight</span>
            <b className="m-num">
              {s.bodyweight == null ? "–" : fmtWeight(s.bodyweight, unit)}
              <span className="u">{unit}</span>
            </b>
            <span className="k">
              {s.bodyweight == null
                ? "Weigh in"
                : p.goalWeight
                  ? `Goal ${fmtWeight(p.goalWeight, unit)}`
                  : "Weigh in"}
            </span>
          </button>
          <div className="mh-tile">
            <span className="k">This month</span>
            <b className="m-num">{s.monthWorkouts}</b>
            <span className="k">{s.monthWorkouts === 1 ? "workout" : "workouts"}</span>
          </div>
          <div className="mh-tile">
            <span className="k">PRs</span>
            <b className="m-num">{s.monthPrs}</b>
            <span className={`k${s.monthPrs ? " win" : ""}`}>
              {s.monthPrs ? <Trophy className="mh-ti" strokeWidth={2} aria-hidden /> : null}
              this month
            </span>
          </div>
        </div>
      </section>

      <Stats s={s} mind={data.focus} onFocus={onFocus} />

      <section className="mh-sec" aria-label="Latest workout">
        {latest ? (
          <WorkoutCard w={latest} unit={unit} prs={prsOf(s, latest)} today={today} onClick={() => onOpen(latest)} big />
        ) : (
          <div className="mh-empty">
            <b>No workouts yet</b>
            <span>Log your first. Every set you save builds your character.</span>
            <button className="m-chip" onClick={onLog}>
              Log workout
            </button>
          </div>
        )}
      </section>

      {recent.length ? (
        <section className="mh-sec" aria-label="Recent workouts">
          <h2 className="m-h2">Recent</h2>
          <div className="mh-list">
            {recent.map((w) => (
              <WorkoutCard key={w.id} w={w} unit={unit} prs={prsOf(s, w)} today={today} onClick={() => onOpen(w)} />
            ))}
          </div>
        </section>
      ) : null}

      <WeighRow data={data} onWeigh={onWeigh} />

      <div ref={progRef} className="mh-anchor">
        <ProgressSection data={data} id={chart} onPick={onChart} onLog={onLog} onSaved={onSaved} />
      </div>
      <NextUp data={data} onPick={toChart} />
      <Lifts data={data} active={chart} onPick={toChart} />
    </>
  );
}

/* ---------- stats ---------- */

function focusFlag(f: FocusState) {
  return f.today
    ? `+1 today${f.todayTraining ? ` · +${f.todayTraining}` : ""}`
    : f.todayTraining
      ? `+${f.todayTraining} today`
      : f.todayHours > 0
        ? `${f.todayHours} of ${RULES.workHours} h today`
        : f.streak > 1
          ? `${f.streak}-day streak`
          : `${RULES.workHours} h of work = +1`;
}

function Stats({ s, mind, onFocus }: { s: FitnessStats; mind: FocusState; onFocus: () => void }) {
  const rows = SCORED.map((m) => s.muscles.find((x) => x.muscle === m)!);
  const fresh = mind.todayXp > 0;
  return (
    <section className="mh-sec mh-stats" aria-label="Stats">
      <div className="mh-h2row">
        <h2 className="m-h2">Stats</h2>
        <span>{rankOf(s.level)}</span>
      </div>
      <button className="mh-srow tap" onClick={onFocus} aria-label={`Focus level ${mind.level}, open Focus`}>
        <span className="n">Focus</span>
        <span className={`f${fresh ? " win" : ""}`}>{focusFlag(mind)}</span>
        <Segs fills={levelFills((mind.level + mind.intoLevel / 10) * 1)} tone={fresh ? "win" : undefined} />
        <b className="m-num">{mind.level}</b>
      </button>
      {rows.map((r) => (
        <div className="mh-srow" key={r.muscle}>
          <span className="n">{MUSCLE_NAMES[r.muscle]}</span>
          <span className={`f${r.fresh ? " win" : r.cold ? " loss" : ""}`}>
            {r.fresh ? "New PR" : r.cold ? `Cold${r.lastTrained ? ` · ${short(r.lastTrained)}` : ""}` : rankOf(r.level)}
          </span>
          <Segs fills={levelFills(r.level ?? 0)} tone={r.fresh ? "win" : r.cold ? "loss" : undefined} />
          <b className="m-num">{r.level ?? 0}</b>
        </div>
      ))}
      <div className="mh-srow">
        <span className="n">Stamina</span>
        <span className="f">4 weeks</span>
        <Segs fills={levelFills(s.stamina)} />
        <b className="m-num">{s.stamina}</b>
      </div>
    </section>
  );
}

/* ---------- workouts ---------- */

const CARD_LIFTS = 4;

function WorkoutCard({
  w,
  unit,
  prs,
  today,
  big,
  onClick,
}: {
  w: Workout;
  unit: Unit;
  prs: number;
  today: string;
  big?: boolean;
  onClick: () => void;
}) {
  const when = ago(w.date, today);
  return (
    <button className={`mh-wcard${big ? " big" : ""}`} onClick={onClick}>
      <span className="h">
        <span className="nm">{w.name}</span>
        {prs ? (
          <span className="mh-prtag">
            <Trophy className="mh-ti" strokeWidth={2} aria-hidden />
            {prs} PR{prs > 1 ? "s" : ""}
          </span>
        ) : null}
        <span className="sp" />
        <span className="d m-num">{big ? (w.minutes ? `${w.minutes} min` : "") : when}</span>
        <Ico I={ChevronRight} size={17} />
      </span>
      {big && when !== "Today" ? <span className="sub">{when}</span> : null}
      {big ? (
        <span className="rows">
          {w.exercises.slice(0, CARD_LIFTS).map((e, i) => (
            <span key={i} className="r">
              <span className="en">{exName(e)}</span>
              <span className="m-num">{fmtSets(e.sets, unit)}</span>
            </span>
          ))}
          {w.exercises.length > CARD_LIFTS ? (
            <span className="more">+{w.exercises.length - CARD_LIFTS} more</span>
          ) : null}
        </span>
      ) : (
        <span className="sub">
          {w.exercises.length} {w.exercises.length === 1 ? "exercise" : "exercises"}
          {w.minutes ? ` · ${w.minutes} min` : ""}
        </span>
      )}
    </button>
  );
}

/* ---------- weigh-in ---------- */

function WeighRow({ data, onWeigh }: { data: Fit; onWeigh: () => void }) {
  const unit = data.profile.unit;
  const last = [...data.weighIns].sort((a, b) => b.date.localeCompare(a.date))[0];
  const todays = last?.date === data.today;
  return (
    <section className="mh-sec">
      <button className="mh-weigh" onClick={onWeigh}>
        <Ico I={Scale} size={20} />
        <span className="t">
          <b>{todays ? "Weighed in today" : "Weigh in"}</b>
          <span>
            {last
              ? `${todays ? "" : `Last ${short(last.date)} · `}${fmtBw(last.weight, unit)} ${unit}`
              : "Your character is drawn from your weight"}
          </span>
        </span>
        <Ico I={ChevronRight} size={17} />
      </button>
    </section>
  );
}

/* ---------- next level-up + lifts ---------- */

function NextUp({ data, onPick }: { data: Fit; onPick: (id: string) => void }) {
  const p = data.profile;
  const goals = nextGoals(data.stats, p.frame).slice(0, 3);
  if (!goals.length) return null;
  return (
    <section className="mh-sec" aria-label="Next level-up">
      <h2 className="mh-h3">Next level-up</h2>
      <div className="mh-hscroll">
        {goals.map((g) => (
          <button className="mh-ncard" key={g.muscle} onClick={() => onPick(g.exercise)}>
            <span className="k">
              {MUSCLE_NAMES[g.muscle]} to {g.rank}
            </span>
            <b className="m-num">
              {exerciseInfo(g.exercise).def?.bodyweight ? "+" : ""}
              {fmtWeight(g.weight, p.unit)} {p.unit} × {g.reps}
            </b>
            <span className="k">{g.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Lifts({ data, active, onPick }: { data: Fit; active: string; onPick: (id: string) => void }) {
  const { stats: s, workouts, today } = data;
  const unit = data.profile.unit;
  return (
    <section className="mh-sec" aria-label="Lifts">
      <h2 className="m-h2">Lifts</h2>
      <p className="mh-secsub">Heaviest set, and change since your first</p>
      {!s.lifts.length ? <p className="mh-note">Your PRs show up here.</p> : null}
      <div className="mh-lifts">
        {s.lifts.slice(0, 8).map((l) => {
          const pg = liftProgress(workouts, l.exercise);
          const b = pg.best;
          if (!b) return null;
          const tone = pg.gain == null || !b.weight ? "" : pg.gain > 0 ? " win" : pg.gain < 0 ? " loss" : "";
          return (
            <button
              key={l.exercise}
              className={`mh-lrow${active === l.exercise ? " on" : ""}`}
              onClick={() => onPick(l.exercise)}
            >
              <span className="t">
                <b>{l.name}</b>
                <span>Last trained {lastAgo(l.last.date, today)}</span>
              </span>
              <span className="v m-num">
                {b.weight ? fmtWeight(b.weight, unit) : b.reps}
                <span className="u">{b.weight ? `× ${b.reps}` : "reps"}</span>
              </span>
              <span className={`c m-num${tone}`}>
                {pg.gain == null
                  ? "First"
                  : !b.weight
                    ? l.rank
                    : pg.gain === 0
                      ? "Same"
                      : `${pg.gain > 0 ? "+" : "−"}${fmtWeight(Math.abs(pg.gain), unit)} ${unit}`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
