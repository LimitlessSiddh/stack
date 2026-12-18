import { useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { FOCUS_RULES, RULES, sessionXp, type FocusActivity, type FocusSessionOut } from "@stack/core";
import {
  ApiError,
  addFocusActivityApi,
  deleteFocusSessionApi,
  removeFocusActivityApi,
  saveFocusSessionApi,
  type FitnessOut,
} from "../../../api.js";
import { BigButton, Ico, Segmented, Sheet } from "../../phone-ui.js";
import { NumField, Segs } from "./bits.js";
import { ago, focusDate, focusPresets, pipFills } from "./logic.js";

const R = FOCUS_RULES;
type Fit = FitnessOut;

/**
 * Focus: the Focus stat trained like a game skill. Pick an activity, set minutes, save.
 * Same rules and saves as the Mac (FOCUS_RULES, saveFocusSessionApi). Never changes a day's result.
 */
export function FocusView({
  data,
  onPick,
  onAdd,
  onDone,
}: {
  data: Fit;
  onPick: (a: FocusActivity) => void;
  onAdd: () => void;
  onDone: (out: Fit, msg: string) => void;
}) {
  const { focus: f, focusActivities: acts, focusSessions: sessions, today } = data;
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const del = async (s: FocusSessionOut) => {
    setBusy(s.id);
    try {
      onDone(await deleteFocusSessionApi(s.id), "Session removed");
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't remove. Try again.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <section className="mh-flevel" aria-label="Focus level">
        <div className="top">
          <b className="m-num">{f.level}</b>
          <span className="t">Focus level</span>
          <span className="m-num k">{f.level >= R.maxLevel ? "Max" : `${f.intoLevel} / ${R.xpPerLevel}`}</span>
        </div>
        <Segs fills={pipFills(f.intoLevel, R.xpPerLevel)} />
        <div className="today">
          <span className="t">Training today</span>
          <Segs fills={pipFills(f.todayTraining, R.dailyTrainingXp)} tone={f.todayTraining ? "win" : undefined} />
          <span className="m-num k">
            {f.todayTraining} / {R.dailyTrainingXp}
          </span>
        </div>
        <p className="rule">
          {RULES.workHours} h of work <b>+{R.workDayXp}</b> · Training <b>+1 per {R.minutesPerXp} min</b>
          <br />
          Training max {R.dailyTrainingXp} a day · <b>{R.xpPerLevel} = 1 level</b>
        </p>
      </section>

      <section className="mh-sec" aria-label="Training">
        <div className="mh-h2row spread">
          <h2 className="m-h2">Training</h2>
          <span className="k">Pick one, set minutes, save</span>
        </div>
        <div className="mh-picks">
          {acts.map((a) => (
            <button key={a.id} className="mh-pick" onClick={() => onPick(a)}>
              <b>{a.name}</b>
              <span className="m-num">{a.minMinutes}+ min</span>
            </button>
          ))}
          {acts.length < 8 + R.maxCustom ? (
            <button className="mh-pick add" onClick={onAdd}>
              <Ico I={Plus} size={18} />
              <b>Add your own</b>
              <span>Pick its minimum</span>
            </button>
          ) : null}
        </div>
      </section>

      <section className="mh-sec" aria-label="Recent sessions">
        <h2 className="mh-h3">Recent sessions</h2>
        {sessions.length ? (
          <div className="mh-sessions">
            {sessions.slice(0, 6).map((s) => {
              const tag = s.xp
                ? `+${s.xp}`
                : s.capped
                  ? "Daily max"
                  : s.minutes < s.minMinutes
                    ? `Under ${s.minMinutes} min`
                    : "+0";
              return (
                <div className="mh-sess" key={s.id}>
                  <span className="t">
                    <b>{s.name}</b>
                    <span className="m-num">
                      {s.minutes} min · {ago(s.date, today)}
                    </span>
                  </span>
                  <span className={`x m-num${s.xp ? " win" : ""}`}>{tag}</span>
                  <button
                    className="m-iconbtn"
                    aria-label={`Remove ${s.name} session`}
                    disabled={busy === s.id}
                    onClick={() => void del(s)}
                  >
                    <Ico I={X} size={18} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mh-secsub">Log your first session. Every one grows your Focus level.</p>
        )}
        {err ? <p className="mh-err">{err}</p> : null}
      </section>
    </>
  );
}

/** Log minutes for one activity: a big stepper, presets, and what it earns. */
export function FocusSheet({
  open,
  act,
  data,
  onClose,
  onDone,
}: {
  open: boolean;
  act: FocusActivity | null;
  data: Fit;
  onClose: () => void;
  onDone: (out: Fit, msg: string) => void;
}) {
  const { focus: f, focusSessions: sessions, today } = data;
  const [mins, setMins] = useState(20);
  const [day, setDay] = useState<"today" | "yesterday">("today");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [was, setWas] = useState<string | null>(null);
  const key = open && act ? act.id : null;
  if (key !== was) {
    setWas(key);
    if (act && key) {
      setMins(Math.max(30, act.minMinutes));
      setDay("today");
      setErr(null);
    }
  }
  if (!act) return null;

  const date = focusDate(day, today);
  const used = date === today ? f.todayTraining : sessions.filter((s) => s.date === date).reduce((n, s) => n + s.xp, 0);
  const room = Math.max(0, R.dailyTrainingXp - used);
  const raw = sessionXp(mins, act.minMinutes);
  const earn = Math.min(raw, room);
  // only today's gain shows on today's level; yesterday's lands in the same total
  const after = Math.min(f.intoLevel + earn, R.xpPerLevel);
  const levelUp = f.intoLevel + earn >= R.xpPerLevel && f.level < R.maxLevel;
  const title =
    mins < act.minMinutes
      ? `Needs ${act.minMinutes}+ min`
      : room <= 0
        ? "Daily max reached"
        : raw > room
          ? "Max for today"
          : "Toward Focus";

  const run = async (go: () => Promise<Fit>, msg: (out: Fit) => string) => {
    setBusy(true);
    try {
      const out = await go();
      onDone(out, msg(out));
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    void run(
      () => saveFocusSessionApi({ activity: act.id, minutes: mins, date }),
      (out) =>
        out.focus.level > f.level ? `Focus level ${out.focus.level}` : earn ? `+${earn} · ${act.name}` : `${act.name} saved`,
    );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={act.name}
      footer={
        <BigButton onClick={save} disabled={busy || mins < 1}>
          Save
        </BigButton>
      }
    >
      <p className="mh-sheetsub">{act.minMinutes}+ min counts</p>
      <div className="mh-bigstep">
        <button aria-label="Fewer minutes" disabled={mins <= 5} onClick={() => setMins((m) => Math.max(5, m - 5))}>
          <Ico I={Minus} />
        </button>
        <output className="m-num" aria-live="polite">
          {mins}
          <span>min</span>
        </output>
        <button
          aria-label="More minutes"
          disabled={mins >= R.maxMinutes}
          onClick={() => setMins((m) => Math.min(R.maxMinutes, m + 5))}
        >
          <Ico I={Plus} />
        </button>
      </div>
      <div className="mh-presets">
        {focusPresets(act.minMinutes).map((p) => (
          <button
            key={p}
            className={`m-chip m-num${mins === p ? " on" : ""}`}
            aria-pressed={mins === p}
            onClick={() => setMins(p)}
          >
            {p} min
          </button>
        ))}
      </div>
      <div className="mh-earn">
        <b className={`m-num${earn ? " win" : ""}`}>+{earn}</b>
        <span className="t">
          <b>{title}</b>
          <span>
            {levelUp
              ? `Focus level ${f.level + 1} after this`
              : `Focus level ${f.level} · ${after} / ${R.xpPerLevel} after this`}
          </span>
        </span>
        <Segs fills={pipFills(after, R.xpPerLevel)} tone="win" thin />
      </div>
      <div className="mh-day">
        <Segmented
          label="Day"
          value={day}
          onChange={setDay}
          options={[
            { id: "today", name: "Today" },
            { id: "yesterday", name: "Yesterday" },
          ]}
        />
      </div>
      {err ? <p className="mh-err">{err}</p> : null}
      {act.custom ? (
        <button
          className="mh-textbtn"
          disabled={busy}
          onClick={() =>
            void run(
              () => removeFocusActivityApi(act.id),
              () => `${act.name} removed`,
            )
          }
        >
          Remove {act.name}
        </button>
      ) : null}
    </Sheet>
  );
}

/** Your own activity: a name and the minutes it takes to count. */
export function AddSheet({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (out: Fit, msg: string) => void }) {
  const [name, setName] = useState("");
  const [min, setMin] = useState("15");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) {
      setName("");
      setMin("15");
      setErr(null);
    }
  }
  const n = Number(min) || 0;
  const ok = name.trim().length > 0 && n >= R.minCustomMinutes && n <= R.maxCustomMinutes;
  const add = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      onDone(await addFocusActivityApi(name.trim(), n), `${name.trim()} added`);
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't add.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add your own"
      footer={
        <BigButton onClick={() => void add()} disabled={busy || !ok}>
          Add
        </BigButton>
      }
    >
      <div className="mh-log">
        <label className="mh-lab">
          <span>Name</span>
          <input
            className="mh-field"
            placeholder="Shooting hoops"
            aria-label="Activity name"
            maxLength={R.maxName}
            value={name}
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void add()}
          />
        </label>
        <div className="mh-field row">
          <span className="grow">Counts from</span>
          <NumField value={min} onChange={setMin} step={5} max={R.maxCustomMinutes} unit="min" label="minimum minutes" len={3} />
        </div>
        <p className="mh-note">
          Sessions this long or longer grow Focus, {R.minCustomMinutes} to {R.maxCustomMinutes} min.
        </p>
        {err ? <p className="mh-err">{err}</p> : null}
      </div>
    </Sheet>
  );
}
