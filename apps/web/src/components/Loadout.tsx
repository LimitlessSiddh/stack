import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { dateOf, type StreakInsurance, type WeekendShield } from "@stack/core";
import { clearRest, clearWorkoutOff, setWorkoutOff, useRefresh, type DayOut } from "../api.js";
import { MONTHS } from "../format.js";

const REASONS = ["Recovery", "Sick", "Travel", "Family"] as const;
const DAY = ["Fri", "Sat", "Sun"] as const;

const short = (key: string) => {
  const d = dateOf(key);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

const tile = (r: string) =>
  r === "won"
    ? "won"
    : r === "lost" || r === "nolog"
      ? "lost"
      : r === "live"
        ? "live"
        : r === "rest"
          ? "rest"
          : "";

/** Friday to Sunday: where days leak. Shows this weekend (or the next one) and the weekend record. */
function Shield({ s }: { s: WeekendShield }) {
  const w = s.weekends;
  return (
    <div className="lo-cell" aria-label="Weekend shield">
      <span className="lbl lo-lbl">
        Weekend shield
        <span className={`lo-tag${s.active ? " on" : ""}`}>
          {s.active ? "Active" : `Up ${short(s.days[0]!.date)}`}
        </span>
      </span>
      <div className="lo-body">
        <div className="ws-days">
          {s.days.map((d, i) => (
            <div key={d.date} className={`ws-day ${tile(d.result)}`} aria-label={`${DAY[i]} ${d.result}`}>
              <span>{DAY[i]}</span>
            </div>
          ))}
        </div>
        <div className="lo-fig">
          {w.wins}
          <span className="dash">–</span>
          {w.losses}
          <span className="u">weekends</span>
        </div>
      </div>
      <span className="note">
        Weekdays {s.weekdays.wins}–{s.weekdays.losses}
      </span>
    </div>
  );
}

const coverText = (c: StreakInsurance) => {
  const n = `${c.streak} ${c.streak === 1 ? "day" : "days"}`;
  switch (c.cover) {
    case "won":
      return `Streak ${n}, today is won`;
    case "rest":
      return "Rest day today. Streak is safe";
    case "off":
      return "Workout off today. Work and gratitude still count";
    case "insured":
      return c.workoutDone
        ? "Workout already done today. Keep the credit"
        : `Streak ${n} on the line. A credit covers the workout`;
    case "exposed":
      return `Streak ${n} on the line. No credits left`;
    default:
      return "No streak yet. Win today to start one";
  }
};

/** Today holds a credit that can go back. */
const canUndo = (c: StreakInsurance) => c.workoutOff || c.cover === "rest";

const tokens = (c: StreakInsurance, armed: boolean) => (
  <div className="cr-tokens" role="img" aria-label={`${c.left} of ${c.total} credits left`}>
    {Array.from({ length: c.total }, (_, i) => (
      <div
        key={i}
        className={`cr-token${i < c.left ? " full" : ""}${armed && i === c.left - 1 ? " armed" : ""}`}
      >
        <ShieldCheck className="i s" strokeWidth={1.75} aria-hidden />
        <span>{String(i + 1).padStart(2, "0")}</span>
      </div>
    ))}
  </div>
);

/** Cash in or undo a rest credit for today: the workout is off, work and gratitude still count. */
function useCashIn(c: StreakInsurance, today: string, onSaved: (m: string) => void) {
  const refresh = useRefresh();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const act = async (fn: () => Promise<DayOut>, msg: (d: DayOut) => string) => {
    setBusy(true);
    setErr(null);
    try {
      const d = await fn();
      setPicking(false);
      refresh();
      onSaved(msg(d));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return {
    picking,
    setPicking,
    busy,
    err,
    cash: (r: string) =>
      act(
        () => setWorkoutOff(today, r),
        (d) => (d.result === "won" ? "Workout off. Day won" : "Workout off today"),
      ),
    undo: () =>
      act(
        () => (c.workoutOff ? clearWorkoutOff(today) : clearRest(today)),
        () => "Credit back",
      ),
  };
}

/** The month's rest credits: cash one in and today's workout is off. */
function Credits({ c, today, onSaved }: { c: StreakInsurance; today: string; onSaved: (m: string) => void }) {
  const { picking, setPicking, busy, err, cash, undo } = useCashIn(c, today, onSaved);
  const used = c.total - c.left;
  return (
    <div className="lo-cell lo-credits" aria-label="Rest credits">
      <span className="lbl lo-lbl">
        Rest credits
        <span className="lo-tag">Refill {short(c.refill)}</span>
      </span>
      <div className="lo-body">
        {tokens(c, picking)}
        <div className="lo-fig">
          {c.left}
          <span className="dash">/</span>
          {c.total}
          <span className="u">left</span>
        </div>
        <div className="cr-act">
          {canUndo(c) ? (
            <button className="btn" disabled={busy} onClick={undo}>
              Undo
            </button>
          ) : picking ? null : (
            <button className="btn primary" disabled={!c.canCash || busy} onClick={() => setPicking(true)}>
              Cash in
            </button>
          )}
        </div>
      </div>
      {picking ? (
        <div className="note cr-pick">
          <span>Workout off. Why?</span>
          {REASONS.map((r) => (
            <button key={r} className="chip" disabled={busy} onClick={() => cash(r)}>
              {r}
            </button>
          ))}
          <button className="chip" onClick={() => setPicking(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <span className={`note cr-cover ${c.cover}`}>
          {err ?? `${coverText(c)}${used ? ` · ${used} used` : ""}`}
        </span>
      )}
    </div>
  );
}

/** Weekend shield as one stat of the record row. Details live in its hover card. */
export function WeekendStat({ s }: { s: WeekendShield }) {
  const w = s.weekends;
  return (
    <div className="stat ws-stat" tabIndex={0} aria-label="Weekend shield">
      <span className="lbl lo-lbl">Weekend shield{s.active && <span className="lo-tag on">On</span>}</span>
      <div className="fig">
        {w.wins}
        <span className="dash">–</span>
        {w.losses}
        <div className="ws-days mini">
          {s.days.map((d, i) => (
            <div key={d.date} className={`ws-day ${tile(d.result)}`} aria-label={`${DAY[i]} ${d.result}`}>
              <span>{DAY[i]![0]}</span>
            </div>
          ))}
        </div>
      </div>
      <span className="note">
        Weekdays {s.weekdays.wins}–{s.weekdays.losses}
      </span>
      <span className="hcard" aria-hidden>
        <span>
          Weekends{" "}
          <b>
            {w.wins}–{w.losses}
          </b>
        </span>
        <span>
          Weekdays{" "}
          <b>
            {s.weekdays.wins}–{s.weekdays.losses}
          </b>
        </span>
        <small>{s.active ? "Shield is on this weekend." : `Shield goes up ${short(s.days[0]!.date)}.`}</small>
      </span>
    </div>
  );
}

const coverShort = (c: StreakInsurance) =>
  c.cover === "won"
    ? "Today is won"
    : c.cover === "rest"
      ? "Rest day today"
      : c.cover === "off"
        ? "Workout off today"
        : c.workoutDone
          ? "Workout done"
          : c.cover === "insured"
            ? "Covers 1 workout"
            : c.cover === "exposed"
              ? "No credits left"
              : `Refill ${short(c.refill)}`;

/** Rest credits as one stat of the record row. Cash in opens a small reason picker. */
export function CreditsStat({
  c,
  today,
  onSaved,
}: {
  c: StreakInsurance;
  today: string;
  onSaved: (m: string) => void;
}) {
  const { picking, setPicking, busy, err, cash, undo } = useCashIn(c, today, onSaved);
  const used = c.total - c.left;
  return (
    <div className={`stat cr-stat${picking ? " picking" : ""}`} aria-label="Rest credits">
      <span className="lbl">Rest credits</span>
      <div className="fig">
        {tokens(c, picking)}
        <span className="cr-left">
          {c.left}
          <span className="dash">/</span>
          {c.total}
        </span>
      </div>
      <span className="note cr-note">
        <span className={`cr-cover ${c.cover}`}>{err ?? coverShort(c)}</span>
        {canUndo(c) ? (
          <button className="btn cr-btn" disabled={busy} onClick={undo}>
            Undo
          </button>
        ) : (
          <button
            className="btn primary cr-btn"
            disabled={!c.canCash || busy}
            aria-expanded={picking}
            onClick={() => setPicking(!picking)}
          >
            Cash in
          </button>
        )}
      </span>
      {picking ? (
        <div className="cr-pop" role="dialog" aria-label="Cash in a rest credit">
          <span>Workout off. Why?</span>
          {REASONS.map((r) => (
            <button key={r} className="chip" disabled={busy} onClick={() => cash(r)}>
              {r}
            </button>
          ))}
          <button className="chip" onClick={() => setPicking(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <span className="hcard" aria-hidden>
          <span>
            Left this month{" "}
            <b>
              {c.left} of {c.total}
            </b>
          </span>
          {used > 0 && (
            <span>
              Used <b>{used}</b>
            </span>
          )}
          <span>
            Refill <b>{short(c.refill)}</b>
          </span>
          <small>{coverText(c)}</small>
        </span>
      )}
    </div>
  );
}

/** Under the record: the weekend shield and the rest credits. */
export function Loadout({
  shield,
  insurance,
  today,
  onSaved,
}: {
  shield: WeekendShield;
  insurance: StreakInsurance;
  today: string;
  onSaved: (m: string) => void;
}) {
  return (
    <section className="loadout" aria-label="Weekend shield and rest credits">
      <Shield s={shield} />
      <Credits c={insurance} today={today} onSaved={onSaved} />
    </section>
  );
}
