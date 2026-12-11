import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Crosshair, Minus, Plus, X } from "lucide-react";
import {
  FOCUS_RULES,
  addDays,
  dateOf,
  sessionXp,
  type FocusActivity,
  type FocusSessionOut,
} from "@stack/core";
import {
  ApiError,
  addFocusActivityApi,
  deleteFocusSessionApi,
  removeFocusActivityApi,
  saveFocusSessionApi,
  type FitnessOut,
} from "../api.js";
import { MONTHS } from "../format.js";

const PRESETS = [10, 20, 30, 45];
const R = FOCUS_RULES;

const when = (key: string, today: string) => {
  if (key === today) return "Today";
  if (key === addDays(today, -1)) return "Yesterday";
  const d = dateOf(key);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/**
 * Focus training: the Focus stat as a game skill. Pick an activity, set the minutes, save.
 * Training adds XP to the same Focus bar as 4-hour work days. It never changes a day's result.
 */
export function FocusBand({
  data,
  onDone,
}: {
  data: FitnessOut;
  onDone: (out: FitnessOut, msg: string) => void;
}) {
  const { focus: f, focusActivities: acts, focusSessions: sessions, today } = data;
  const [picked, setPicked] = useState<string | null>(null);
  const [mins, setMins] = useState(20);
  const [day, setDay] = useState<"today" | "yesterday">("today");
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);

  const act = acts.find((a) => a.id === picked) ?? null;
  const date = day === "today" ? today : addDays(today, -1);
  const usedOn = (d: string) =>
    d === today ? f.todayTraining : sessions.filter((s) => s.date === d).reduce((n, s) => n + s.xp, 0);
  const room = R.dailyTrainingXp - usedOn(date);
  const earn = act ? Math.min(sessionXp(mins, act.minMinutes), Math.max(0, room)) : 0;
  const preview = !act
    ? ""
    : mins < act.minMinutes
      ? `Needs ${act.minMinutes}+ min`
      : room <= 0
        ? "Daily max reached"
        : `+${earn} XP`;

  const pick = (a: FocusActivity) => {
    setErr(null);
    setAdding(false);
    if (picked === a.id) return setPicked(null);
    setPicked(a.id);
    setMins((m) => Math.max(m, a.minMinutes));
  };
  const step = (d: number) => setMins((m) => Math.max(5, Math.min(R.maxMinutes, m + d)));

  const run = async (go: () => Promise<FitnessOut>, msg: (out: FitnessOut) => string) => {
    setBusy(true);
    try {
      const out = await go();
      if (out.focus.level > f.level) setUp(true);
      onDone(out, msg(out));
      setErr(null);
      return true;
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!up) return;
    const t = setTimeout(() => setUp(false), 1400);
    return () => clearTimeout(t);
  }, [up]);

  const save = async () => {
    if (!act) return;
    const ok = await run(
      () => saveFocusSessionApi({ activity: act.id, minutes: mins, date }),
      (out) =>
        out.focus.level > f.level
          ? `Focus level ${out.focus.level}`
          : earn
            ? `+${earn} XP · ${act.name}`
            : `${act.name} saved`,
    );
    if (ok) {
      setPicked(null);
      setDay("today");
    }
  };

  // arrow keys move between tiles, like a game menu
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const cols = window.matchMedia("(max-width: 760px)").matches ? 2 : 3;
    const n = acts.length;
    const to =
      e.key === "ArrowRight"
        ? i + 1
        : e.key === "ArrowLeft"
          ? i - 1
          : e.key === "ArrowDown"
            ? i + cols
            : e.key === "ArrowUp"
              ? i - cols
              : null;
    if (to == null) return;
    e.preventDefault();
    tiles.current[(to + n) % n]?.focus();
  };

  const bar = (lit: number, total: number, tone = "") => (
    <div className={`fpips ${tone}`} aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < lit ? "lit" : ""} />
      ))}
    </div>
  );

  return (
    <section className="fband" aria-label="Focus training">
      <div className="fstat">
        <h2>
          <Crosshair className="i" strokeWidth={1.75} aria-hidden />
          Focus training
        </h2>
        <div className="flv">
          <b className={up ? "up" : ""}>{f.level}</b>
          <div className="fxp">
            <div className="fl">
              <span>Focus level</span>
              <span>{f.level >= R.maxLevel ? "Max" : `${f.intoLevel} / ${R.xpPerLevel} XP`}</span>
            </div>
            {bar(f.intoLevel, R.xpPerLevel)}
          </div>
        </div>
        <div className="ftoday">
          <span>Training today</span>
          {bar(f.todayTraining, R.dailyTrainingXp, "win")}
          <span className="n">
            {f.todayTraining} / {R.dailyTrainingXp}
          </span>
        </div>
        <p className="frule">
          4h of work <b>+{R.workDayXp} XP</b> · Training <b>+1 XP per {R.minutesPerXp} min</b>, up to{" "}
          {R.dailyTrainingXp} a day · {R.xpPerLevel} XP = 1 level
        </p>
      </div>

      <div className="flog">
        <div className="fhint">Pick one, set minutes, save</div>
        <div className="ftiles" role="radiogroup" aria-label="Focus activity">
          {acts.map((a, i) => (
            <button
              key={a.id}
              ref={(el) => {
                tiles.current[i] = el;
              }}
              role="radio"
              aria-checked={picked === a.id}
              tabIndex={picked ? (picked === a.id ? 0 : -1) : i === 0 ? 0 : -1}
              className={`ftile${picked === a.id ? " on" : ""}`}
              onClick={() => pick(a)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <span className="fn">{a.name}</span>
              <span className="fm">{a.minMinutes}+ min</span>
            </button>
          ))}
          {acts.length < 8 + R.maxCustom ? (
            <button
              className={`ftile add${adding ? " on" : ""}`}
              onClick={() => (setAdding((v) => !v), setPicked(null), setErr(null))}
            >
              <span className="fn">
                <Plus className="i s" strokeWidth={2} aria-hidden />
                Add your own
              </span>
              <span className="fm">Pick its minimum</span>
            </button>
          ) : null}
        </div>

        {act ? (
          <div className="fbar">
            <div className="fr">
              <b className="fbn">{act.name}</b>
              <button className="fsq" aria-label="5 minutes less" onClick={() => step(-5)}>
                <Minus className="i s" strokeWidth={2} />
              </button>
              <label className="fmin">
                <input
                  inputMode="numeric"
                  aria-label="Minutes"
                  value={mins}
                  onChange={(e) =>
                    setMins(Math.min(R.maxMinutes, Number(e.target.value.replace(/\D/g, "")) || 0))
                  }
                  onKeyDown={(e) => e.key === "Enter" && void save()}
                />
                <span>min</span>
              </label>
              <button className="fsq" aria-label="5 minutes more" onClick={() => step(5)}>
                <Plus className="i s" strokeWidth={2} />
              </button>
              <div className="fpre">
                {PRESETS.map((p) => (
                  <button key={p} className={`chip${mins === p ? " on" : ""}`} onClick={() => setMins(p)}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="fr">
              <div className="seg sm" role="group" aria-label="Day">
                <button className={day === "today" ? "on" : ""} onClick={() => setDay("today")}>
                  Today
                </button>
                <button className={day === "yesterday" ? "on" : ""} onClick={() => setDay("yesterday")}>
                  Yesterday
                </button>
              </div>
              <span className="fsp" />
              <span className={`fearn${earn ? "" : " none"}`}>{preview}</span>
              {act.custom ? (
                <button
                  className="btn sm ghost"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => removeFocusActivityApi(act.id),
                      () => `${act.name} removed`,
                    ).then((ok) => ok && setPicked(null))
                  }
                >
                  Remove
                </button>
              ) : null}
              <button className="btn primary" disabled={busy || mins < 1} onClick={() => void save()}>
                Save
              </button>
            </div>
          </div>
        ) : null}

        {adding ? (
          <AddActivity
            busy={busy}
            onAdd={(name, min) =>
              run(
                () => addFocusActivityApi(name, min),
                () => `${name} added`,
              ).then((ok) => ok && setAdding(false))
            }
          />
        ) : null}
        {err ? <p className="err">{err}</p> : null}
      </div>

      <div className="fhist">
        <div className="fhint">Recent sessions</div>
        {sessions.length ? (
          sessions.slice(0, 6).map((s) => (
            <SessionRow
              key={s.id}
              s={s}
              today={today}
              onDelete={() =>
                void run(
                  () => deleteFocusSessionApi(s.id),
                  () => "Session removed",
                )
              }
            />
          ))
        ) : (
          <p className="empty-note">Log your first session. Every one grows your Focus level.</p>
        )}
      </div>
    </section>
  );
}

function SessionRow({ s, today, onDelete }: { s: FocusSessionOut; today: string; onDelete: () => void }) {
  const tag = s.xp
    ? `+${s.xp} XP`
    : s.capped
      ? "Daily max"
      : s.minutes < s.minMinutes
        ? `Under ${s.minMinutes} min`
        : "0 XP";
  return (
    <div className="frow">
      <div className="ft">
        <b>{s.name}</b>
        <span>
          {s.minutes} min · {when(s.date, today)}
        </span>
      </div>
      <span className={`fx${s.xp ? " won" : ""}`}>{tag}</span>
      <button className="fdel" aria-label={`Remove ${s.name} session`} onClick={onDelete}>
        <X className="i s" strokeWidth={1.75} />
      </button>
    </div>
  );
}

function AddActivity({ busy, onAdd }: { busy: boolean; onAdd: (name: string, min: number) => void }) {
  const [name, setName] = useState("");
  const [min, setMin] = useState(15);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const ok = name.trim().length > 0 && min >= R.minCustomMinutes;
  return (
    <div className="fbar fadd">
      <input
        ref={ref}
        className="fname"
        placeholder="Shooting hoops"
        aria-label="Activity name"
        maxLength={R.maxName}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && ok && onAdd(name, min)}
      />
      <span className="fl2">Counts from</span>
      <label className="fmin">
        <input
          inputMode="numeric"
          aria-label="Minimum minutes"
          value={min}
          onChange={(e) =>
            setMin(Math.min(R.maxCustomMinutes, Number(e.target.value.replace(/\D/g, "")) || 0))
          }
        />
        <span>min</span>
      </label>
      <button className="btn primary" disabled={busy || !ok} onClick={() => onAdd(name, min)}>
        Add
      </button>
    </div>
  );
}
