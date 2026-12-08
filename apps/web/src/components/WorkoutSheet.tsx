import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import {
  EXERCISES,
  MUSCLES,
  MUSCLE_NAMES,
  autoName,
  customId,
  exerciseInfo,
  fmtWeight,
  fromUnit,
  isLocked,
  workoutProblem,
  type Muscle,
  type Unit,
  type Workout,
  type WorkoutExercise,
} from "@stack/core";
import { ApiError, deleteWorkoutApi, saveWorkoutApi, type FitnessOut } from "../api.js";
import { MONTHS } from "../format.js";
import { dateOf } from "@stack/core";

/** A set while typing: strings so a half-typed number doesn't jump around. */
interface DraftSet {
  weight: string;
  reps: string;
}
interface DraftExercise {
  exercise: string;
  muscle?: Muscle;
  sets: DraftSet[];
}

const toDraft = (e: WorkoutExercise, unit: Unit): DraftExercise => ({
  exercise: e.exercise,
  ...(e.muscle ? { muscle: e.muscle } : {}),
  sets: e.sets.map((s) => ({ weight: s.weight ? fmtWeight(s.weight, unit) : "", reps: String(s.reps) })),
});
const fromDraft = (e: DraftExercise, unit: Unit): WorkoutExercise => ({
  exercise: e.exercise,
  ...(e.muscle ? { muscle: e.muscle } : {}),
  sets: e.sets
    .filter((s) => s.reps.trim() !== "")
    .map((s) => ({ weight: fromUnit(Number(s.weight || 0), unit), reps: Number(s.reps) })),
});

export interface SheetStart {
  /** editing an existing workout */
  workout?: Workout & { recordedAt: string | null };
  /** a new one, maybe copied from an earlier workout */
  copyOf?: Workout;
  date: string;
}

export function WorkoutSheet({
  start,
  today,
  unit,
  workouts,
  onClose,
  onSaved,
}: {
  start: SheetStart;
  today: string;
  unit: Unit;
  workouts: Workout[];
  onClose: () => void;
  onSaved: (out: FitnessOut, msg: string, recordChanged: boolean) => void;
}) {
  const w = start.workout;
  const src = w ?? start.copyOf;
  const [date, setDate] = useState(w?.date ?? start.date);
  const [name, setName] = useState(w?.name ?? start.copyOf?.name ?? "");
  const [minutes, setMinutes] = useState(
    w ? String(w.minutes || "") : start.copyOf ? String(start.copyOf.minutes || "") : "",
  );
  const [exs, setExs] = useState<DraftExercise[]>(() =>
    src ? src.exercises.map((e) => toDraft(e, unit)) : [],
  );
  const [record, setRecord] = useState(!w?.recordedAt);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    const on = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", on);
    return () => {
      cancelAnimationFrame(r);
      removeEventListener("keydown", on);
    };
  }, [onClose]);

  // what you did last time for each exercise, to show beside a new set
  const lastTime = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of [...workouts].sort((a, b) => a.date.localeCompare(b.date)))
      if (x.id !== w?.id)
        for (const e of x.exercises)
          m.set(
            e.exercise,
            e.sets.map((s) => (s.weight ? `${fmtWeight(s.weight, unit)}×${s.reps}` : `${s.reps}`)).join("  "),
          );
    return m;
  }, [workouts, unit, w?.id]);

  const built = {
    date,
    name,
    minutes: Number(minutes || 0),
    notes: "",
    exercises: exs.map((e) => fromDraft(e, unit)),
  };
  const locked = isLocked(date, today);
  const canRecord = !w?.recordedAt && !locked && Number(minutes) > 0;

  const save = async () => {
    const problem = workoutProblem({ ...built, name: built.name || autoName(built.exercises) });
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      const out = await saveWorkoutApi({ ...built, addToRecord: record && canRecord }, w?.id);
      onSaved(
        out,
        out.recorded ? "Saved and added to your Record" : w ? "Workout saved" : "Workout logged",
        out.recorded,
      );
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!w) return;
    setBusy(true);
    try {
      onSaved(await deleteWorkoutApi(w.id), "Workout deleted", false);
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't delete. Try again.");
      setBusy(false);
    }
  };

  const setEx = (i: number, f: (e: DraftExercise) => DraftExercise) =>
    setExs((xs) => xs.map((x, j) => (j === i ? f(x) : x)));
  const addSet = (i: number) =>
    setEx(i, (e) => ({
      ...e,
      sets: [...e.sets, { ...(e.sets[e.sets.length - 1] ?? { weight: "", reps: "" }) }],
    }));
  const d = dateOf(date);

  return (
    <div
      className={`sheet${shown ? " show" : ""}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet-card wsheet" role="dialog" aria-modal="true" aria-label="Workout">
        <div className="sh-top">
          <label className="wdate">
            {date === today ? "Today" : `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`}
            <input
              type="date"
              value={date}
              max={today}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </label>
          <button className="x" aria-label="Close" onClick={onClose}>
            <X className="i" strokeWidth={1.75} />
          </button>
        </div>
        <div className="whead">
          <input
            className="wname"
            value={name}
            maxLength={40}
            placeholder={exs.length ? autoName(built.exercises) : "Name it, or leave it"}
            onChange={(e) => setName(e.target.value)}
            aria-label="Workout name"
          />
          <label className="wmin">
            <input
              inputMode="numeric"
              value={minutes}
              placeholder="0"
              onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 3))}
              aria-label="Minutes"
            />
            min
          </label>
        </div>

        <div className="wlist">
          {exs.map((e, i) => {
            const info = exerciseInfo(e.exercise, e.muscle);
            const bw = info.def?.bodyweight;
            return (
              <section className="wex" key={i}>
                <div className="wex-h">
                  <b>{info.name}</b>
                  <span className="wm">{MUSCLE_NAMES[info.muscle]}</span>
                  {lastTime.get(e.exercise) ? (
                    <span className="wlast">Last: {lastTime.get(e.exercise)}</span>
                  ) : null}
                  <button
                    className="wdel"
                    aria-label={`Remove ${info.name}`}
                    onClick={() => setExs((xs) => xs.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="i s" strokeWidth={1.75} />
                  </button>
                </div>
                <div className="wsets">
                  {e.sets.map((s, k) => (
                    <div className="wset" key={k}>
                      <span className="n">{k + 1}</span>
                      <input
                        inputMode="decimal"
                        value={s.weight}
                        placeholder={bw ? "+0" : "0"}
                        aria-label={`Set ${k + 1} weight`}
                        onChange={(ev) => {
                          const v = ev.target.value.replace(/[^\d.]/g, "").slice(0, 6);
                          setEx(i, (x) => ({
                            ...x,
                            sets: x.sets.map((y, j) => (j === k ? { ...y, weight: v } : y)),
                          }));
                        }}
                      />
                      <span className="u">{bw ? `${unit} added` : unit}</span>
                      <span className="x">×</span>
                      <input
                        inputMode="numeric"
                        value={s.reps}
                        placeholder="0"
                        aria-label={`Set ${k + 1} reps`}
                        onChange={(ev) => {
                          const v = ev.target.value.replace(/\D/g, "").slice(0, 3);
                          setEx(i, (x) => ({
                            ...x,
                            sets: x.sets.map((y, j) => (j === k ? { ...y, reps: v } : y)),
                          }));
                        }}
                        onKeyDown={(ev) => {
                          if (ev.key === "Enter" && k === e.sets.length - 1) {
                            ev.preventDefault();
                            addSet(i);
                          }
                        }}
                      />
                      <span className="u">reps</span>
                      <button
                        className="wdel"
                        aria-label={`Remove set ${k + 1}`}
                        onClick={() => setEx(i, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== k) }))}
                      >
                        <X className="i s" strokeWidth={1.75} />
                      </button>
                    </div>
                  ))}
                  <button className="wadd" onClick={() => addSet(i)}>
                    <Plus className="i s" strokeWidth={1.75} />
                    Set
                  </button>
                </div>
              </section>
            );
          })}
          <ExercisePicker
            recent={[...lastTime.keys()].reverse()}
            onPick={(id, muscle) =>
              setExs((xs) => [
                ...xs,
                { exercise: id, ...(muscle ? { muscle } : {}), sets: [{ weight: "", reps: "" }] },
              ])
            }
            autoFocus={!exs.length}
          />
        </div>

        {err ? <p className="err">{err}</p> : null}
        <div className="wfoot">
          {w ? (
            <button className="btn ghost" onClick={remove} disabled={busy}>
              Delete
            </button>
          ) : null}
          {!w?.recordedAt ? (
            <label className={`wrec${canRecord ? "" : " off"}`}>
              <input
                type="checkbox"
                checked={record && canRecord}
                disabled={!canRecord}
                onChange={(e) => setRecord(e.target.checked)}
              />
              {locked
                ? "Day is locked, Record unchanged"
                : Number(minutes) > 0
                  ? `Add ${minutes} min to Exercise on the Record`
                  : "Add minutes to count it on the Record"}
            </label>
          ) : (
            <span className="wrec off">On your Record</span>
          )}
          <button className="btn primary" onClick={save} disabled={busy || !exs.length}>
            {w ? "Save" : "Log workout"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Type to find an exercise; Enter adds the top match, or your own if nothing matches. */
function ExercisePicker({
  recent,
  onPick,
  autoFocus,
}: {
  recent: string[];
  onPick: (id: string, muscle?: Muscle) => void;
  autoFocus: boolean;
}) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<Muscle>("chest");
  const [hi, setHi] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const s = q.trim().toLowerCase();
  const pool = s
    ? EXERCISES.filter(
        (e) => e.name.toLowerCase().includes(s) || MUSCLE_NAMES[e.muscle].toLowerCase().startsWith(s),
      )
    : [
        ...recent.map((id) => EXERCISES.find((e) => e.id === id)).filter((e) => !!e),
        ...EXERCISES.filter((e) => !recent.includes(e.id)),
      ];
  const list = pool.slice(0, 6);
  const own = s && !EXERCISES.some((e) => e.name.toLowerCase() === s);
  const pick = (id: string, m?: Muscle) => {
    onPick(id, m);
    setQ("");
    setHi(0);
    ref.current?.focus();
  };
  return (
    <div className="wpick">
      <div className="wpick-in">
        <Plus className="i s" strokeWidth={1.75} />
        <input
          ref={ref}
          value={q}
          placeholder="Add exercise"
          aria-label="Add exercise"
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setQ(e.target.value);
            setHi(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHi((h) => Math.min(h + 1, list.length - (own ? 0 : 1)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => Math.max(0, h - 1));
            } else if (e.key === "Enter" && s) {
              e.preventDefault();
              if (hi < list.length) pick(list[hi]!.id);
              else if (own) pick(customId(q), muscle);
            }
          }}
        />
      </div>
      {open && s ? (
        <div className="wopts" role="listbox">
          {list.map((e, i) => (
            <button
              key={e.id}
              role="option"
              aria-selected={hi === i}
              className={hi === i ? "on" : ""}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => pick(e.id)}
            >
              {e.name}
              <span>{MUSCLE_NAMES[e.muscle]}</span>
            </button>
          ))}
          {own ? (
            <div className={`wown${hi === list.length ? " on" : ""}`}>
              <button onMouseDown={(ev) => ev.preventDefault()} onClick={() => pick(customId(q), muscle)}>
                Add “{q.trim()}”
              </button>
              <select
                value={muscle}
                onChange={(e) => setMuscle(e.target.value as Muscle)}
                aria-label="Muscle"
              >
                {MUSCLES.map((m) => (
                  <option key={m} value={m}>
                    {MUSCLE_NAMES[m]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
