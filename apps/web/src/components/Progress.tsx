import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import {
  BIG_THREE,
  GOAL_BAND,
  dateOf,
  fmtWeight,
  fromUnit,
  liftProgress,
  toUnit,
  type BodyGoal,
  type GoalKind,
  type LiftProgress,
  type TopSet,
  type Unit,
} from "@stack/core";
import { ApiError, saveProfileApi, type FitnessOut } from "../api.js";
import { MONTHS } from "../format.js";

const short = (key: string) => {
  const d = dateOf(key);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};
const DAY = 864e5;
const addDaysKey = (key: string, n: number) => {
  const d = dateOf(key);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** "+12", "−3.5", "0" in the user's unit */
const delta = (lb: number, unit: Unit) => {
  const v = Math.round(toUnit(Math.abs(lb), unit) * 10) / 10;
  if (v === 0) return "0";
  return `${lb > 0 ? "+" : "−"}${Number.isInteger(v) ? v : v.toFixed(1)}`;
};
/** bodyweight to one decimal: 148.2, 160 */
const fmtBw = (lb: number, unit: Unit) => {
  const v = Math.round(toUnit(lb, unit) * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
};
const setText = (s: { weight: number; reps: number }, unit: Unit) =>
  s.weight ? `${fmtWeight(s.weight, unit)} ${unit} × ${s.reps}` : `${s.reps} reps`;

const GOAL_WORD: Record<GoalKind, string> = { lose: "Lose", gain: "Gain", maintain: "Maintain" };

/**
 * Progress: the big three (your heaviest set each session, real numbers only) and your body goal.
 * `id` is a lift id or "body"; picking another lift from the Lifts list charts it the same way.
 */
export function Progress({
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
    <section className="prog" aria-label="Progress">
      <div className="ph">
        <div>
          <h2>Progress</h2>
          <div className="d2">
            {isBody ? "Every weigh-in, against your goal" : "Your heaviest set each session"}
          </div>
        </div>
      </div>
      <div className="ptabs" role="tablist" aria-label="What to chart">
        {data.progress.lifts.map((l) => (
          <button
            key={l.exercise}
            role="tab"
            aria-selected={id === l.exercise}
            className={`chip${id === l.exercise ? " on" : ""}`}
            onClick={() => onPick(l.exercise)}
          >
            {l.name}
          </button>
        ))}
        {extra ? (
          <button role="tab" aria-selected className="chip on">
            {extra.name}
          </button>
        ) : null}
        <button
          role="tab"
          aria-selected={isBody}
          className={`chip${isBody ? " on" : ""}`}
          onClick={() => onPick("body")}
        >
          Body goal
        </button>
      </div>
      {lift ? (
        <LiftView lift={lift} unit={unit} today={data.today} onLog={onLog} />
      ) : (
        <BodyView data={data} onSaved={onSaved} />
      )}
    </section>
  );
}

/* ---------- a lift ---------- */

function LiftView({
  lift,
  unit,
  today,
  onLog,
}: {
  lift: LiftProgress;
  unit: Unit;
  today: string;
  onLog: () => void;
}) {
  const { sessions: ss, best, first, gain } = lift;
  const lower = lift.name.toLowerCase();
  if (!best || !first)
    return (
      <>
        <Facts
          items={[
            { k: "Best set", v: "–" },
            { k: "First session", v: "–" },
            { k: "Change", v: "–" },
          ]}
        />
        <div className="pempty">
          <div>
            <b>No {lower} logged yet</b>
            <span>Log one and your first dot lands here.</span>
            <button className="btn" onClick={onLog}>
              Log a workout
            </button>
          </div>
        </div>
      </>
    );
  return (
    <>
      <Facts
        items={[
          { k: "Best set", v: setText(best, unit), sub: short(best.date) },
          { k: "First session", v: setText(first, unit), sub: short(first.date) },
          {
            k: "Change",
            v: gain == null ? "–" : `${delta(gain, unit)} ${unit}`,
            sub: gain == null ? "Needs a second session" : `Over ${ss.length} sessions`,
            tone: gain == null || Math.abs(gain) < 0.5 ? undefined : gain > 0 ? "win" : "loss",
          },
        ]}
      />
      <Chart
        unit={unit}
        from={first.date}
        to={today}
        points={ss.map((s) => ({
          date: s.date,
          v: s.weight,
          mark: s.pr ? "pr" : undefined,
          label: `×${s.reps}`,
        }))}
        card={(i) => <SessionCard s={ss[i]!} unit={unit} />}
        floor0={best.weight === 0}
      />
      <p className="pnote">
        <i className="pkey" aria-hidden /> A new best: heavier than ever, or your heaviest weight for more
        reps.
      </p>
    </>
  );
}

function SessionCard({ s, unit }: { s: TopSet; unit: Unit }) {
  return (
    <>
      <div className="h">
        <span>{short(s.date)}</span>
        {s.pr ? <span className="win">{s.pr === "weight" ? "Heaviest ever" : "Rep best"}</span> : null}
      </div>
      <div className="r">
        <span>Top set</span>
        <span>{setText(s, unit)}</span>
      </div>
      <div className="r">
        <span>Sets at it</span>
        <span>{s.sets}</span>
      </div>
    </>
  );
}

/* ---------- body goal ---------- */

function BodyView({ data, onSaved }: { data: FitnessOut; onSaved: (out: FitnessOut, msg: string) => void }) {
  const unit = data.profile.unit;
  const g = data.progress.goal;
  const [editing, setEditing] = useState(false);
  const ws = [...data.weighIns]
    .filter((w) => w.date <= data.today)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!g || editing)
    return (
      <GoalForm
        data={data}
        goal={g}
        onCancel={g ? () => setEditing(false) : undefined}
        onDone={(out, msg) => (setEditing(false), onSaved(out, msg))}
      />
    );
  const toward = g.kind === "maintain" ? null : g.done;
  const word = g.kind === "lose" ? "lost" : "gained";
  const from = ws.find((w) => w.date >= g.start.date)?.date ?? g.start.date;
  const shown = ws.filter((w) => w.date >= from);
  return (
    <>
      <div className="gtop">
        <Facts
          items={[
            { k: "Now", v: `${fmtBw(g.now.weight, unit)} ${unit}`, sub: short(g.now.date) },
            {
              k: `Goal · ${GOAL_WORD[g.kind]}`,
              v: `${fmtBw(g.target, unit)} ${unit}`,
              sub: `Set ${short(g.start.date)}`,
            },
            g.kind === "maintain"
              ? {
                  k: "Status",
                  v: g.reached ? "Holding" : `${fmtBw(g.left, unit)} ${unit} out`,
                  sub: `Within ${fmtBw(GOAL_BAND, unit)} ${unit} counts`,
                  tone: g.reached ? "win" : "loss",
                }
              : {
                  k: "To go",
                  v: g.reached ? "Reached" : `${fmtBw(g.left, unit)} ${unit}`,
                  sub:
                    g.change30 == null
                      ? `Since ${short(g.start.date)}: ${delta(g.now.weight - g.start.weight, unit)} ${unit}`
                      : `Last 30 days: ${delta(g.change30, unit)} ${unit}`,
                  tone: g.reached ? "win" : undefined,
                },
          ]}
        />
        <button className="icon-btn" aria-label="Change goal" onClick={() => setEditing(true)}>
          <Pencil className="i s" strokeWidth={1.75} />
        </button>
      </div>
      {toward != null ? (
        <div className="gbar" aria-label={`${Math.round(g.share * 100)}% of the way`}>
          <div className="track">
            <i className={toward < 0 ? "loss" : ""} style={{ width: `${Math.max(0, g.share) * 100}%` }} />
          </div>
          <span>
            {toward < 0
              ? `${fmtBw(-toward, unit)} ${unit} the wrong way since ${short(g.start.date)}`
              : `${fmtBw(toward, unit)} of ${fmtBw(g.total, unit)} ${unit} ${word}`}
          </span>
        </div>
      ) : null}
      <Chart
        unit={unit}
        from={from}
        to={data.today}
        points={shown.map((w) => ({ date: w.date, v: w.weight, label: "" }))}
        card={(i) => (
          <>
            <div className="h">
              <span>{short(shown[i]!.date)}</span>
            </div>
            <div className="r">
              <span>Weight</span>
              <span>
                {fmtBw(shown[i]!.weight, unit)} {unit}
              </span>
            </div>
            <div className="r">
              <span>{g.kind === "maintain" ? "From goal" : "To go"}</span>
              <span>
                {g.kind === "maintain"
                  ? `${delta(shown[i]!.weight - g.target, unit)} ${unit}`
                  : `${fmtBw(Math.max(0, (g.kind === "lose" ? 1 : -1) * (shown[i]!.weight - g.target)), unit)} ${unit}`}
              </span>
            </div>
          </>
        )}
        goal={g}
      />
    </>
  );
}

function GoalForm({
  data,
  goal,
  onCancel,
  onDone,
}: {
  data: FitnessOut;
  goal: BodyGoal | null;
  onCancel?: () => void;
  onDone: (out: FitnessOut, msg: string) => void;
}) {
  const unit = data.profile.unit;
  const bw = data.stats.bodyweight;
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? "lose");
  const [target, setTarget] = useState(goal ? fmtBw(goal.target, unit) : "");
  const [err, setErr] = useState<string | null>(null);
  const pick = (k: GoalKind) => {
    setKind(k);
    setErr(null);
    if (k === "maintain" && bw != null) setTarget(fmtBw(bw, unit));
  };
  const save = async () => {
    const lb = fromUnit(Number(target), unit);
    if (!target || !Number.isFinite(lb)) return setErr("Type a goal weight.");
    try {
      onDone(await saveProfileApi({ goalWeight: lb, goalKind: kind }), "Goal saved");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    }
  };
  const clear = async () => onDone(await saveProfileApi({ goalWeight: null }), "Goal cleared");
  return (
    <div className="gform">
      <div className="gq">
        <b>{goal ? "Change your goal" : "Set a body goal"}</b>
        <span>
          {bw == null
            ? "Log your weight in Workout first. Progress counts from that weigh-in."
            : `You weigh ${fmtBw(bw, unit)} ${unit} now. Progress counts from today.`}
        </span>
      </div>
      <div className="grow">
        <div className="seg" role="group" aria-label="Goal">
          {(["lose", "gain", "maintain"] as const).map((k) => (
            <button key={k} className={kind === k ? "on" : ""} onClick={() => pick(k)}>
              {GOAL_WORD[k]}
            </button>
          ))}
        </div>
        <label className="gin">
          <input
            inputMode="decimal"
            value={target}
            onChange={(e) => (setErr(null), setTarget(e.target.value.replace(/[^\d.]/g, "").slice(0, 5)))}
            placeholder={kind === "gain" ? "160" : kind === "lose" ? "140" : "150"}
            aria-label="Goal weight"
          />
          {unit}
        </label>
        <button className="btn primary" onClick={save} disabled={bw == null}>
          Save goal
        </button>
        {onCancel ? (
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
      {err ? <p className="err">{err}</p> : null}
      {goal ? (
        <button className="linkish" onClick={clear}>
          Clear goal
        </button>
      ) : null}
    </div>
  );
}

/* ---------- shared bits ---------- */

function Facts({ items }: { items: { k: string; v: string; sub?: string; tone?: "win" | "loss" }[] }) {
  return (
    <dl className="pfacts">
      {items.map((it) => (
        <div key={it.k}>
          <dt>{it.k}</dt>
          <dd className={it.tone ?? ""}>{it.v}</dd>
          {it.sub ? <dd className="s">{it.sub}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

interface Pt {
  date: string;
  v: number;
  mark?: "pr";
  /** small text above the dot (reps) */
  label: string;
}

/** A time chart at real pixel size: dots on real dates, a custom hover card, an optional goal line. */
function Chart({
  unit,
  from,
  to,
  points,
  card,
  goal,
  floor0,
}: {
  unit: Unit;
  from: string;
  to: string;
  points: Pt[];
  card: (i: number) => React.ReactNode;
  goal?: BodyGoal;
  floor0?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 520 ? 220 : 260,
    L = 48,
    R = goal ? 72 : 16,
    T = 24,
    B = 28;
  // values in the user's unit so the gridlines land on round numbers
  const u = (lb: number) => toUnit(lb, unit);
  const vs = points.map((p) => u(p.v));
  if (goal) {
    vs.push(u(goal.target));
    if (goal.kind === "maintain") vs.push(u(goal.target - GOAL_BAND), u(goal.target + GOAL_BAND));
  }
  const lo0 = Math.min(...vs),
    hi0 = Math.max(...vs);
  const pad = Math.max(goal ? 2 : 5, (hi0 - lo0) * 0.15);
  const step = niceStep((hi0 - lo0 + pad * 2) / 4);
  const lo = floor0 ? 0 : Math.max(0, Math.floor((lo0 - pad) / step) * step),
    hi = Math.ceil((hi0 + pad) / step) * step;
  // time runs from the first point to today, at least two weeks wide
  const end = to > addDaysKey(from, 14) ? to : addDaysKey(from, 14);
  const t0 = dateOf(from).getTime(),
    t1 = dateOf(end).getTime();
  // dots sit 12px inside the axes so the first one never touches the labels
  const x = (d: string) => L + 12 + ((dateOf(d).getTime() - t0) / Math.max(DAY, t1 - t0)) * (W - L - R - 24);
  const y = (v: number) => T + (1 - (v - lo) / Math.max(1e-6, hi - lo)) * (H - T - B);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  // x labels: month starts, or weekly dates on a short range
  const span = (t1 - t0) / DAY;
  const xl: { key: string; text: string }[] = [];
  if (span <= 70) {
    for (let k = from; k <= end; k = addDaysKey(k, span <= 21 ? 7 : 14)) xl.push({ key: k, text: short(k) });
  } else {
    const d0 = dateOf(from);
    for (
      let d = new Date(d0.getFullYear(), d0.getMonth() + 1, 1);
      d.getTime() <= t1;
      d.setMonth(d.getMonth() + 1)
    )
      xl.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`,
        text: MONTHS[d.getMonth()]!.slice(0, 3),
      });
  }
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(u(p.v)).toFixed(1)}`)
    .join("");
  const showLabels = points.length <= 14 && W >= 420;
  const hp = hover != null ? points[hover] : null;
  const gy = goal ? y(u(goal.target)) : 0;

  return (
    <div className="pchart" ref={box} onMouseLeave={() => setHover(null)}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Progress chart">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" />
            <text x={L - 10} y={y(v) + 4} className="tick" textAnchor="end">
              {Number.isInteger(v) ? v : v.toFixed(1)}
            </text>
          </g>
        ))}
        <text x={L - 10} y={T - 10} className="tick" textAnchor="end">
          {unit}
        </text>
        {xl.map((m) => (
          <text key={m.key} x={x(m.key)} y={H - 8} className="tick" textAnchor="middle">
            {m.text}
          </text>
        ))}
        {goal ? (
          <g>
            {goal.kind === "maintain" ? (
              <rect
                x={L}
                width={W - L - R}
                y={y(u(goal.target + GOAL_BAND))}
                height={y(u(goal.target - GOAL_BAND)) - y(u(goal.target + GOAL_BAND))}
                className="gband"
              />
            ) : null}
            <line x1={L} x2={W - R} y1={gy} y2={gy} className="gline" />
            <text x={W - R + 8} y={gy - 3} className="gl">
              Goal
            </text>
            <text x={W - R + 8} y={gy + 11} className="gl v">
              {fmtBw(goal.target, unit)}
            </text>
          </g>
        ) : null}
        {points.length > 1 ? <path d={line} className="pline" /> : null}
        {hp ? <line x1={x(hp.date)} x2={x(hp.date)} y1={T} y2={H - B} className="cross" /> : null}
        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={x(p.date)}
              cy={y(u(p.v))}
              r={p.mark ? 4.5 : hover === i ? 4 : 3}
              className={p.mark ? "ppr" : "pdot"}
            />
            {showLabels && p.label ? (
              <text x={x(p.date)} y={y(u(p.v)) - 10} className="plab" textAnchor="middle">
                {p.label}
              </text>
            ) : null}
          </g>
        ))}
        {points.map((p, i) => {
          const prev = i ? x(points[i - 1]!.date) : L;
          const next = i < points.length - 1 ? x(points[i + 1]!.date) : W - R;
          const cx = x(p.date);
          const a = i ? (prev + cx) / 2 : L,
            b = i < points.length - 1 ? (cx + next) / 2 : W - R;
          return (
            <rect
              key={`h${i}`}
              x={a}
              width={Math.max(1, b - a)}
              y={T}
              height={H - T - B}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          );
        })}
      </svg>
      {hp && hover != null ? (
        <div
          className="pcard"
          role="tooltip"
          style={{
            // beside the dot, on whichever side has room, so the line stays visible
            left: x(hp.date) + 216 < W ? x(hp.date) + 16 : x(hp.date) - 216,
            top: Math.min(H - B - 90, Math.max(0, y(u(hp.v)) - 45)),
          }}
        >
          {card(hover)}
        </div>
      ) : null}
      {points.length === 1 ? <p className="pone">One so far. The line starts with the next one.</p> : null}
    </div>
  );
}

function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-6))));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
