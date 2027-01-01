import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Lightbulb, Lock, Minus, PenLine, Plus, Square, Star, Trash2, X } from "lucide-react";
import {
  IDEA_RULES,
  RULES,
  factBullets,
  fmtHours,
  fmtMinutes,
  hits,
  locksAt,
  pillarsOn,
  sortIdeas,
  totals,
  type DayResult,
  type Entry,
  type Idea,
  type Pillar,
  type WorkoutReport as Report,
} from "@stack/core";
import { useDay, useRefreshIdeas, useTimer, type DayOut } from "../../../api.js";
import { MONTHS, WEEKDAYS, list, shortDate } from "../../../format.js";
import { saveIdea } from "../../../components/Ideas.js";
import { WorkoutReport } from "../../../components/WorkoutReport.js";
import { clock, useLiveWork, useNow } from "../../../components/WorkTimer.js";
import { BigButton, Ico, NavBar, Sheet } from "../../phone-ui.js";
import { AddSheet } from "./AddSheet.js";
import { PILLAR_ICON, SPIRITUAL_HINT } from "../../../pillars.js";
import { NAME, QUICK, atMin, hitCount, hourText, missing, needCount, toGo, wonText } from "./day-logic.js";
import { useDayEditor, type DayEditor, type OnWon } from "./useDayEditor.js";

/** One dot per win the day needs: green when it's in; on a finished day, red for a missed one. */
export function Dots({ h, date, done }: { h: Record<Pillar, boolean>; date: string; done?: boolean }) {
  return (
    <span className="mo-dots" aria-hidden>
      {pillarsOn(date).map((p) => (
        <i key={p} className={h[p] ? "on" : done ? "no" : ""} />
      ))}
    </span>
  );
}

const STATUS: Record<DayResult, string> = {
  won: "Won",
  lost: "Lost",
  nolog: "Lost",
  live: "In progress",
  rest: "Rest day",
  before: "",
  future: "",
};

function Pill({ result }: { result: DayResult }) {
  if (!STATUS[result]) return null;
  const cls = result === "won" ? " won" : result === "lost" || result === "nolog" ? " lost" : "";
  return (
    <span className={`mo-pill${cls}`}>
      {result === "won" && <Ico I={Check} size={14} />}
      {STATUS[result]}
    </span>
  );
}

/** The full log for one day, pushed over the Overview. */
export function DayScreen({
  date,
  today,
  focus,
  onBack,
  onWon,
  onSaved,
}: {
  date: string;
  today: string;
  /** scroll to this pillar first */
  focus: Pillar | null;
  onBack: () => void;
  onWon: OnWon;
  onSaved: (msg: string) => void;
}) {
  const { data, error, isFetching } = useDay(date);
  // start from a fresh copy of the day, then keep the draft while editing
  const [ready, setReady] = useState(false);
  if (!ready && data && data.date === date && !isFetching) setReady(true);
  const [editing, setEditing] = useState(false);
  const isToday = date === today;
  const edit = isToday || editing;

  useEffect(() => {
    if (!ready || !focus) return;
    document.getElementById(`mo-p-${focus}`)?.scrollIntoView({ block: "start" });
  }, [ready, focus]);

  const bar = (trailing: ReactNode) => (
    <NavBar back="Overview" onBack={onBack} title={shortDate(date)} trailing={trailing} />
  );

  if (error)
    return (
      <>
        {bar(null)}
        <p className="mo-fine">{(error as Error).message}</p>
      </>
    );
  if (!ready || !data)
    return (
      <>
        {bar(null)}
        <div className="mo-skel" style={{ height: 36, marginTop: 8 }} />
        <div className="mo-skel" style={{ height: 220, marginTop: 16 }} />
      </>
    );
  if (edit)
    return (
      <Editor
        key={`${date}-${editing}`}
        day={data}
        isToday={isToday}
        restLeft={data.restLeft}
        ideas={data.ideas}
        reports={data.reports}
        bar={bar}
        onDone={() => setEditing(false)}
        onWon={onWon}
        onSaved={onSaved}
      />
    );
  return (
    <>
      {bar(
        <span className="mo-lockico" aria-label="Locked" role="img">
          <Ico I={Lock} size={17} />
        </span>,
      )}
      <Locked day={data} reports={data.reports} onEdit={() => setEditing(true)} />
      <DayIdeas date={date} ideas={data.ideas} onSaved={onSaved} />
    </>
  );
}

/* ---------- a locked day ---------- */

const fmtAmount = (e: Entry) =>
  e.pillar === "work" ? fmtHours(e.amount) : e.pillar === "grat" ? "" : fmtMinutes(e.amount);

function Locked({ day, reports, onEdit }: { day: DayOut; reports: Report[]; onEdit: () => void }) {
  const log = day.log;
  const entries = log?.entries ?? [];
  const h = hits(entries, !!log?.workoutOff);
  const t = totals(entries);
  const exOff = !!log?.workoutOff && t.exMinutes < RULES.exerciseMinutes;
  const lock = locksAt(day.date);
  const edited = log?.editedAt ? new Date(log.editedAt) : null;
  const big = day.result === "won" ? "Won" : day.result === "rest" ? "Rest day" : "Lost";
  const bullets =
    log?.summary ?? (log ? factBullets(log) : ["Nothing was logged, so this day counts as a loss."]);
  const showPillars = !!log && !log.rest && day.result !== "nolog";
  const date = day.date;
  const miss = missing(date, t, h);

  return (
    <div className="mo-locked">
      <div className={`mo-verdict ${day.result === "won" ? "won" : day.result === "rest" ? "rest" : "lost"}`}>
        {big}
      </div>
      <p className="mo-lockline">
        <Ico I={Lock} size={14} />
        Locked {WEEKDAYS[lock.getDay()]!.slice(0, 3)} {hourText(lock)}
        {edited && ` · edited ${MONTHS[edited.getMonth()]!.slice(0, 3)} ${edited.getDate()}`}
      </p>
      {showPillars && (
        <>
          <div className="mo-missline">
            <p>
              {day.result === "won" ? (
                <b>{wonText(date, exOff)}</b>
              ) : (
                <>
                  <b>Missing:</b> {list(miss)}
                </>
              )}
            </p>
            <span className="mo-count m-num">
              <Dots h={h} date={date} done />
              {hitCount(h, date)} of {needCount(date)}
            </span>
          </div>
          <section className="mo-card mo-lockcard" aria-label="Daily wins">
            {pillarsOn(date).map((p) => {
              const mine = entries.filter((e) => e.pillar === p && (p !== "grat" || e.label.trim()));
              const val = h[p]
                ? p === "ex"
                  ? exOff
                    ? "Off"
                    : fmtMinutes(t.exMinutes)
                  : p === "ment"
                    ? fmtMinutes(t.mentMinutes)
                    : p === "work"
                      ? fmtHours(t.workHours)
                      : "Done"
                : p === "ex"
                  ? `${t.exMinutes} of ${RULES.exerciseMinutes} min`
                  : p === "ment"
                    ? `${t.mentMinutes} of ${RULES.mentalMinutes} min`
                    : p === "work"
                      ? `${fmtHours(t.workHours)} of ${RULES.workHours} h`
                      : "None";
              return (
                <div className="mo-lp" key={p}>
                  <div className="mo-lp-h">
                    <Ico I={PILLAR_ICON[p]} />
                    <span className="mo-lp-n">{NAME[p]}</span>
                    <span className={`mo-lp-v m-num ${h[p] ? "won" : "lost"}`}>
                      {h[p] && <Ico I={Check} size={17} />}
                      {val}
                    </span>
                  </div>
                  <ul className="mo-lp-list">
                    {mine.length ? (
                      mine.map((e, i) => (
                        <li key={i}>
                          <span>{e.label || NAME[p]}</span>
                          <span className="m-num">{fmtAmount(e)}</span>
                        </li>
                      ))
                    ) : (
                      <li>
                        <span>
                          {p === "ex" && exOff ? `Rest credit, ${log.workoutOff}` : "Nothing logged"}
                        </span>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </section>
        </>
      )}
      <Summary bullets={bullets} byClaude={!!log?.summary} />
      {reports.length > 0 && (
        <div className="mo-reports">
          {reports.map((r) => (
            <WorkoutReport key={r.workoutId} r={r} />
          ))}
        </div>
      )}
      {log?.diary && (
        <section className="mo-sec" aria-label="Diary">
          <h2 className="m-h2">Diary</h2>
          <p className="mo-diarytext">{log.diary}</p>
        </section>
      )}
      <section className="mo-fix">
        <BigButton quiet onClick={onEdit}>
          <Ico I={PenLine} size={17} />
          {day.result === "nolog" ? "Log this day" : "Fix this day"}
        </BigButton>
        <p className="mo-fine c">Unlocks it to edit. The day is marked as edited.</p>
      </section>
    </div>
  );
}

function Summary({ bullets, byClaude }: { bullets: string[]; byClaude: boolean }) {
  return (
    <section className="mo-sec" aria-label="Summary">
      <div className="mo-sec-h">
        <h2 className="m-h2">Summary</h2>
        <span>{byClaude ? "Claude, nightly" : "Claude writes this at 11:30 PM"}</span>
      </div>
      <ul className="mo-bullets">
        {bullets.map((b, i) => (
          <li key={i}>
            <i aria-hidden />
            <span>{b}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- today, or a day being fixed ---------- */

function Editor({
  day,
  isToday,
  restLeft,
  ideas,
  reports,
  bar,
  onDone,
  onWon,
  onSaved,
}: {
  day: DayOut;
  isToday: boolean;
  restLeft: number;
  ideas: Idea[];
  reports: Report[];
  bar: (trailing: ReactNode) => ReactNode;
  onDone: () => void;
  onWon: OnWon;
  onSaved: (msg: string) => void;
}) {
  const ed = useDayEditor({ day, isToday, onWon, onSaved });
  const live = useLiveWork(day.date);
  const [sheet, setSheet] = useState<{ p: Pillar; label?: string } | null>(null);
  const [lastSheet, setLastSheet] = useState<{ p: Pillar; label?: string }>({ p: "work" });
  const [restOpen, setRestOpen] = useState(false);
  const openSheet = (p: Pillar, label?: string) => {
    setLastSheet({ p, label });
    setSheet({ p, label });
  };

  const entries = ed.entries;
  const h = hits(entries, ed.workoutOff);
  const t = totals(entries);
  const date = day.date;
  const left = toGo(date, t, h, isToday ? live : 0);

  if (ed.rest)
    return (
      <>
        {bar(<Pill result="rest" />)}
        <div className="mo-verdict rest">Rest day</div>
        <p className="mo-resttext">
          {ed.rest}. Rest days don't count as a win or a loss, and they don't break your streak. {restLeft}{" "}
          left this month.
        </p>
        <div className="mo-stack">
          <BigButton quiet onClick={() => void ed.doRest(null)}>
            Undo rest day
          </BigButton>
          {!isToday && <BigButton onClick={onDone}>Done</BigButton>}
        </div>
        {ed.err && (
          <p className="mo-err" role="alert">
            {ed.err}
          </p>
        )}
        <DayIdeas date={day.date} ideas={ideas} onSaved={onSaved} />
      </>
    );

  return (
    <>
      {bar(<Pill result={ed.result} />)}
      <div className="mo-statusline">
        <span className="mo-count m-num">
          <Dots h={h} date={date} />
          <span>
            <b>
              {hitCount(h, date)} of {needCount(date)}
            </b>
            {left.length ? ` · ${left.length} to go` : " · won"}
          </span>
        </span>
        <span>{isToday ? `Locks ${hourText(locksAt(day.date))}` : "Fixing a locked day"}</span>
      </div>
      {!isToday && (
        <p className="mo-banner">
          Your record updates now, the day shows "edited", and Claude rewrites its summary tonight.
        </p>
      )}
      {pillarsOn(date).map((p) => (
        <PillarBlock
          key={p}
          p={p}
          ed={ed}
          isToday={isToday}
          live={p === "work" && isToday ? live : 0}
          onAdd={(label) => openSheet(p, label)}
        />
      ))}

      <section className="mo-sec mo-diary" aria-label="Diary">
        <div className="mo-sec-h">
          <h2 className="m-h2">Diary</h2>
          <span>{ed.saving ? "Saving…" : ""}</span>
        </div>
        <textarea
          aria-label="Diary"
          value={ed.draft.diary}
          maxLength={RULES.maxDiaryLength}
          placeholder="What happened today? Anything goes."
          onChange={(e) => ed.setDiary(e.target.value)}
        />
        <p className="mo-fine">Claude turns this into tonight's summary.</p>
      </section>

      {day.log?.summary && <Summary bullets={day.log.summary} byClaude />}
      {reports.length > 0 && (
        <div className="mo-reports">
          {reports.map((r) => (
            <WorkoutReport key={r.workoutId} r={r} />
          ))}
        </div>
      )}

      <DayIdeas date={day.date} ideas={ideas} onSaved={onSaved} />

      {ed.err && (
        <p className="mo-err" role="alert">
          {ed.err}
        </p>
      )}

      {!isToday && (
        <div className="mo-stack">
          <BigButton onClick={onDone}>Done</BigButton>
        </div>
      )}

      {restLeft > 0 ? (
        <button className="mo-restlink" onClick={() => setRestOpen(true)}>
          Sick or travelling? Make it a rest day <span className="m-num">({restLeft} left)</span>
        </button>
      ) : (
        <p className="mo-fine">No rest days left this month.</p>
      )}
      <p className="mo-fine">Saves as you go. After midnight still counts for the day before, until 4 AM.</p>

      <InApp>
        <AddSheet
          open={!!sheet}
          date={date}
          onClose={() => setSheet(null)}
          pillar={(sheet ?? lastSheet).p}
          label={(sheet ?? lastSheet).label}
          entries={entries}
          live={isToday ? live : 0}
          onAdd={(p, label, amount) => ed.add(p, label, amount)}
        />
        <Sheet open={restOpen} onClose={() => setRestOpen(false)} title="Rest day">
          <p className="mo-resttext">
            Rest days don't count as a win or a loss, and they don't break your streak. {restLeft} left this
            month.
          </p>
          <div className="mo-stack">
            {["Sick", "Travel", "Family"].map((r) => (
              <BigButton
                key={r}
                quiet
                onClick={() => {
                  setRestOpen(false);
                  void ed.doRest(r);
                }}
              >
                {r}
              </BigButton>
            ))}
          </div>
        </Sheet>
      </InApp>
    </>
  );
}

/**
 * Sheets opened from the pushed screen go to the app root: the pushed screen is its own layer,
 * under the tab bar and the live strip.
 */
function InApp({ children }: { children: ReactNode }) {
  const root = document.querySelector(".m-app");
  return root ? createPortal(<div className="mo">{children}</div>, root) : <>{children}</>;
}

function PillarBlock({
  p,
  ed,
  isToday,
  live,
  onAdd,
}: {
  p: Pillar;
  ed: DayEditor;
  isToday: boolean;
  live: number;
  onAdd: (label?: string) => void;
}) {
  const entries = ed.entries;
  const h = hits(entries, ed.workoutOff);
  const t = totals(entries);
  const goal = p === "ex" ? RULES.exerciseMinutes : p === "ment" ? RULES.mentalMinutes : RULES.workHours * 60;
  const done = p === "ex" ? t.exMinutes : p === "ment" ? t.mentMinutes : Math.round(t.workHours * 60);
  const off = p === "ex" && ed.workoutOff && t.exMinutes < RULES.exerciseMinutes;
  const pct = off ? 100 : p === "grat" ? (h.grat ? 100 : 0) : Math.min(100, (done / goal) * 100);
  const livePct = Math.min(100 - pct, (live / goal) * 100);
  const rows = entries.map((e, i) => ({ e, i })).filter(({ e }) => e.pillar === p);
  const timerRow = p === "work" && isToday ? <TimerRow ed={ed} /> : null;

  return (
    <section className="mo-pillar" id={`mo-p-${p}`} aria-label={NAME[p]}>
      <div className="mo-ph">
        <Ico I={PILLAR_ICON[p]} />
        <h2 className="m-h2">{NAME[p]}</h2>
        {h[p] ? (
          <span className="mo-hit m-num">
            <Ico I={Check} size={17} />
            {p === "ex"
              ? off
                ? "Off today"
                : fmtMinutes(t.exMinutes)
              : p === "ment"
                ? fmtMinutes(t.mentMinutes)
                : p === "work"
                  ? fmtHours(t.workHours)
                  : `${t.gratCount} logged`}
          </span>
        ) : (
          <span className="mo-prog m-num">
            {p === "grat" ? (
              "None yet"
            ) : (
              <>
                <b>{p === "work" ? fmtHours(t.workHours + live / 60) : fmtMinutes(done)}</b> of{" "}
                {p === "work" ? `${RULES.workHours} h` : `${goal} min`}
              </>
            )}
          </span>
        )}
        <button className="m-iconbtn mo-plus" aria-label={`Add to ${NAME[p]}`} onClick={() => onAdd()}>
          <Ico I={Plus} />
        </button>
      </div>
      <div className={`mo-bar${h[p] ? " hit" : ""}`} aria-hidden>
        <i style={{ width: `${pct}%` }} />
        {livePct > 0 && <b style={{ width: `${livePct}%` }} />}
      </div>
      {(rows.length > 0 || timerRow) && (
        <div className="mo-card mo-rows">
          {timerRow}
          {rows.map(({ e, i }) => (
            <EntryRow key={i} e={e} i={i} ed={ed} />
          ))}
        </div>
      )}
      <div className="m-chips mo-chips">
        {QUICK[p].map(([label, amount]) => (
          <button
            key={label}
            className="m-chip"
            onClick={() => (p === "work" ? onAdd(label) : ed.add(p, label, amount))}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

function EntryRow({ e, i, ed }: { e: Entry; i: number; ed: DayEditor }) {
  const name = e.label || NAME[e.pillar];
  return (
    <div className="mo-row">
      <input
        className="mo-name"
        value={e.label}
        aria-label={`${NAME[e.pillar]} name`}
        placeholder={e.pillar === "grat" ? SPIRITUAL_HINT : "What was it?"}
        maxLength={RULES.maxLabelLength}
        enterKeyHint="done"
        onChange={(ev) => ed.rename(i, ev.target.value)}
        onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
      />
      {e.pillar === "grat" ? (
        <button className="mo-step" aria-label={`Remove ${name}`} onClick={() => ed.del(i)}>
          <Ico I={X} size={17} />
        </button>
      ) : (
        <span className="mo-stepper">
          <button
            className="mo-step"
            aria-label={atMin(e) ? `Remove ${name}` : `Less ${name}`}
            onClick={() => ed.step(i, e.pillar === "work" ? -0.5 : e.pillar === "ment" ? -5 : -15)}
          >
            <Ico I={atMin(e) ? Trash2 : Minus} size={17} />
          </button>
          <span className="mo-stepv m-num">{fmtAmount(e)}</span>
          <button
            className="mo-step"
            aria-label={`More ${name}`}
            onClick={() => ed.step(i, e.pillar === "work" ? 0.5 : e.pillar === "ment" ? 5 : 15)}
          >
            <Ico I={Plus} size={17} />
          </button>
        </span>
      )}
    </div>
  );
}

/** The running work timer, first in Work. Stop puts the time on the day. */
function TimerRow({ ed }: { ed: DayEditor }) {
  const { data } = useTimer();
  const t = data?.timer ?? null;
  const now = useNow(!!t);
  if (!t) return null;
  return (
    <div className="mo-row mo-timer" role="timer" aria-label={`${t.label} timer`}>
      <i className="mo-tdot" aria-hidden />
      <span className="mo-tname">
        <span>{t.label}</span>
        <small>Timing</small>
      </span>
      <span className="mo-tclock m-num">{clock(t, now)}</span>
      <button
        className="mo-step ink"
        aria-label="Stop and log"
        disabled={ed.stopping}
        onClick={() => void ed.stopTiming()}
      >
        <Square
          className="m-i"
          strokeWidth={1.75}
          fill="currentColor"
          style={{ width: 14, height: 14 }}
          aria-hidden
        />
      </button>
    </div>
  );
}

/* ---------- ideas saved to the day ---------- */

function DayIdeas({ date, ideas, onSaved }: { date: string; ideas: Idea[]; onSaved: (m: string) => void }) {
  const refresh = useRefreshIdeas();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = sortIdeas(ideas);
  const submit = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    const problem = await saveIdea(date, text, "random");
    setBusy(false);
    setErr(problem);
    if (problem) return;
    setText("");
    onSaved("Saved to this day");
    refresh();
  };
  return (
    <section className="mo-sec" aria-label="Ideas">
      <div className="mo-sec-h">
        <h2 className="m-h2">Ideas</h2>
        <span>{mine.length ? `${mine.length} saved` : ""}</span>
      </div>
      {mine.length > 0 && (
        <ul className="mo-card mo-ideas">
          {mine.map((i) => (
            <li key={i.id} className={i.used ? "used" : ""}>
              <Ico I={i.pinned ? Star : Lightbulb} size={17} />
              <span>{i.text}</span>
            </li>
          ))}
        </ul>
      )}
      <label className="mo-field mo-ideaadd">
        <Ico I={Lightbulb} size={17} />
        <input
          value={text}
          maxLength={IDEA_RULES.maxLength}
          placeholder="Save an idea to this day"
          aria-label="Save an idea to this day"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void submit()}
        />
        {text.trim() && (
          <button className="mo-clear" aria-label="Save idea" disabled={busy} onClick={() => void submit()}>
            <Ico I={Plus} />
          </button>
        )}
      </label>
      {err && (
        <p className="mo-err" role="alert">
          {err}
        </p>
      )}
    </section>
  );
}
