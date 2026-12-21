import { useState } from "react";
import {
  Activity,
  CalendarCheck,
  CalendarRange,
  Clock,
  Dumbbell,
  Video,
  type LucideIcon,
} from "lucide-react";
import {
  CHALLENGE_INFO,
  CHALLENGE_KINDS,
  EXERCISES,
  addDays,
  challengeTitle,
  dateOf,
  isWeekend,
  type ChallengeKind,
  type ChallengeView,
} from "@stack/core";
import { ApiError, saveChallengeApi, useRefresh } from "../api.js";
import { MONTHS } from "../format.js";

const ICON: Record<ChallengeKind, LucideIcon> = {
  posts: Video,
  work: Clock,
  wins: CalendarCheck,
  weekendWins: CalendarRange,
  lift: Dumbbell,
  sessions: Activity,
};

const LIFTS = EXERCISES.filter((e) => !e.bodyweight);
const shortDay = (key: string) => {
  const d = dateOf(key);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};
const monthName = (month: string) => MONTHS[dateOf(`${month}-01`).getMonth()]!;
const num = (n: number) => String(Math.round(n * 10) / 10);

/** The facts under the bar, worded for the goal. */
function facts(v: ChallengeView, today: string): [string, string][] {
  const k = v.challenge.kind;
  const unit =
    k === "lift" ? "lb" : k === "wins" || k === "weekendWins" ? (v.needed === 1 ? "win" : "wins") : v.unit;
  if (v.status === "done")
    return [
      ["Done on", shortDay(v.doneOn!)],
      [k === "lift" ? "Best" : "Total", `${num(v.have)} ${v.unit}`],
    ];
  if (v.status === "missed")
    return [
      ["Finished on", `${num(v.have)} of ${num(v.target)}`],
      ["Short by", `${num(v.needed)} ${unit}`],
    ];
  if (v.status === "ahead") return [["Starts", shortDay(`${v.challenge.month}-01`)]];
  const out: [string, string][] = [];
  if (k === "lift") out.push(["Best this month", `${num(v.have)} lb`]);
  if (k === "posts" || k === "work" || k === "sessions")
    out.push(["At this pace", v.paceDate ? `done ${shortDay(v.paceDate)}` : "not by month end"]);
  out.push(["Still needed", `${num(v.needed)} ${unit}`]);
  if (v.perDay !== null) out.push(["Per day", `${num(v.perDay)}${k === "work" ? " h" : ""}`]);
  if (k === "weekendWins") {
    let left = 0;
    for (let d = addDays(today, 1), i = 0; i < v.daysLeft; i++, d = addDays(d, 1)) if (isWeekend(d)) left++;
    out.push(["Weekend days left", String(left + (isWeekend(today) ? 1 : 0))]);
  }
  return out;
}

function Bar({ v, n }: { v: ChallengeView; n: number }) {
  const span = v.target - v.from;
  const p = span > 0 ? Math.max(0, Math.min(1, (v.have - v.from) / span)) : v.have >= v.target ? 1 : 0;
  const on = Math.round(p * n);
  return (
    <div className="ch-bar" style={{ ["--n" as string]: n }} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={i < on ? "on" : ""} />
      ))}
    </div>
  );
}

function Editor({
  v,
  onDone,
  onSaved,
}: {
  v: ChallengeView;
  onDone: () => void;
  onSaved: (m: string) => void;
}) {
  const refresh = useRefresh();
  const [kind, setKind] = useState<ChallengeKind>(v.challenge.kind);
  const [target, setTarget] = useState(String(v.challenge.target));
  const [exercise, setExercise] = useState(v.challenge.exercise ?? "bench");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = Number(target);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await saveChallengeApi(v.challenge.month, {
        kind,
        target: t,
        exercise: kind === "lift" ? exercise : null,
      });
      refresh();
      onSaved("Goal saved");
      onDone();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Is the Mac awake?");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="ch-edit"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <span className="lbl ch-kicker">{monthName(v.challenge.month)} goal</span>
      <div className="ch-kinds" role="radiogroup" aria-label="Kind of goal">
        {CHALLENGE_KINDS.map((k) => (
          <button
            type="button"
            key={k}
            role="radio"
            aria-checked={k === kind}
            className={`chip${k === kind ? " on" : ""}`}
            onClick={() => setKind(k)}
          >
            {CHALLENGE_INFO[k].label}
          </button>
        ))}
      </div>
      <div className="ch-fields">
        {kind === "lift" && (
          <label>
            <span>Lift</span>
            <select value={exercise} onChange={(e) => setExercise(e.target.value)}>
              {LIFTS.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span>{kind === "lift" ? "Weight (lb)" : `How many ${CHALLENGE_INFO[kind].unit}`}</span>
          <input
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-label="Goal number"
          />
        </label>
        <div className="ch-preview">
          <span>Title</span>
          <b>{t > 0 ? challengeTitle({ kind, target: t, exercise }) : "…"}</b>
        </div>
      </div>
      <p className="ch-from">Counts from {CHALLENGE_INFO[kind].from}.</p>
      <div className="ch-actions">
        <button className="btn primary" disabled={busy || !(t > 0)}>
          Save goal
        </button>
        <button type="button" className="btn" onClick={onDone}>
          Cancel
        </button>
        {err && <span className="err">{err}</span>}
      </div>
    </form>
  );
}

/** The month's goal, under the record. Every word comes from the goal itself. */
export function ChallengeCard({
  v,
  today,
  onSaved,
  slim = false,
}: {
  v: ChallengeView;
  today: string;
  onSaved: (m: string) => void;
  /** Desktop Overview: one line, with the reason, facts and log in a hover card. */
  slim?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const Icon = ICON[v.challenge.kind];
  const month = monthName(v.challenge.month);
  const why = v.challenge.source === "suggested" ? v.challenge.note : `Your goal for ${month}.`;
  const state =
    v.status === "done"
      ? "Done"
      : v.status === "missed"
        ? "Missed"
        : v.status === "ahead"
          ? "Next month"
          : `${v.daysLeft} ${v.daysLeft === 1 ? "day" : "days"} left`;
  // The one fact worth showing on the line; the rest stay in the hover card.
  const lead = facts(v, today).find(([k]) => k === "Still needed") ?? facts(v, today)[0];
  const kicker = `${month} challenge${v.status === "live" ? ` · Day ${v.day} of ${v.days}` : ""}`;
  if (slim)
    return (
      <section className={`challenge slim ${v.status}${editing ? " editing" : ""}`} aria-label={`${month} challenge`}>
        <div className="ch-mark" aria-hidden>
          <Icon className="i" strokeWidth={1.5} />
        </div>
        {editing ? (
          <Editor v={v} onDone={() => setEditing(false)} onSaved={onSaved} />
        ) : (
          <>
            <div className="ch-line" tabIndex={0}>
              <div className="ch-head">
                <span className="lbl ch-kicker">{kicker}</span>
                <div className="ch-title">{v.title}</div>
                {lead && (
                  <span className="ch-sub">
                    {lead[0]} <b>{lead[1]}</b>
                  </span>
                )}
              </div>
              <div className="ch-num">
                {num(v.have)}
                <span>
                  / {num(v.target)} {v.unit}
                </span>
              </div>
              <Bar v={v} n={40} />
              <span className={`lbl ch-state ${v.status}`}>{state}</span>
              <span className="hcard ch-card" aria-hidden>
                <small className="ch-why">{why}</small>
                {facts(v, today).map(([k, val]) => (
                  <span key={k}>
                    {k} <b>{val}</b>
                  </span>
                ))}
                {v.log.length > 0 && (
                  <>
                    <small className="ch-cardlbl">This month</small>
                    {v.log.slice(0, 5).map((l) => (
                      <span key={`${l.date}${l.text}`} className="ch-cardlog">
                        <i>{shortDay(l.date)}</i>
                        <em>{l.text}</em>
                        <b className={l.amount ? "up" : ""}>
                          {l.amount === null ? "" : l.amount > 0 ? `+${num(l.amount)}` : "0"}
                        </b>
                      </span>
                    ))}
                  </>
                )}
              </span>
            </div>
            {v.status !== "missed" && (
              <button className="link ch-change" onClick={() => setEditing(true)}>
                Change goal
              </button>
            )}
          </>
        )}
      </section>
    );
  return (
    <section className={`challenge ${v.status}`} aria-label={`${month} challenge`}>
      <div className="ch-mark" aria-hidden>
        <Icon className="i" strokeWidth={1.5} />
      </div>
      {editing ? (
        <Editor v={v} onDone={() => setEditing(false)} onSaved={onSaved} />
      ) : (
        <div className="ch-main">
          <div className="ch-top">
            <span className="lbl ch-kicker">{kicker}</span>
            {v.status !== "missed" && (
              <button className="link ch-change" onClick={() => setEditing(true)}>
                Change goal
              </button>
            )}
          </div>
          <div className="ch-title">{v.title}</div>
          <div className="ch-why">{why}</div>
          <div className="ch-prow">
            <div className="ch-num">
              {num(v.have)}
              <span>
                / {num(v.target)} {v.unit}
              </span>
            </div>
            <span className={`lbl ch-state ${v.status}`}>{state}</span>
          </div>
          <Bar v={v} n={40} />
          <div className="ch-facts">
            {facts(v, today).map(([k, val]) => (
              <span key={k}>
                {k} <b>{val}</b>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="ch-log">
        <span className="lbl">This month</span>
        {v.log.length ? (
          <ol>
            {v.log.map((l) => (
              <li key={`${l.date}${l.text}`}>
                <span>{shortDay(l.date)}</span>
                <span>{l.text}</span>
                <b className={l.amount ? "up" : ""}>
                  {l.amount === null ? "" : l.amount > 0 ? `+${num(l.amount)}` : "0"}
                </b>
              </li>
            ))}
          </ol>
        ) : (
          <p className="ch-empty">Nothing counted yet. It fills in as you log.</p>
        )}
      </div>
    </section>
  );
}
