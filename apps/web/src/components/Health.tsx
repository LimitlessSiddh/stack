import { useCallback, useState, type ReactNode } from "react";
import { Crosshair, Dumbbell, Flame, Plus, RotateCcw, Settings2, Trophy } from "lucide-react";
import {
  MUSCLE_NAMES,
  RULES,
  SCORED,
  dateOf,
  exerciseInfo,
  fmtSets,
  fmtWeight,
  fromUnit,
  nextGoals,
  liftProgress,
  rankOf,
  type FitnessProfile,
  type FitnessStats,
  type FocusState,
  type Muscle,
  type Unit,
  type WeighIn,
  type Workout,
} from "@stack/core";
import {
  ApiError,
  saveProfileApi,
  saveWeighInApi,
  useFitness,
  useFitnessSaved,
  type FitnessOut,
} from "../api.js";
import { MONTHS } from "../format.js";
import { BodyFigure } from "./BodyFigure.js";
import { FocusBand } from "./FocusBand.js";
import { HealthSwitch, keepTab, startTab, useTabKeys, type HealthTab } from "./HealthSwitch.js";
import { NutritionPage } from "./Nutrition.js";
import { Progress } from "./Progress.js";
import { WorkoutSheet, type SheetStart } from "./WorkoutSheet.js";

const short = (key: string) => {
  const d = dateOf(key);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};
const ago = (key: string, today: string) => {
  const n = Math.round((dateOf(today).getTime() - dateOf(key).getTime()) / 864e5);
  return n === 0 ? "Today" : n === 1 ? "Yesterday" : n < 7 ? `${n} days ago` : short(key);
};
/** "today", "3 days ago", "on Dec 7" */
const lastAgo = (key: string, today: string) => {
  const a = ago(key, today);
  return /^[A-Z][a-z]{2} \d/.test(a) ? `on ${a}` : a.toLowerCase();
};
const signed = (v: number, digits = 0) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;

/** The Health page: Body (your character, workouts, focus) or Nutrition, switched at the top. */
export function HealthPage({ onSaved }: { onSaved: (msg: string) => void }) {
  const [tab, setTabState] = useState<HealthTab>(startTab);
  const setTab = useCallback((t: HealthTab) => {
    setTabState(t);
    keepTab(t);
  }, []);
  useTabKeys(setTab);
  const head = (side: ReactNode) => <HealthSwitch tab={tab} onTab={setTab} side={side} />;
  return tab === "nutrition" ? (
    <NutritionPage onSaved={onSaved} head={head} />
  ) : (
    <BodyPage onSaved={onSaved} head={head} />
  );
}

/** Body: your character and its stats, today's workout, progress and lifts. */
function BodyPage({ onSaved, head }: { onSaved: (msg: string) => void; head: (side: ReactNode) => ReactNode }) {
  const { data, error } = useFitness();
  const saved = useFitnessSaved();
  const [sheet, setSheet] = useState<SheetStart | null>(null);
  const [focus, setFocus] = useState<Muscle | null>(null);
  const [compare, setCompare] = useState<"start" | "now">("now");
  const [chart, setChart] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);
  // the right rail trains one thing at a time: a workout or focus (remembered between visits)
  const [rail, setRailState] = useState<"workout" | "focus">(() =>
    localStorage.getItem("stack.rail") === "focus" ? "focus" : "workout",
  );
  const setRail = (r: "workout" | "focus") => {
    setRailState(r);
    localStorage.setItem("stack.rail", r);
  };

  if (error)
    return (
      <>
        {head(null)}
        <p className="err" style={{ paddingTop: 40 }}>
          Couldn't load Health. Try a refresh.
        </p>
      </>
    );
  if (!data)
    return (
      <>
        {head(null)}
        <div aria-busy />
      </>
    );
  const { stats: s, profile: p, today } = data;
  const unit = p.unit;
  const done = (out: FitnessOut, msg: string, recordChanged = false) => {
    saved(out, recordChanged);
    onSaved(msg);
  };
  const needsSetup = p.height == null || s.bodyweight == null;
  // default: the first of the big three you've logged, else your body goal
  const chartId = chart ?? data.progress.lifts.find((l) => l.sessions.length)?.exercise ?? "body";

  return (
    <>
      {head(null)}
      <div id="hpanel" role="tabpanel" aria-labelledby="htab-body">
      <HealthRow s={s} p={p} />
      <main className="hmain">
        <section className="char" aria-label="Your character">
          <div className="char-fig">
            <BodyFigure
              character={compare === "start" && s.start ? s.start : s.now}
              muscles={compare === "start" ? [] : s.muscles}
              focus={focus}
              onFocus={setFocus}
            />
            <div className="seg sm" role="group" aria-label="Compare">
              <button
                className={compare === "start" ? "on" : ""}
                disabled={!s.start}
                onClick={() => setCompare("start")}
              >
                Day 1
              </button>
              <button className={compare === "now" ? "on" : ""} onClick={() => setCompare("now")}>
                Now
              </button>
            </div>
          </div>
          <div className="char-side">
            <div className="ph">
              <div>
                <h2>
                  Stats <span className="rank">{rankOf(s.level)}</span>
                </h2>
                <div className="d2">Best lifts from the last 90 days, against your bodyweight</div>
              </div>
              <button className="icon-btn" aria-label="Body settings" onClick={() => setSetup((v) => !v)}>
                <Settings2 className="i" strokeWidth={1.75} />
              </button>
            </div>
            {needsSetup || setup ? (
              <Setup
                p={p}
                bw={s.bodyweight}
                today={today}
                onDone={(out) => (setSetup(false), done(out, "Body saved"))}
              />
            ) : (
              <StatList
                s={s}
                mind={data.focus}
                onMind={() => setRail("focus")}
                focus={focus}
                onFocus={setFocus}
                onPick={(id) => id && setChart(id)}
              />
            )}
          </div>
        </section>
        <aside className="panel hrail">
          <div className="seg rtabs" role="tablist" aria-label="Train">
            <button
              role="tab"
              aria-selected={rail === "workout"}
              className={rail === "workout" ? "on" : ""}
              onClick={() => setRail("workout")}
            >
              <Dumbbell className="i s" strokeWidth={1.75} aria-hidden />
              Workout
            </button>
            <button
              role="tab"
              aria-selected={rail === "focus"}
              className={rail === "focus" ? "on" : ""}
              onClick={() => setRail("focus")}
            >
              <Crosshair className="i s" strokeWidth={1.75} aria-hidden />
              Focus
            </button>
          </div>
          <div className="rpanes">
            <div className="rpane wpane" role="tabpanel" aria-label="Workout" hidden={rail !== "workout"}>
              <TodayPanel data={data} onOpen={setSheet} />
              <WeighInRow
                bw={s.bodyweight}
                unit={unit}
                today={today}
                weighIns={data.weighIns}
                onDone={(out) => done(out, "Weigh-in saved")}
              />
            </div>
            <div className="rpane" role="tabpanel" aria-label="Focus" hidden={rail !== "focus"}>
              <FocusBand data={data} onDone={(out, msg) => done(out, msg)} />
            </div>
          </div>
        </aside>
      </main>
      <section className="hlow">
        <div className="hprog">
          <Progress
            data={data}
            id={chartId}
            onPick={setChart}
            onLog={() => (setRail("workout"), setSheet({ date: today }))}
            onSaved={(out, msg) => done(out, msg)}
          />
          <NextUp s={s} onPick={setChart} />
        </div>
        <aside className="panel">
          <Lifts
            s={s}
            workouts={data.workouts}
            unit={unit}
            today={today}
            active={chartId}
            onPick={setChart}
          />
        </aside>
      </section>
      </div>
      {sheet ? (
        <WorkoutSheet
          start={sheet}
          today={today}
          unit={unit}
          workouts={data.workouts}
          onClose={() => setSheet(null)}
          onSaved={done}
        />
      ) : null}
    </>
  );
}

/* ---------- top row ---------- */

function HealthRow({ s, p }: { s: FitnessStats; p: FitnessProfile }) {
  const lv = s.level30 == null ? null : s.level - s.level30;
  const bwd = s.bodyweight != null && s.bodyweight30 != null ? s.bodyweight - s.bodyweight30 : null;
  const bwCls = s.bodyweightTrend > 0 ? "up" : s.bodyweightTrend < 0 ? "down" : "";
  const lastPr = s.lifts
    .flatMap((l) => l.points.filter((x, i) => i > 0 && x.pr).map((x) => ({ l, x })))
    .sort((a, b) => b.x.date.localeCompare(a.x.date))[0];
  return (
    <section className="record hrec" aria-label="Your health">
      <div className="stat">
        <span className="lbl">Level</span>
        <div className="fig">{s.level}</div>
        <span className={`note ${lv == null ? "" : lv > 0 ? "up" : lv < 0 ? "down" : ""}`}>
          {lv == null ? rankOf(s.level) : `${signed(lv)} in 30 days`}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">Bodyweight</span>
        <div className="fig">
          {s.bodyweight == null ? "–" : fmtWeight(s.bodyweight, p.unit)}
          <span className="u">{p.unit}</span>
        </div>
        <span className={`note ${bwCls}`}>
          {bwd == null
            ? p.goalWeight
              ? `Goal ${fmtWeight(p.goalWeight, p.unit)}`
              : "Weigh in to start"
            : `${signed(bwd * (p.unit === "kg" ? 1 / 2.2046226218 : 1), 1)} in 30 days${p.goalWeight ? ` · goal ${fmtWeight(p.goalWeight, p.unit)}` : ""}`}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">This month</span>
        <div className="fig">
          {s.monthWorkouts}
          <span className="u">{s.monthWorkouts === 1 ? "workout" : "workouts"}</span>
        </div>
        <span className="note">Aim {p.weeklyTarget} a week</span>
      </div>
      <div className="stat">
        <span className="lbl">PRs this month</span>
        <div className="fig">{s.monthPrs}</div>
        <span className="note">
          {lastPr ? (
            <>
              <Trophy className="i s pr" strokeWidth={1.75} aria-hidden />
              {lastPr.l.name}{" "}
              {lastPr.x.weight
                ? `${fmtWeight(lastPr.x.weight, p.unit)}×${lastPr.x.reps}`
                : `${lastPr.x.reps} reps`}
            </>
          ) : (
            "Lift more than last time"
          )}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">Week streak</span>
        <div className="fig">
          {s.weekStreak}
          <span className="u">{s.weekStreak === 1 ? "week" : "weeks"}</span>
        </div>
        <span className="note">
          <Flame className="i s flame" strokeWidth={1.75} aria-hidden />
          Best {s.bestWeekStreak}
        </span>
      </div>
    </section>
  );
}

/* ---------- stats (the game screen) ---------- */

function Bar({ v, tone }: { v: number; tone?: string }) {
  // ten segments; the last lit one fills partway
  return (
    <div className={`segbar ${tone ?? ""}`} aria-hidden>
      {Array.from({ length: 10 }, (_, i) => {
        const f = Math.max(0, Math.min(1, v / 10 - i));
        return (
          <i key={i}>
            <b style={{ width: `${f * 100}%` }} />
          </i>
        );
      })}
    </div>
  );
}

/** Focus: grows with 4h work days and focus training (10 XP a level). Green once today has earned XP. */
function FocusRow({ f, onClick }: { f: FocusState; onClick: () => void }) {
  const flag = f.today
    ? `+1 today${f.todayTraining ? ` · +${f.todayTraining}` : ""}`
    : f.todayTraining
      ? `+${f.todayTraining} today`
      : f.todayHours > 0
        ? `${f.todayHours} of ${RULES.workHours}h today`
        : f.streak > 1
          ? `${f.streak}-day streak`
          : `${RULES.workHours}h of work = +1`;
  const fresh = f.todayXp > 0;
  return (
    <button className={`srow focus${f.today ? " up" : ""}`} onClick={onClick}>
      <span className="sname">Focus</span>
      <span className={`sflag ${fresh ? "fresh" : ""}`}>{flag}</span>
      <Bar v={f.level + f.intoLevel / 10} tone={fresh ? "fresh" : ""} />
      <b className="sval">{f.level}</b>
    </button>
  );
}

function StatList({
  s,
  mind,
  onMind,
  focus,
  onFocus,
  onPick,
}: {
  s: FitnessStats;
  mind: FocusState;
  onMind: () => void;
  focus: Muscle | null;
  onFocus: (m: Muscle | null) => void;
  onPick: (lift: string | null) => void;
}) {
  const rows = SCORED.map((m) => s.muscles.find((x) => x.muscle === m)!);
  return (
    <div className="stats" onMouseLeave={() => onFocus(null)}>
      <FocusRow f={mind} onClick={onMind} />
      {rows.map((r) => (
        <button
          key={r.muscle}
          className={`srow${focus === r.muscle ? " on" : ""}${focus && focus !== r.muscle ? " off" : ""}`}
          onMouseEnter={() => onFocus(r.muscle)}
          onFocus={() => onFocus(r.muscle)}
          onClick={() => onPick(r.from)}
        >
          <span className="sname">{MUSCLE_NAMES[r.muscle]}</span>
          <span className={`sflag ${r.fresh ? "fresh" : r.cold ? "cold" : ""}`}>
            {r.fresh
              ? "New PR"
              : r.cold
                ? `Cold · ${r.lastTrained ? short(r.lastTrained) : ""}`
                : rankOf(r.level)}
          </span>
          <Bar v={r.level ?? 0} tone={r.fresh ? "fresh" : r.cold ? "cold" : ""} />
          <b className="sval">{r.level ?? 0}</b>
        </button>
      ))}
      <div className="srow static">
        <span className="sname">Stamina</span>
        <span className="sflag">Last 4 weeks</span>
        <Bar v={s.stamina} />
        <b className="sval">{s.stamina}</b>
      </div>
      <div className="legend hleg">
        <span>
          <i className="hdot fresh" />
          New PR this week
        </span>
        <span>
          <i className="hdot cold" />
          Not trained in 3 weeks
        </span>
      </div>
    </div>
  );
}

/** The nearest level-ups: the set that takes each muscle to its next rank. Click one to chart that lift. */
function NextUp({ s, onPick }: { s: FitnessStats; onPick: (lift: string) => void }) {
  const { data } = useFitness();
  const p = data!.profile;
  const goals = nextGoals(s, p.frame).slice(0, 3);
  if (!goals.length) return null;
  return (
    <div className="nextup">
      <div className="rh">Next level-up</div>
      <div className="ncards">
        {goals.map((g) => (
          <button className="ncard" key={g.muscle} onClick={() => onPick(g.exercise)}>
            <span className="nm">
              {MUSCLE_NAMES[g.muscle]} <span className="nr">to {g.rank}</span>
            </span>
            <b>
              {exerciseInfo(g.exercise).def?.bodyweight
                ? `+${fmtWeight(g.weight, p.unit)}`
                : fmtWeight(g.weight, p.unit)}{" "}
              {p.unit} × {g.reps}
            </b>
            <span className="nl">{g.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- body setup + weigh-in ---------- */

function Setup({
  p,
  bw,
  today,
  onDone,
}: {
  p: FitnessProfile;
  bw: number | null;
  today: string;
  onDone: (out: FitnessOut) => void;
}) {
  const [ft, setFt] = useState(p.height ? String(Math.floor(p.height / 12)) : "");
  const [inch, setInch] = useState(p.height ? String(Math.round(p.height % 12)) : "");
  const [w, setW] = useState(bw ? fmtWeight(bw, p.unit) : "");
  const [frame, setFrame] = useState(p.frame);
  const [unit, setUnit] = useState<Unit>(p.unit);
  const [target, setTarget] = useState(p.weeklyTarget);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    const h = Number(ft) * 12 + Number(inch || 0);
    if (!(h >= 48 && h <= 96)) return setErr("Height goes from 4 ft to 8 ft.");
    try {
      let out = await saveProfileApi({
        height: h,
        frame,
        unit,
        weeklyTarget: target,
      });
      if (w && (!bw || fmtWeight(bw, unit) !== w))
        out = await saveWeighInApi(today, fromUnit(Number(w), unit));
      onDone(out);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    }
  };
  const num =
    (set: (v: string) => void, max = 5) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      set(e.target.value.replace(/[^\d.]/g, "").slice(0, max));
  return (
    <div className="setup">
      <p className="sub">Your character is drawn from your height, weight and lifts.</p>
      <div className="sgrid">
        <label>
          <span>Height</span>
          <span className="pair">
            <input
              inputMode="numeric"
              value={ft}
              onChange={num(setFt, 1)}
              placeholder="5"
              aria-label="Feet"
            />
            ft
            <input
              inputMode="numeric"
              value={inch}
              onChange={num(setInch, 2)}
              placeholder="10"
              aria-label="Inches"
            />
            in
          </span>
        </label>
        <label>
          <span>Weight</span>
          <span className="pair">
            <input inputMode="decimal" value={w} onChange={num(setW)} placeholder="170" />
            {unit}
          </span>
        </label>
        <div className="lab">
          <span>Body</span>
          <div className="seg sm">
            <button className={frame === "m" ? "on" : ""} onClick={() => setFrame("m")}>
              Male
            </button>
            <button className={frame === "f" ? "on" : ""} onClick={() => setFrame("f")}>
              Female
            </button>
          </div>
        </div>
        <div className="lab">
          <span>Units</span>
          <div className="seg sm">
            {(["lb", "kg"] as const).map((u) => (
              <button key={u} className={unit === u ? "on" : ""} onClick={() => setUnit(u)}>
                {u}
              </button>
            ))}
          </div>
        </div>
        <div className="lab">
          <span>Workouts a week</span>
          <div className="seg sm">
            {[3, 4, 5, 6].map((n) => (
              <button key={n} className={target === n ? "on" : ""} onClick={() => setTarget(n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>
      {err ? <p className="err">{err}</p> : null}
      <div className="actions">
        <button className="btn primary" onClick={save}>
          Save
        </button>
      </div>
    </div>
  );
}

function WeighInRow({
  bw,
  unit,
  today,
  weighIns,
  onDone,
}: {
  bw: number | null;
  unit: Unit;
  today: string;
  weighIns: WeighIn[];
  onDone: (out: FitnessOut) => void;
}) {
  const todays = weighIns.find((w) => w.date === today);
  const [v, setV] = useState("");
  const [err, setErr] = useState<string | null>(null);
  if (bw == null) return null;
  const save = async () => {
    if (!v) return;
    try {
      onDone(await saveWeighInApi(today, fromUnit(Number(v), unit)));
      setV("");
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save.");
    }
  };
  return (
    <div className="weigh">
      <span className="wl">
        {todays ? `Weighed in today · ${fmtWeight(todays.weight, unit)} ${unit}` : "Weigh in"}
      </span>
      <span className="pair">
        <input
          inputMode="decimal"
          value={v}
          placeholder={fmtWeight(bw, unit)}
          aria-label="Today's weight"
          onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))}
          onKeyDown={(e) => e.key === "Enter" && void save()}
        />
        {unit}
      </span>
      <button className="btn sm" onClick={save} disabled={!v}>
        Save
      </button>
      {err ? <span className="err">{err}</span> : null}
    </div>
  );
}

/* ---------- today + recent ---------- */

function TodayPanel({ data, onOpen }: { data: FitnessOut; onOpen: (s: SheetStart) => void }) {
  const { today, workouts, profile, stats } = data;
  const unit = profile.unit;
  const todays = workouts.filter((w) => w.date === today);
  const recent = [...workouts]
    .filter((w) => w.date !== today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  // the last few different workouts, to repeat with one click
  const repeats: Workout[] = [];
  for (const w of recent) if (!repeats.some((r) => r.name === w.name) && repeats.length < 3) repeats.push(w);
  const prsOf = (w: Workout) =>
    stats.lifts.reduce(
      (n, l) => n + l.points.filter((x, i) => i > 0 && x.pr && x.workoutId === w.id).length,
      0,
    );

  return (
    <>
      <div className="ph">
        <div>
          <h2>Today's workout</h2>
          <div className="d2">
            {todays.length
              ? `${todays.length} workout${todays.length > 1 ? "s" : ""} logged`
              : "No workout yet"}
          </div>
        </div>
        <button className="btn primary" onClick={() => onOpen({ date: today })}>
          <Plus className="i s" strokeWidth={2} />
          Log workout
        </button>
      </div>
      {todays.map((w) => (
        <WorkoutCard
          key={w.id}
          w={w}
          unit={unit}
          prs={prsOf(w)}
          onClick={() => onOpen({ workout: w, date: w.date })}
          big
        />
      ))}
      {!todays.length && repeats.length ? (
        <div className="repeat">
          <span className="rl">Repeat</span>
          {repeats.map((r) => (
            <button key={r.id} className="chip" onClick={() => onOpen({ copyOf: r, date: today })}>
              <RotateCcw className="i s" strokeWidth={1.75} />
              {r.name}
            </button>
          ))}
        </div>
      ) : null}
      {!workouts.length ? (
        <p className="empty-note">Log your first workout. Every set you save builds your character.</p>
      ) : null}
      {recent.length ? (
        <div className="recent">
          <div className="rh">Recent</div>
          {recent.slice(0, 2).map((w) => (
            <WorkoutCard
              key={w.id}
              w={w}
              unit={unit}
              prs={prsOf(w)}
              today={today}
              onClick={() => onOpen({ workout: w, date: w.date })}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

/** Lifts shown on today's card before "+N more", so the Workout tab fits the Focus tab's height. */
const TODAY_LIFTS = 3;

/** A past workout's headline: its heaviest lift, only the sets at that top weight, as lifted. */
function topLift(w: Workout) {
  let best: { e: Workout["exercises"][number]; max: number } | null = null;
  for (const e of w.exercises) {
    const max = Math.max(0, ...e.sets.map((x) => x.weight));
    if (max > 0 && (!best || max > best.max)) best = { e, max };
  }
  if (!best) return null;
  return {
    exercise: best.e.exercise,
    muscle: best.e.muscle,
    sets: best.e.sets.filter(
      (x) => x.weight === best.max && x.reps === best.e.sets.find((y) => y.weight === best.max)!.reps,
    ),
  };
}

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
  today?: string;
  big?: boolean;
  onClick: () => void;
}) {
  const top = big ? null : topLift(w);
  const prTag = prs ? (
    <span className="prtag">
      <Trophy className="i s" strokeWidth={1.75} aria-hidden />
      {prs} PR{prs > 1 ? "s" : ""}
    </span>
  ) : null;
  return (
    <button className={`wcard${big ? " big" : ""}`} onClick={onClick}>
      <div className="wc-h">
        <b>{w.name}</b>
        {big ? prTag : null}
        <span className="wc-d">{today ? ago(w.date, today) : `${w.minutes ? `${w.minutes} min` : ""}`}</span>
      </div>
      {!big && (prs || top) ? (
        <div className="wc-line">
          {prTag}
          {top ? (
            <span className="wc-top">
              {exName(top.exercise, top.muscle)} {fmtSets(top.sets, unit)}
            </span>
          ) : null}
        </div>
      ) : null}
      {big ? (
        <div className="wc-ex">
          {w.exercises.slice(0, TODAY_LIFTS).map((e, i) => (
            <div key={i} className="wc-row">
              <span>{exName(e.exercise, e.muscle)}</span>
              <span className="sets">{fmtSets(e.sets, unit)}</span>
            </div>
          ))}
          {w.exercises.length > TODAY_LIFTS ? (
            <div className="wc-more">+{w.exercises.length - TODAY_LIFTS} more</div>
          ) : null}
        </div>
      ) : null}
    </button>
  );
}

const exName = (id: string, m?: Muscle) => exerciseInfo(id, m).name;

/* ---------- lifts ---------- */

function Lifts({
  s,
  workouts,
  unit,
  today,
  active,
  onPick,
}: {
  s: FitnessStats;
  workouts: Workout[];
  unit: Unit;
  today: string;
  active: string;
  onPick: (id: string) => void;
}) {
  return (
    <>
      <div className="ph">
        <div>
          <h2>Lifts</h2>
          <div className="d2">Your heaviest set, and the change since your first session</div>
        </div>
      </div>
      {!s.lifts.length ? <p className="empty-note">Your PRs show up here.</p> : null}
      <div className="lifts">
        {s.lifts.slice(0, 5).map((l) => {
          // real numbers only: your heaviest set and how much heavier it is than your first session
          const pg = liftProgress(workouts, l.exercise);
          const b = pg.best!;
          return (
            <button
              key={l.exercise}
              className={`lrow${active === l.exercise ? " on" : ""}`}
              onClick={() => onPick(l.exercise)}
            >
              <span className="ln">
                <b>{l.name}</b>
                <span>Last trained {lastAgo(l.last.date, today)}</span>
              </span>
              <span className="lmax">
                {b.weight ? (
                  <>
                    {fmtWeight(b.weight, unit)}
                    <span className="u">× {b.reps}</span>
                  </>
                ) : (
                  <>
                    {b.reps}
                    <span className="u">reps</span>
                  </>
                )}
              </span>
              <span
                className={`lchg ${pg.gain == null ? "" : pg.gain > 0 ? "up" : pg.gain < 0 ? "down" : ""}`}
              >
                {pg.gain == null || !b.weight
                  ? l.rank
                  : pg.gain === 0
                    ? "Same"
                    : `${signed(Number(fmtWeight(pg.gain, unit)))} ${unit}`}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
