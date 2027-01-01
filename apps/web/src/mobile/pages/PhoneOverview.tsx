import { useCallback, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  RULES,
  dateOf,
  fmtHours,
  fmtMinutes,
  hits,
  pillarsOn,
  totals,
  type DayResult,
  type Entry,
  type Pillar,
} from "@stack/core";
import { ChallengeCard } from "../../components/Challenge.js";
import { Loadout } from "../../components/Loadout.js";
import { ApiError, useDay, useDays, useOverview, useRefresh, type DayOut, type Overview } from "../../api.js";
import { gridRange } from "../../components/Calendar.js";
import { useLiveWork } from "../../components/WorkTimer.js";
import { MONTHS, WEEKDAYS, list } from "../../format.js";
import { Ico, IconButton, LargeTitle, Pushed } from "../phone-ui.js";
import type { PageProps } from "../PhoneApp.js";
import { AddSheet } from "./overview/AddSheet.js";
import { DayScreen, Dots } from "./overview/DayScreen.js";
import { PILLAR_ICON } from "../../pillars.js";
import { NAME, dayText, hitCount, hourText, needCount, toGo } from "./overview/day-logic.js";
import { addToDay, type OnWon } from "./overview/useDayEditor.js";
import { WonMoment, type WonInfo } from "./overview/WonMoment.js";
import "./overview.css";

/** Overview: today at a glance, the record, and the month. Tap anything to open its day. */
export function PhoneOverview({ today, onSaved }: PageProps) {
  const { data: o } = useOverview();
  const qc = useQueryClient();
  const refresh = useRefresh();
  const [push, setPush] = useState<{ date: string; focus: Pillar | null } | null>(null);
  const [shown, setShown] = useState<{ date: string; focus: Pillar | null } | null>(null);
  const [adding, setAdding] = useState(false);
  const [won, setWon] = useState<WonInfo | null>(null);
  const { data: todayDay } = useDay(today);
  const live = useLiveWork(today);

  const open = (date: string, focus: Pillar | null = null) => {
    setShown({ date, focus });
    setPush({ date, focus });
  };
  const onWon: OnWon = useCallback(
    (date, entries) => {
      if (date !== today) return onSaved("Day won. Your record is updated.");
      const before = qc.getQueryData<Overview>(["overview"])?.stats ?? null;
      const workoutOff = !!qc.getQueryData<DayOut>(["day", date])?.log?.workoutOff;
      setWon({ date, entries, before, workoutOff });
    },
    [today, onSaved, qc],
  );

  const quickAdd = async (p: Pillar, label: string, amount: number) => {
    try {
      const r = await addToDay(today, p, label, amount);
      if (r.result === "won" && !r.wasWon) onWon(today, r.entries);
      else onSaved(`Added to ${NAME[p].toLowerCase()}`);
      refresh();
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : "Couldn't save. Is the Mac awake?");
      throw e;
    }
  };

  if (!o) return null;
  const lock = new Date(o.locksAt);

  return (
    <div className="mo">
      <LargeTitle
        title="Overview"
        sub={`${dayText(today)} · locks ${hourText(lock)}`}
        actions={<IconButton I={Plus} big label="Log to today" onClick={() => setAdding(true)} />}
      />
      <TodayCard day={todayDay ?? null} today={today} onOpen={(p) => open(today, p)} />
      <RecordRow o={o} />
      <div className="mo-loadout">
        <Loadout shield={o.shield} insurance={o.insurance} today={today} onSaved={onSaved} />
        {o.challenge && <ChallengeCard v={o.challenge} today={today} onSaved={onSaved} />}
      </div>
      <MonthCalendar today={today} start={o.start} onOpen={(d) => open(d)} />

      <AddSheet
        open={adding}
        date={today}
        onClose={() => setAdding(false)}
        pillar={null}
        entries={todayDay?.log?.entries ?? []}
        live={live}
        onAdd={quickAdd}
      />
      <Pushed open={!!push} onBack={() => setPush(null)}>
        {shown && (
          <DayScreen
            key={shown.date}
            date={shown.date}
            today={today}
            focus={shown.focus}
            onBack={() => setPush(null)}
            onWon={onWon}
            onSaved={onSaved}
          />
        )}
      </Pushed>
      {won && <WonMoment won={won} start={o.start} onDone={() => setWon(null)} />}
    </div>
  );
}

/* ---------- today ---------- */

function TodayCard({
  day,
  today,
  onOpen,
}: {
  day: (DayOut & { restLeft: number }) | null;
  today: string;
  onOpen: (p: Pillar) => void;
}) {
  const live = useLiveWork(today);
  const entries: Entry[] = day?.log?.entries ?? [];
  const workoutOff = !!day?.log?.workoutOff;
  const h = hits(entries, workoutOff);
  const t = totals(entries);
  const exOff = workoutOff && t.exMinutes < RULES.exerciseMinutes;
  const rest = day?.log?.rest ?? null;
  const left = toGo(today, t, h, live);
  const n = hitCount(h, today);

  const value = (p: Pillar) => {
    if (p === "ex" && exOff) return "Off today";
    if (h[p])
      return p === "ex"
        ? fmtMinutes(t.exMinutes)
        : p === "ment"
          ? fmtMinutes(t.mentMinutes)
          : p === "work"
            ? fmtHours(t.workHours)
            : gratText(entries);
    if (p === "ex") return t.exMinutes ? `${t.exMinutes} of ${RULES.exerciseMinutes} min` : "Tap to add";
    if (p === "ment") return t.mentMinutes ? `${t.mentMinutes} of ${RULES.mentalMinutes} min` : "Tap to add";
    if (p === "work")
      return t.workHours || live
        ? `${fmtHours(t.workHours + live / 60)} of ${RULES.workHours} h`
        : "Tap to add";
    return "Tap to add";
  };
  const goal = (p: Pillar) =>
    p === "ex" ? RULES.exerciseMinutes : p === "ment" ? RULES.mentalMinutes : RULES.workHours * 60;
  const pct = (p: Pillar) =>
    p === "ex" && exOff
      ? 100
      : p === "grat"
        ? h.grat
          ? 100
          : 0
        : Math.min(
            100,
            ((p === "ex" ? t.exMinutes : p === "ment" ? t.mentMinutes : Math.round(t.workHours * 60)) /
              goal(p)) *
              100,
          );

  return (
    <section className="mo-card mo-today" aria-label="Today">
      <div className="mo-today-h">
        <h2 className="m-h2">Today</h2>
        {rest ? (
          <span className="mo-count">Rest day</span>
        ) : (
          <span className="mo-count m-num">
            <Dots h={h} date={today} />
            {n === needCount(today) ? "Won" : `${n} of ${needCount(today)}`}
          </span>
        )}
      </div>
      {pillarsOn(today).map((p) => {
        const lp = p === "work" ? Math.min(100 - pct(p), (live / goal(p)) * 100) : 0;
        return (
          <button
            key={p}
            className="mo-trow"
            onClick={() => onOpen(p)}
            aria-label={`${NAME[p]}: ${value(p)}`}
          >
            <span className="mo-trow-l">
              <Ico I={PILLAR_ICON[p]} />
              <span className="mo-trow-n">{NAME[p]}</span>
              <span className={`mo-trow-v m-num${h[p] ? " won" : ""}`}>
                {h[p] && <Ico I={Check} size={17} />}
                {value(p)}
              </span>
            </span>
            <span className={`mo-bar${h[p] ? " hit" : ""}`} aria-hidden>
              <i style={{ width: `${pct(p)}%` }} />
              {lp > 0 && <b style={{ width: `${lp}%` }} />}
            </span>
          </button>
        );
      })}
      <p className="mo-today-f">
        {rest ? (
          <>Rest day. Your streak is safe.</>
        ) : left.length ? (
          <>
            <b>{left.length} to go.</b> {cap(list(left))}.
          </>
        ) : (
          <b className="won">Day won. Keep the snowball rolling.</b>
        )}
      </p>
    </section>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const gratText = (entries: Entry[]) => {
  const g = entries.filter((e) => e.pillar === "grat" && e.label.trim());
  return g.length === 1 ? g[0]!.label.trim() : `${g.length} logged`;
};

/* ---------- record ---------- */

function RecordRow({ o }: { o: Overview }) {
  const s = o.stats;
  return (
    <section className="mo-record" aria-label="Your record">
      <div>
        <div className="mo-lbl">Record</div>
        <div className="mo-fig m-num">
          {s.wins}
          <span className="mo-dash">–</span>
          {s.losses}
        </div>
      </div>
      <div>
        <div className="mo-lbl">Streak</div>
        <div className="mo-fig m-num">
          {s.streak}
          <span className="mo-unit">best {s.bestStreak}</span>
        </div>
      </div>
      <div>
        <div className="mo-lbl">Days won</div>
        <div className="mo-fig m-num">
          {s.winRate}
          <span className="mo-pct">%</span>
        </div>
      </div>
    </section>
  );
}

/* ---------- month ---------- */

const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const LABEL: Record<DayResult, string> = {
  won: "won",
  lost: "lost",
  nolog: "nothing logged, lost",
  live: "today, in progress",
  rest: "rest day",
  before: "",
  future: "",
};

function MonthCalendar({
  today,
  start,
  onOpen,
}: {
  today: string;
  start: string;
  onOpen: (d: string) => void;
}) {
  const t = dateOf(today);
  const s = dateOf(start);
  const [month, setMonth] = useState(() => new Date(t.getFullYear(), t.getMonth(), 1));
  const { from, to } = gridRange(month);
  const { data } = useDays(from, to);
  const first = new Date(s.getFullYear(), s.getMonth(), 1);
  const thisMonth = new Date(t.getFullYear(), t.getMonth(), 1);
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  // the cached range can be last month's for a moment; only draw days that belong to this grid
  const days = data && data[0]?.date === from ? data : null;

  return (
    <section className="mo-cal" aria-label="Calendar">
      <div className="mo-cal-h">
        <h2 className="m-h2">
          {MONTHS[month.getMonth()]}
          {month.getFullYear() !== t.getFullYear() && ` ${month.getFullYear()}`}
        </h2>
        <span className="mo-cal-nav">
          <button
            className="m-iconbtn"
            aria-label="Previous month"
            disabled={month <= first}
            onClick={() => shift(-1)}
          >
            <Ico I={ChevronLeft} />
          </button>
          <button
            className="m-iconbtn"
            aria-label="Next month"
            disabled={month >= thisMonth}
            onClick={() => shift(1)}
          >
            <Ico I={ChevronRight} />
          </button>
        </span>
      </div>
      <div className="mo-grid mo-dow" aria-hidden>
        {DOW.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mo-grid">
        {days
          ? days.map((d) => {
              const dt = dateOf(d.date);
              const out = dt.getMonth() !== month.getMonth();
              const n = dt.getDate();
              if (out || d.result === "before" || d.result === "future")
                return (
                  <span
                    key={d.date}
                    className={`mo-day ${out || d.result === "before" ? "off" : "future"} m-num`}
                  >
                    {n}
                  </span>
                );
              const cls = d.result === "nolog" ? "lost" : d.result;
              return (
                <button
                  key={d.date}
                  className={`mo-day ${cls}${d.date === today ? " today" : ""} m-num`}
                  aria-label={`${WEEKDAYS[dt.getDay()]} ${MONTHS[dt.getMonth()]} ${n}, ${LABEL[d.result]}`}
                  onClick={() => onOpen(d.date)}
                >
                  {n}
                </button>
              );
            })
          : Array.from({ length: 35 }, (_, i) => <span key={i} className="mo-day off" />)}
      </div>
    </section>
  );
}
