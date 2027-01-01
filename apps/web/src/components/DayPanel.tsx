import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, Minus, PenLine, Plus, X, type LucideIcon } from "lucide-react";
import {
  PILLAR_NAME as NAME,
  RULES,
  allHit,
  factBullets,
  hits,
  pillarsOn,
  totals,
  type DayLog,
  type DayResult,
  type Entry,
  type Pillar,
  type WorkoutReport as WorkoutReportData,
} from "@stack/core";
import { ApiError, clearRest, fetchDay, saveDay, setRest, useDay, useRefresh, type DayOut } from "../api.js";
import { PILLAR_ICON as ICON, QUICK, SPIRITUAL_HINT } from "../pillars.js";
import { fmtHours, fmtMinutes, list, longDate } from "../format.js";
import { DayIdeas } from "./Ideas.js";
import { WorkoutReport } from "./WorkoutReport.js";
import { WorkTimer, useLiveWork } from "./WorkTimer.js";

const Ico = ({ I, cls = "i" }: { I: LucideIcon; cls?: string }) => (
  <I className={cls} strokeWidth={1.75} aria-hidden />
);

function Head({ date, result, sub }: { date: string; result: DayResult; sub: string }) {
  const lab = {
    won: "Won",
    lost: "Lost",
    nolog: "Lost",
    live: "In progress",
    rest: "Rest day",
    before: "",
    future: "",
  }[result];
  const cls = result === "nolog" ? "lost" : result;
  return (
    <div className="ph">
      <div>
        <h2>{longDate(date)}</h2>
        <div className="d2">{sub}</div>
      </div>
      {lab && (
        <span className={`res ${cls}`}>
          {result === "won" && <Ico I={Check} cls="i s" />}
          {lab}
        </span>
      )}
    </div>
  );
}

/** An entry's name. Long names wrap onto more lines instead of being cut off; Enter never adds a line. */
function EntryName(props: {
  value: string;
  p: string;
  label: string;
  placeholder: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  });
  return (
    <textarea
      ref={ref}
      rows={1}
      value={props.value}
      data-p={props.p}
      aria-label={props.label}
      placeholder={props.placeholder}
      onKeyDown={(ev) => {
        if (ev.key === "Enter") ev.preventDefault();
      }}
      onChange={(ev) => props.onChange(ev.target.value.replace(/\s*\n\s*/g, " "))}
    />
  );
}

export function DayPanel({
  date,
  today,
  onWon,
  onSaved,
}: {
  date: string;
  today: string;
  onWon: (d: string) => void;
  /** a short confirmation, shown as a toast */
  onSaved: (msg: string) => void;
}) {
  const { data, error } = useDay(date);
  const [editing, setEditing] = useState(false);
  if (error) return <p className="err">{(error as Error).message}</p>;
  if (!data || data.date !== date)
    return (
      <div aria-busy>
        <div className="skeleton" style={{ height: 56, marginBottom: 20 }} />
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  if (date === today || editing)
    return (
      <Editor
        key={date}
        day={data}
        restLeft={data.restLeft}
        isToday={date === today}
        onDone={() => setEditing(false)}
        onWon={onWon}
        onSaved={onSaved}
        ideas={<DayIdeas date={date} ideas={data.ideas} onSaved={onSaved} />}
      />
    );
  return (
    <View
      day={data}
      reports={data.reports}
      onEdit={() => setEditing(true)}
      ideas={<DayIdeas date={date} ideas={data.ideas} onSaved={onSaved} />}
    />
  );
}

function Row({ p, title, detail, ok }: { p: Pillar; title: string; detail: string; ok: boolean }) {
  return (
    <div className="pl">
      <div className="pi">
        <Ico I={ICON[p]} />
      </div>
      <div>
        <div className="t">{title}</div>
        <div className="s">{detail || "Nothing logged"}</div>
      </div>
      {ok ? <Ico I={Check} cls="i ok" /> : <Ico I={X} cls="i no" />}
    </div>
  );
}

function View({
  day,
  reports,
  onEdit,
  ideas,
}: {
  day: DayOut;
  reports: WorkoutReportData[];
  onEdit: () => void;
  ideas: ReactNode;
}) {
  const log = day.log;
  const h = hits(log?.entries ?? [], !!log?.workoutOff);
  const t = totals(log?.entries ?? []);
  const bullets =
    log?.summary ?? (log ? factBullets(log) : ["Nothing was logged, so this day counts as a loss."]);
  const exOff = !!log?.workoutOff && t.exMinutes < RULES.exerciseMinutes;
  const total: Record<Pillar, string> = {
    ex: fmtMinutes(t.exMinutes),
    ment: fmtMinutes(t.mentMinutes),
    work: fmtHours(t.workHours),
    grat: String(t.gratCount),
  };
  const by = (p: Pillar) => (log?.entries ?? []).filter((e) => e.pillar === p);
  return (
    <>
      <Head
        date={day.date}
        result={day.result}
        sub={log?.editedAt ? "Locked · edited later" : "Locked at 4 AM the next day"}
      />
      <h3 className="sec">
        <span>Summary</span>
        <span>{log?.summary ? "by Claude" : "Claude writes this at 11:30 PM"}</span>
      </h3>
      <ul className="summary">
        {bullets.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>
      {log && !log.rest && day.result !== "nolog" && (
        <>
          {pillarsOn(day.date).map((p) => (
            <Row
              key={p}
              p={p}
              title={`${NAME[p]} · ${p === "ex" && exOff ? "Off" : total[p]}`}
              detail={[
                ...by(p).map((e) => (p === "grat" ? e.label : `${e.label} ${amountText(e)}`)),
                ...(p === "ex" && exOff ? [`Rest credit, ${log.workoutOff}`] : []),
              ].join(" · ")}
              ok={h[p]}
            />
          ))}
        </>
      )}
      {reports.map((r) => (
        <WorkoutReport key={r.workoutId} r={r} />
      ))}
      {log?.diary && (
        <div className="diary">
          <h3 className="sec">
            <span>Diary</span>
          </h3>
          <p>{log.diary}</p>
        </div>
      )}
      {ideas}
      <div className="actions">
        <button className="btn" onClick={onEdit}>
          <Ico I={PenLine} cls="i s" />
          {day.result === "nolog" ? "Log this day" : "Fix this day"}
        </button>
      </div>
    </>
  );
}

/** An entry's size: hours for financial, minutes for physical and mental. */
const amountText = (e: Entry) => (e.pillar === "work" ? fmtHours(e.amount) : fmtMinutes(e.amount));

const clampWork = (entries: Entry[], i: number, v: number) => {
  const others = entries.reduce((s, e, j) => (e.pillar === "work" && j !== i ? s + e.amount : s), 0);
  return Math.max(0.5, Math.min(RULES.maxWorkHoursPerEntry, RULES.maxWorkHoursPerDay - others, v));
};

function Editor({
  day,
  restLeft,
  isToday,
  onDone,
  onWon,
  onSaved,
  ideas,
}: {
  day: DayOut & { restLeft: number };
  restLeft: number;
  isToday: boolean;
  onDone: () => void;
  onWon: (d: string) => void;
  onSaved: (msg: string) => void;
  ideas: ReactNode;
}) {
  const refresh = useRefresh();
  const [draft, setDraft] = useState<Pick<DayLog, "entries" | "diary">>({
    entries: day.log?.entries ?? [],
    diary: day.log?.diary ?? "",
  });
  const [rest, setRestState] = useState(day.log?.rest ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickRest, setPickRest] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<typeof draft | null>(null);
  const focusLast = useRef<Pillar | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const wasWon = useRef(day.result === "won");

  // cashing in a credit can win the day from outside this panel
  useEffect(() => {
    wasWon.current = day.result === "won";
  }, [day.result]);

  const live = useLiveWork(day.date);
  /** After the timer stops: pull the day back in, since the server just added to Financial. */
  const reload = async (msg: string) => {
    const d = await fetchDay(day.date);
    setDraft({ entries: d.log?.entries ?? [], diary: d.log?.diary ?? "" });
    if (d.result === "won" && !wasWon.current) onWon(day.date);
    wasWon.current = d.result === "won";
    refresh();
    onSaved(msg);
  };
  const flush = async () => {
    const body = pending.current;
    if (!body) return;
    pending.current = null;
    setSaving(true);
    try {
      const r = await saveDay(day.date, body);
      setErr(null);
      if (r.result === "won" && !wasWon.current) onWon(day.date);
      wasWon.current = r.result === "won";
      refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Is the app running?");
    } finally {
      setSaving(false);
    }
  };
  const update = (next: typeof draft, delay = 400) => {
    setDraft(next);
    pending.current = { ...next, entries: next.entries.filter((e) => e.pillar !== "grat" || e.label.trim()) };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  };
  // save anything still waiting when the panel closes
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      void flush();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    if (!focusLast.current) return;
    const ins = panel.current?.querySelectorAll<HTMLTextAreaElement>(
      `textarea[data-p="${focusLast.current}"]`,
    );
    ins?.[ins.length - 1]?.focus();
    focusLast.current = null;
  });

  const entries = draft.entries;
  const workoutOff = !!day.log?.workoutOff;
  const h = hits(entries, workoutOff);
  const t = totals(entries);
  const exOff = workoutOff && t.exMinutes < RULES.exerciseMinutes;
  const won = allHit(h, day.date);
  const needed = pillarsOn(day.date);
  const result: DayResult = rest ? "rest" : won ? "won" : isToday ? "live" : "lost";

  const add = (p: Pillar, label: string, amount: number) => {
    // Tapping a chip that is already logged adds to that row instead of a duplicate.
    const same = label ? entries.findIndex((e) => e.pillar === p && e.label.trim() === label) : -1;
    if (same >= 0) return p === "grat" ? undefined : step(same, p === "work" ? 0.5 : p === "ment" ? 5 : 15);
    if (entries.filter((e) => e.pillar === p).length >= RULES.maxEntriesPerPillar)
      return setErr(`Up to ${RULES.maxEntriesPerPillar} per section.`);
    if (!label) focusLast.current = p;
    if (p === "work") amount = clampWork([...entries, { pillar: p, label, amount }], entries.length, amount);
    update(
      { ...draft, entries: [...entries, { pillar: p, label, amount: p === "grat" ? 0 : amount }] },
      label ? 0 : 400,
    );
  };
  const step = (i: number, by: number) => {
    const e = entries[i]!;
    const v =
      e.pillar === "work"
        ? clampWork(entries, i, e.amount + by)
        : Math.max(RULES.minExerciseMinutes, Math.min(RULES.maxExerciseMinutesPerEntry, e.amount + by));
    update({ ...draft, entries: entries.map((x, j) => (j === i ? { ...x, amount: v } : x)) }, 300);
  };
  const rename = (i: number, label: string) =>
    update(
      {
        ...draft,
        entries: entries.map((x, j) => (j === i ? { ...x, label: label.slice(0, RULES.maxLabelLength) } : x)),
      },
      600,
    );
  const del = (i: number) => update({ ...draft, entries: entries.filter((_, j) => j !== i) }, 0);

  const doRest = async (reason: string | null) => {
    try {
      if (reason) await setRest(day.date, reason);
      else await clearRest(day.date);
      setRestState(reason);
      setPickRest(false);
      setErr(null);
      refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save.");
    }
  };

  const sub = isToday ? "Open until 4 AM tomorrow" : "Fixing a locked day";
  if (rest)
    return (
      <div ref={panel}>
        <Head date={day.date} result="rest" sub={sub} />
        <p className="banner">
          {rest}. Rest days don't count as a win or a loss, and they don't break your streak. {restLeft} left
          this month.
        </p>
        <div className="actions">
          <button className="btn" onClick={() => doRest(null)}>
            Undo rest day
          </button>
          {!isToday && (
            <button className="btn primary" onClick={onDone}>
              Done
            </button>
          )}
        </div>
        {err && <p className="err">{err}</p>}
        {ideas}
      </div>
    );

  const prog: Record<Pillar, string> = {
    ex: exOff
      ? "Off today"
      : h.ex
        ? fmtMinutes(t.exMinutes)
        : `${fmtMinutes(t.exMinutes)} of ${RULES.exerciseMinutes} min`,
    ment: h.ment ? fmtMinutes(t.mentMinutes) : `${fmtMinutes(t.mentMinutes)} of ${RULES.mentalMinutes} min`,
    work: h.work ? fmtHours(t.workHours) : `${fmtHours(t.workHours)} of ${RULES.workHours} h`,
    grat: t.gratCount ? `${t.gratCount} logged` : "None yet",
  };
  const pct: Record<Pillar, number> = {
    ex: exOff ? 1 : t.exMinutes / RULES.exerciseMinutes,
    ment: t.mentMinutes / RULES.mentalMinutes,
    work: t.workHours / RULES.workHours,
    grat: 0,
  };
  // the running timer, drawn after what's logged
  const livePct: Record<Pillar, number> = {
    ex: 0,
    ment: 0,
    work: isToday ? live / 60 / RULES.workHours : 0,
    grat: 0,
  };
  const miss = [
    !h.ex && `${Math.max(0, RULES.exerciseMinutes - t.exMinutes)} min physical`,
    needed.includes("ment") && !h.ment && `${Math.max(0, RULES.mentalMinutes - t.mentMinutes)} min mental`,
    !h.work && `${fmtHours(Math.max(0, RULES.workHours - t.workHours))} financial`,
    !h.grat && "1 spiritual",
  ].filter((x): x is string => !!x);

  return (
    <div ref={panel}>
      <Head date={day.date} result={result} sub={sub} />
      {!isToday && (
        <p className="banner">
          You're fixing a locked day. Your record updates now, the day shows "edited", and Claude rewrites its
          summary tonight.
        </p>
      )}
      {needed.map((p) => (
        <div className="blk" key={p}>
          <div className="blk-h">
            <div className="pi">
              <Ico I={ICON[p]} />
            </div>
            <span className="t">{NAME[p]}</span>
            <span className={`prog${h[p] ? " hit" : ""}`}>
              {h[p] && <Ico I={Check} cls="i s" />}
              {prog[p]}
            </span>
          </div>
          {p !== "grat" && (
            <div className={`goalbar${h[p] ? " hit" : ""}`}>
              <i style={{ width: `${Math.min(100, pct[p] * 100)}%` }} />
              {livePct[p] > 0 && (
                <b style={{ width: `${Math.min(100 - Math.min(100, pct[p] * 100), livePct[p] * 100)}%` }} />
              )}
            </div>
          )}
          {p === "work" && isToday && (
            <WorkTimer
              today={day.date}
              labels={entries.filter((e) => e.pillar === "work").map((e) => e.label)}
              beforeStop={flush}
              afterStop={reload}
            />
          )}
          {entries.some((e) => e.pillar === p) ? (
            <div className="entries">
              {entries.map((e, i) =>
                e.pillar !== p ? null : (
                  <div className={`entry${p === "grat" ? " nostep" : ""}`} key={i}>
                    <EntryName
                      value={e.label}
                      p={p}
                      label={`${NAME[p]} name`}
                      placeholder={p === "grat" ? SPIRITUAL_HINT : "What was it?"}
                      onChange={(v) => rename(i, v)}
                    />
                    {p !== "grat" && (
                      <div className="stepper">
                        <button
                          aria-label="Less"
                          onClick={() => step(i, p === "work" ? -0.5 : p === "ment" ? -5 : -15)}
                        >
                          <Ico I={Minus} cls="i s" />
                        </button>
                        <span>{amountText(e)}</span>
                        <button
                          aria-label="More"
                          onClick={() => step(i, p === "work" ? 0.5 : p === "ment" ? 5 : 15)}
                        >
                          <Ico I={Plus} cls="i s" />
                        </button>
                      </div>
                    )}
                    <button className="del" aria-label="Remove" onClick={() => del(i)}>
                      <Ico I={X} cls="i s" />
                    </button>
                  </div>
                ),
              )}
            </div>
          ) : (
            <p className="empty">
              {p === "ex" && exOff
                ? "A rest credit covers this one. The other wins still count."
                : "Nothing yet. Tap below to add."}
            </p>
          )}
          <div className="adds">
            {QUICK[p].map(([label, amount]) => (
              <button className="chip" key={label} onClick={() => add(p, label, amount)}>
                {label}
              </button>
            ))}
            <button
              className="chip own"
              aria-label={`Add your own ${NAME[p].toLowerCase()}`}
              onClick={() => add(p, "", p === "work" ? 1 : p === "ment" ? 20 : 30)}
            >
              <Ico I={Plus} cls="i s" />
            </button>
          </div>
        </div>
      ))}
      <div className="blk">
        <h3 className="sec">
          <span>Diary</span>
          <span>{saving ? "Saving…" : "Claude turns this into the summary"}</span>
        </h3>
        <textarea
          value={draft.diary}
          maxLength={RULES.maxDiaryLength}
          placeholder="What happened today? Anything goes."
          onChange={(e) => update({ ...draft, diary: e.target.value }, 800)}
        />
      </div>
      {ideas}
      <div className={`status${won ? " won" : ""}`}>
        {won ? (
          <b>Day won. Keep the snowball rolling.</b>
        ) : (
          <span>
            <b>{miss.length} to go:</b> {list(miss)}
          </span>
        )}
        {!isToday && (
          <button className="btn primary" onClick={onDone}>
            Done
          </button>
        )}
      </div>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
      {restLeft > 0 ? (
        pickRest ? (
          <div className="rest-pick">
            <span>Why?</span>
            {["Sick", "Travel", "Family"].map((r) => (
              <button className="chip" key={r} onClick={() => doRest(r)}>
                {r}
              </button>
            ))}
            <button className="chip" onClick={() => setPickRest(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="link" onClick={() => setPickRest(true)}>
            Sick or travelling? Make it a rest day ({restLeft} left this month)
          </button>
        )
      ) : (
        <p className="fine">No rest days left this month.</p>
      )}
      <p className="fine">Saves as you type. Logging after midnight counts for the day before, until 4 AM.</p>
    </div>
  );
}
