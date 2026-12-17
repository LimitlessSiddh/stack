import { useCallback, useMemo, useState } from "react";
import { ChevronDown, MoreHorizontal, Plus, RotateCcw, Search } from "lucide-react";
import {
  EXERCISES,
  FITNESS_RULES,
  MUSCLES,
  MUSCLE_NAMES,
  autoName,
  customId,
  exerciseInfo,
  fmtSets,
  isLocked,
  workoutProblem,
  type Muscle,
  type Workout,
} from "@stack/core";
import { ApiError, deleteWorkoutApi, saveWorkoutApi, type FitnessOut } from "../../../api.js";
import { BigButton, Ico, Sheet } from "../../phone-ui.js";
import { NumField, SwitchRow } from "./bits.js";
import { fromDraft, lastSets, short, toDraft, weightStep, type DraftExercise } from "./logic.js";
import type { Fit, W } from "./WorkoutView.js";

export interface LogStart {
  /** editing a workout you logged */
  workout?: W;
  /** a new one copied from an earlier workout */
  copyOf?: Workout;
  date: string;
}

/**
 * Log or edit a workout, the phone way: a tall sheet with steppers for every set.
 * Same rules and save as the Mac's workout sheet (workoutProblem, saveWorkoutApi, add to record).
 * Mount it with a fresh key each time it opens.
 */
export function LogSheet({
  open,
  start,
  data,
  onClose,
  onSaved,
}: {
  open: boolean;
  start: LogStart;
  data: Fit;
  onClose: () => void;
  onSaved: (out: FitnessOut, msg: string, recordChanged: boolean) => void;
}) {
  const { today, profile } = data;
  const unit = profile.unit;
  const w = start.workout;
  const [src, setSrc] = useState<Workout | undefined>(w ?? start.copyOf);
  const [date, setDate] = useState(w?.date ?? start.date);
  const [name, setName] = useState(src?.name ?? "");
  const [minutes, setMinutes] = useState(src?.minutes ? String(src.minutes) : "");
  const [exs, setExs] = useState<DraftExercise[]>(() => (src ? src.exercises.map((e) => toDraft(e, unit)) : []));
  const [openEx, setOpenEx] = useState(0);
  const [menu, setMenu] = useState<number | null>(null);
  const [record, setRecord] = useState(!w?.recordedAt);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);

  const last = useMemo(() => lastSets(data.workouts, w?.id), [data.workouts, w?.id]);
  // your own exercises keep the muscle you gave them
  const mine = useMemo(() => {
    const m = new Map<string, Muscle | undefined>();
    for (const x of [...data.workouts].sort((a, b) => b.date.localeCompare(a.date)))
      for (const e of x.exercises) if (e.exercise.startsWith("c:") && !m.has(e.exercise)) m.set(e.exercise, e.muscle);
    return m;
  }, [data.workouts]);
  const repeats = useMemo(() => {
    const out: Workout[] = [];
    for (const x of [...data.workouts].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id))
      if (!out.some((r) => r.name === x.name) && out.length < 4) out.push(x);
    return out;
  }, [data.workouts]);

  const built = {
    date,
    name,
    minutes: Number(minutes || 0),
    notes: w?.notes ?? "",
    exercises: exs.map((e) => fromDraft(e, unit)),
  };
  const locked = isLocked(date, today);
  const canRecord = !w?.recordedAt && !locked && Number(minutes) > 0;

  const copy = (r: Workout) => {
    setSrc(r);
    setName(r.name);
    setMinutes(r.minutes ? String(r.minutes) : "");
    setExs(r.exercises.map((e) => toDraft(e, unit)));
    setOpenEx(0);
  };
  const setEx = (i: number, f: (e: DraftExercise) => DraftExercise) =>
    setExs((xs) => xs.map((x, j) => (j === i ? f(x) : x)));
  const addSet = (i: number) =>
    setEx(i, (e) => ({ ...e, sets: [...e.sets, { ...(e.sets[e.sets.length - 1] ?? { weight: "", reps: "10" }) }] }));
  const add = (id: string, muscle?: Muscle) => {
    const prev = last.get(id);
    const sets = prev ? toDraft({ exercise: id, sets: prev }, unit).sets : [{ weight: "", reps: "10" }];
    setExs((xs) => [...xs, { exercise: id, ...(muscle ? { muscle } : {}), sets }]);
    setOpenEx(exs.length);
    setPicking(false);
    setErr(null);
  };

  const save = async () => {
    const problem = workoutProblem({ ...built, name: built.name || autoName(built.exercises) });
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      const out = await saveWorkoutApi(
        { ...built, name: built.name.trim(), addToRecord: record && canRecord },
        w?.id,
      );
      onSaved(out, out.recorded ? "Saved and counted for the day" : w ? "Workout saved" : "Workout logged", out.recorded);
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!w || !confirm(`Delete ${w.name}? This can't be undone.`)) return;
    setBusy(true);
    try {
      onSaved(await deleteWorkoutApi(w.id), "Workout deleted", false);
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't delete. Try again.");
      setBusy(false);
    }
  };

  const dayText = date === today ? `Today, ${short(date)}` : short(date);

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={w ? "Edit workout" : "Log workout"}
        tall
        footer={
          <BigButton onClick={() => void save()} disabled={busy || !exs.length}>
            {w ? "Save" : "Save workout"}
          </BigButton>
        }
      >
        <div className="mh-log">
          <label className="mh-lab">
            <span>Name</span>
            <input
              className="mh-field"
              value={name}
              maxLength={FITNESS_RULES.maxName}
              placeholder={exs.length ? autoName(built.exercises) : "Name it, or leave it"}
              onChange={(e) => setName(e.target.value)}
              aria-label="Workout name"
            />
          </label>
          <div className="mh-field row">
            <span className="grow">Duration</span>
            <NumField
              value={minutes}
              onChange={setMinutes}
              step={5}
              max={FITNESS_RULES.maxMinutes}
              unit="min"
              label="minutes"
              len={3}
            />
          </div>

          {!w && !exs.length && repeats.length ? (
            <div className="mh-repeat">
              <span className="k">Repeat</span>
              <div className="m-chips">
                {repeats.map((r) => (
                  <button key={r.id} className="m-chip" onClick={() => copy(r)}>
                    <Ico I={RotateCcw} size={15} />
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="mh-exhead">
            <h3>Exercises</h3>
            <label className="mh-date">
              {dayText}
              <input
                type="date"
                value={date}
                max={today}
                aria-label="Workout date"
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </label>
          </div>

          {exs.map((e, i) => {
            const info = exerciseInfo(e.exercise, e.muscle);
            const bw = info.def?.bodyweight;
            const prev = last.get(e.exercise);
            if (i !== openEx)
              return (
                <button key={i} className="mh-excard shut" onClick={() => (setOpenEx(i), setMenu(null))}>
                  <b>{info.name}</b>
                  <span className="m-num">
                    {fmtSets(fromDraft(e, unit).sets, unit) || "No sets yet"}
                  </span>
                  <Ico I={ChevronDown} size={17} />
                </button>
              );
            return (
              <section key={i} className="mh-excard" aria-label={info.name}>
                <div className="h">
                  <span className="t">
                    <b>{info.name}</b>
                    <span>
                      {MUSCLE_NAMES[info.muscle]}
                      {prev ? ` · Last ${fmtSets(prev, unit)}` : ""}
                    </span>
                  </span>
                  <button
                    className="m-iconbtn"
                    aria-label={`${info.name} options`}
                    aria-expanded={menu === i}
                    onClick={() => setMenu(menu === i ? null : i)}
                  >
                    <Ico I={MoreHorizontal} />
                  </button>
                </div>
                {menu === i ? (
                  <div className="mh-exmenu">
                    <button
                      disabled={e.sets.length < 2}
                      onClick={() => setEx(i, (x) => ({ ...x, sets: x.sets.slice(0, -1) }))}
                    >
                      Remove last set
                    </button>
                    <button
                      onClick={() => {
                        setExs((xs) => xs.filter((_, j) => j !== i));
                        setMenu(null);
                        setOpenEx(Math.max(0, i - 1));
                      }}
                    >
                      Remove exercise
                    </button>
                  </div>
                ) : null}
                {e.sets.map((s, k) => (
                  <div className="mh-setrow" key={k}>
                    <span className="n m-num">{k + 1}</span>
                    <NumField
                      value={s.weight}
                      onChange={(v) =>
                        setEx(i, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === k ? { ...y, weight: v } : y)) }))
                      }
                      step={weightStep(unit)}
                      max={FITNESS_RULES.maxWeight}
                      unit={bw ? `+${unit}` : unit}
                      label={`weight, set ${k + 1}`}
                      decimals
                      len={6}
                    />
                    <NumField
                      value={s.reps}
                      onChange={(v) =>
                        setEx(i, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === k ? { ...y, reps: v } : y)) }))
                      }
                      step={1}
                      max={FITNESS_RULES.maxReps}
                      unit="reps"
                      label={`reps, set ${k + 1}`}
                      len={3}
                    />
                  </div>
                ))}
                <button
                  className="mh-addset"
                  disabled={e.sets.length >= FITNESS_RULES.maxSetsPerExercise}
                  onClick={() => addSet(i)}
                >
                  <Ico I={Plus} size={17} />
                  Add set
                </button>
              </section>
            );
          })}

          <button className="mh-addex" onClick={() => setPicking(true)} disabled={exs.length >= FITNESS_RULES.maxExercises}>
            <Ico I={Plus} size={18} />
            Add exercise
          </button>

          {!w?.recordedAt ? (
            <SwitchRow on={record && canRecord} onChange={setRecord} disabled={!canRecord}>
              <b>Add to record</b>
              <span>
                {locked
                  ? "Day is locked, not counted"
                  : Number(minutes) > 0
                    ? `Counts ${minutes} min toward Exercise`
                    : "Add minutes to count it for the day"}
              </span>
            </SwitchRow>
          ) : (
            <p className="mh-note">Counted for the day.</p>
          )}
          {err ? <p className="mh-err">{err}</p> : null}
          {w ? (
            <button className="mh-textbtn" disabled={busy} onClick={() => void remove()}>
              Delete workout
            </button>
          ) : null}
        </div>
      </Sheet>
      <Picker open={picking} recent={[...last.keys()].reverse()} mine={mine} onClose={closePicker} onPick={add} />
    </>
  );
}

/** Find an exercise, or add your own with its muscle. */
function Picker({
  open,
  recent,
  mine,
  onClose,
  onPick,
}: {
  open: boolean;
  recent: string[];
  mine: Map<string, Muscle | undefined>;
  onClose: () => void;
  onPick: (id: string, muscle?: Muscle) => void;
}) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<Muscle>("chest");
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) setQ("");
  }
  const s = q.trim().toLowerCase();
  const recentDefs = recent.map((id) => EXERCISES.find((e) => e.id === id)).filter((e) => !!e);
  const pool = s
    ? EXERCISES.filter((e) => e.name.toLowerCase().includes(s) || MUSCLE_NAMES[e.muscle].toLowerCase().startsWith(s))
    : [...recentDefs, ...EXERCISES.filter((e) => !recent.includes(e.id))];
  const ownMatches = [...mine.keys()].filter((id) => !s || id.slice(2).includes(s));
  const own = s && !EXERCISES.some((e) => e.name.toLowerCase() === s) && !mine.has(customId(q));
  return (
    <Sheet open={open} onClose={onClose} title="Add exercise" tall>
      <label className="mh-search">
        <Ico I={Search} size={17} />
        <input
          value={q}
          placeholder="Search or type your own"
          aria-label="Search exercises"
          enterKeyHint="done"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !s) return;
            e.preventDefault();
            if (ownMatches[0]) onPick(ownMatches[0], mine.get(ownMatches[0]));
            else if (pool[0]) onPick(pool[0].id);
            else if (own) onPick(customId(q), muscle);
          }}
        />
      </label>
      {own ? (
        <div className="mh-own">
          <button className="mh-pickrow" onClick={() => onPick(customId(q), muscle)}>
            <b>Add “{q.trim()}”</b>
            <span>{MUSCLE_NAMES[muscle]}</span>
          </button>
          <div className="m-chips" role="radiogroup" aria-label="Muscle">
            {MUSCLES.map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={muscle === m}
                className={`m-chip${muscle === m ? " on" : ""}`}
                onClick={() => setMuscle(m)}
              >
                {MUSCLE_NAMES[m]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="mh-picklist">
        {ownMatches.map((id) => {
          const m = mine.get(id);
          const info = exerciseInfo(id, m);
          return (
            <button key={id} className="mh-pickrow" onClick={() => onPick(id, m)}>
              <b>{info.name}</b>
              <span>{MUSCLE_NAMES[info.muscle]}</span>
            </button>
          );
        })}
        {pool.slice(0, 40).map((e) => (
          <button key={e.id} className="mh-pickrow" onClick={() => onPick(e.id)}>
            <b>{e.name}</b>
            <span>{MUSCLE_NAMES[e.muscle]}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
