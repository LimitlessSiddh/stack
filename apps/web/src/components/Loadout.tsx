import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { dateOf, type StreakInsurance, type WeekendShield } from "@stack/core";
import { clearRest, setRest, useRefresh } from "../api.js";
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
      return `Credit cashed. Streak ${n} is safe`;
    case "insured":
      return `Streak ${n} on the line. Insured`;
    case "exposed":
      return `Streak ${n} on the line. No cover left`;
    default:
      return "No streak yet. Win today to start one";
  }
};

/** The month's rest days as credits: cash one in and today is a rest day, streak safe. */
function Credits({ c, today, onSaved }: { c: StreakInsurance; today: string; onSaved: (m: string) => void }) {
  const refresh = useRefresh();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      setPicking(false);
      refresh();
      onSaved(msg);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const used = c.total - c.left;
  return (
    <div className="lo-cell lo-credits" aria-label="Rest credits">
      <span className="lbl lo-lbl">
        Rest credits
        <span className="lo-tag">Refill {short(c.refill)}</span>
      </span>
      <div className="lo-body">
        <div className="cr-tokens" role="img" aria-label={`${c.left} of ${c.total} credits left`}>
          {Array.from({ length: c.total }, (_, i) => (
            <div
              key={i}
              className={`cr-token${i < c.left ? " full" : ""}${picking && i === c.left - 1 ? " armed" : ""}`}
            >
              <ShieldCheck className="i s" strokeWidth={1.75} aria-hidden />
              <span>{String(i + 1).padStart(2, "0")}</span>
            </div>
          ))}
        </div>
        <div className="lo-fig">
          {c.left}
          <span className="dash">/</span>
          {c.total}
          <span className="u">left</span>
        </div>
        <div className="cr-act">
          {c.cover === "rest" ? (
            <button
              className="btn"
              disabled={busy}
              onClick={() => act(() => clearRest(today), "Credit back")}
            >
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
          <span>Cash 1 for today. Why?</span>
          {REASONS.map((r) => (
            <button
              key={r}
              className="chip"
              disabled={busy}
              onClick={() => act(() => setRest(today, r), "Credit cashed. Streak safe")}
            >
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
