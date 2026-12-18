import { useCallback, useState } from "react";
import { Pencil } from "lucide-react";
import {
  BIG_THREE,
  GOAL_BAND,
  fromUnit,
  liftProgress,
  type BodyGoal,
  type GoalKind,
  type LiftProgress,
  type Unit,
} from "@stack/core";
import { ApiError, saveProfileApi, type FitnessOut } from "../../../api.js";
import { BigButton, Ico, Segmented, Sheet } from "../../phone-ui.js";
import { Chart } from "./Chart.js";
import { cleanNum, delta, fmtBw, short } from "./logic.js";

const GOAL_WORD: Record<GoalKind, string> = { lose: "Lose", gain: "Gain", maintain: "Maintain" };

const setText = (s: { weight: number; reps: number }, unit: Unit) =>
  s.weight ? `${fmtBw(s.weight, unit)} ${unit} × ${s.reps}` : `${s.reps} reps`;

interface Fact {
  k: string;
  v: string;
  u?: string;
  tone?: "win" | "loss";
}

function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="mh-facts">
      {items.map((it) => (
        <div key={it.k}>
          <dt>{it.k}</dt>
          <dd className={`m-num${it.tone ? ` ${it.tone}` : ""}`}>
            {it.v}
            {it.u ? <span className="u">{it.u}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Progress: the big three (your heaviest set each session) and your body goal, phone-width.
 * Same numbers as the Mac (liftProgress, bodyGoal from @stack/core).
 */
export function ProgressSection({
  data,
  id,
  onPick,
  onLog,
  onSaved,
}: {
  data: FitnessOut;
  id: string;
  onPick: (id: string) => void;
  onLog: () => void;
  onSaved: (out: FitnessOut, msg: string) => void;
}) {
  const unit = data.profile.unit;
  const isBody = id === "body";
  const lift = isBody
    ? null
    : (data.progress.lifts.find((l) => l.exercise === id) ?? liftProgress(data.workouts, id));
  const extra = !isBody && !BIG_THREE.includes(id as (typeof BIG_THREE)[number]) ? lift : null;
  return (
    <section className="mh-sec" aria-label="Progress">
      <h2 className="m-h2">Progress</h2>
      <p className="mh-secsub">{isBody ? "Every weigh-in, against your goal" : "Your heaviest set each session"}</p>
      <div className="m-chips mh-pchips" role="tablist" aria-label="What to chart">
        {data.progress.lifts.map((l) => (
          <button
            key={l.exercise}
            role="tab"
            aria-selected={id === l.exercise}
            className={`m-chip${id === l.exercise ? " on" : ""}`}
            onClick={() => onPick(l.exercise)}
          >
            {l.name}
          </button>
        ))}
        {extra ? (
          <button role="tab" aria-selected className="m-chip on">
            {extra.name}
          </button>
        ) : null}
        <button
          role="tab"
          aria-selected={isBody}
          className={`m-chip${isBody ? " on" : ""}`}
          onClick={() => onPick("body")}
        >
          Body goal
        </button>
      </div>
      {lift ? <LiftView lift={lift} unit={unit} today={data.today} onLog={onLog} /> : <BodyView data={data} onSaved={onSaved} />}
    </section>
  );
}

function LiftView({ lift, unit, today, onLog }: { lift: LiftProgress; unit: Unit; today: string; onLog: () => void }) {
  const { sessions: ss, best, first, gain } = lift;
  if (!best || !first)
    return (
      <>
        <Facts
          items={[
            { k: "Best set", v: "–" },
            { k: "First", v: "–" },
            { k: "Change", v: "–" },
          ]}
        />
        <div className="mh-pempty">
          <b>No {lift.name.toLowerCase()} logged yet</b>
          <span>Log one and your first dot lands here.</span>
          <button className="m-chip" onClick={onLog}>
            Log a workout
          </button>
        </div>
      </>
    );
  const w = (s: { weight: number; reps: number }) =>
    s.weight ? { v: fmtBw(s.weight, unit), u: `${unit} × ${s.reps}` } : { v: String(s.reps), u: "reps" };
  return (
    <>
      <Facts
        items={[
          { k: "Best set", ...w(best) },
          { k: "First", ...w(first) },
          {
            k: "Change",
            v: gain == null ? "–" : delta(gain, unit),
            u: gain == null ? undefined : unit,
            tone: gain == null || Math.abs(gain) < 0.5 ? undefined : gain > 0 ? "win" : "loss",
          },
        ]}
      />
      <Chart
        unit={unit}
        from={first.date}
        to={today}
        label={`${lift.name}: heaviest set each session`}
        points={ss.map((s) => ({ date: s.date, v: s.weight, pr: !!s.pr }))}
        floor0={best.weight === 0}
        read={(i) => {
          const s = ss[i]!;
          return (
            <>
              <b>{short(s.date)}</b> · {setText(s, unit)}
              {s.sets > 1 ? `, ${s.sets} sets` : ""}
              {s.pr ? <span className="win"> · {s.pr === "weight" ? "Heaviest ever" : "Rep best"}</span> : null}
            </>
          );
        }}
      />
      {ss.length === 1 ? <p className="mh-note">One session so far. The line starts with the next one.</p> : null}
    </>
  );
}

function BodyView({ data, onSaved }: { data: FitnessOut; onSaved: (out: FitnessOut, msg: string) => void }) {
  const unit = data.profile.unit;
  const g = data.progress.goal;
  const [editing, setEditing] = useState(false);
  const close = useCallback(() => setEditing(false), []);
  const ws = [...data.weighIns].filter((w) => w.date <= data.today).sort((a, b) => a.date.localeCompare(b.date));
  const sheet = (
    <GoalSheet
      open={editing}
      data={data}
      goal={g}
      onClose={close}
      onDone={(out, msg) => (setEditing(false), onSaved(out, msg))}
    />
  );
  if (!g)
    return (
      <>
        <div className="mh-pempty">
          <b>Set a body goal</b>
          <span>
            {data.stats.bodyweight == null
              ? "Weigh in first. Progress counts from that weigh-in."
              : `You weigh ${fmtBw(data.stats.bodyweight, unit)} ${unit} now.`}
          </span>
          <button className="m-chip" onClick={() => setEditing(true)} disabled={data.stats.bodyweight == null}>
            Set goal
          </button>
        </div>
        {sheet}
      </>
    );
  const from = ws.find((w) => w.date >= g.start.date)?.date ?? g.start.date;
  const shown = ws.filter((w) => w.date >= from);
  const toward = g.kind === "maintain" ? null : g.done;
  return (
    <>
      <Facts
        items={[
          { k: "Now", v: fmtBw(g.now.weight, unit), u: unit },
          { k: `Goal · ${GOAL_WORD[g.kind]}`, v: fmtBw(g.target, unit), u: unit },
          g.kind === "maintain"
            ? g.reached
              ? { k: "Status", v: "Holding", tone: "win" }
              : { k: "Out by", v: fmtBw(g.left, unit), u: unit, tone: "loss" }
            : g.reached
              ? { k: "To go", v: "Reached", tone: "win" }
              : { k: "To go", v: fmtBw(g.left, unit), u: unit },
        ]}
      />
      <Chart
        unit={unit}
        from={from}
        to={data.today}
        goal={g}
        label={`Bodyweight against goal: ${fmtBw(g.now.weight, unit)} ${unit} now, goal ${fmtBw(g.target, unit)} ${unit}`}
        points={shown.map((w) => ({ date: w.date, v: w.weight }))}
        read={(i) => (
          <>
            <b>{short(shown[i]!.date)}</b> · {fmtBw(shown[i]!.weight, unit)} {unit}
          </>
        )}
      />
      <div className="mh-goalfoot">
        <p className="mh-note">
          {shown.length === 1
            ? "One weigh-in so far. The line starts with the next one."
            : toward == null
              ? `Within ${fmtBw(GOAL_BAND, unit)} ${unit} counts as holding.`
              : toward < 0
                ? `${fmtBw(-toward, unit)} ${unit} the wrong way since ${short(g.start.date)}.`
                : `${fmtBw(toward, unit)} of ${fmtBw(g.total, unit)} ${unit} so far.`}
        </p>
        <button className="m-iconbtn" aria-label="Change goal" onClick={() => setEditing(true)}>
          <Ico I={Pencil} size={18} />
        </button>
      </div>
      {sheet}
    </>
  );
}

function GoalSheet({
  open,
  data,
  goal,
  onClose,
  onDone,
}: {
  open: boolean;
  data: FitnessOut;
  goal: BodyGoal | null;
  onClose: () => void;
  onDone: (out: FitnessOut, msg: string) => void;
}) {
  const unit = data.profile.unit;
  const bw = data.stats.bodyweight;
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? "lose");
  const [target, setTarget] = useState(goal ? fmtBw(goal.target, unit) : "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // start fresh each time the sheet opens
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) {
      setKind(goal?.kind ?? "lose");
      setTarget(goal ? fmtBw(goal.target, unit) : "");
      setErr(null);
    }
  }
  const pick = (k: GoalKind) => {
    setKind(k);
    setErr(null);
    if (k === "maintain" && bw != null) setTarget(fmtBw(bw, unit));
  };
  const run = async (go: () => Promise<FitnessOut>, msg: string) => {
    setBusy(true);
    try {
      onDone(await go(), msg);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const lb = fromUnit(Number(target), unit);
    if (!target || !Number.isFinite(lb)) return setErr("Type a goal weight.");
    void run(() => saveProfileApi({ goalWeight: lb, goalKind: kind }), "Goal saved");
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={goal ? "Change goal" : "Body goal"}
      footer={
        <BigButton onClick={save} disabled={busy || bw == null || !target}>
          Save goal
        </BigButton>
      }
    >
      <p className="mh-sheetsub">
        {bw == null ? "Weigh in first." : `You weigh ${fmtBw(bw, unit)} ${unit} now. Progress counts from today.`}
      </p>
      <Segmented
        label="Goal"
        value={kind}
        onChange={pick}
        options={(["lose", "gain", "maintain"] as const).map((k) => ({ id: k, name: GOAL_WORD[k] }))}
      />
      <label className="mh-bigin">
        <input
          className="m-num"
          inputMode="decimal"
          value={target}
          placeholder={bw != null ? fmtBw(bw, unit) : "150"}
          aria-label="Goal weight"
          onChange={(e) => (setErr(null), setTarget(cleanNum(e.target.value, true, 5)))}
        />
        <span>{unit}</span>
      </label>
      {err ? <p className="mh-err">{err}</p> : null}
      {goal ? (
        <button
          className="mh-textbtn"
          disabled={busy}
          onClick={() => void run(() => saveProfileApi({ goalWeight: null }), "Goal cleared")}
        >
          Clear goal
        </button>
      ) : null}
    </Sheet>
  );
}
