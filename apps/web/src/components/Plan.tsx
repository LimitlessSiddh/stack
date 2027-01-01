import { useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  RULES,
  THREAD_RULES,
  addDays,
  planClock,
  planTop,
  planTotals,
  type PlanItem,
  type PlanTotals,
} from "@stack/core";
import { ApiError, useDay, usePlan, useThreads, useTickBlock } from "../api.js";
import { MONTHS, WEEKDAYS, list } from "../format.js";
import { PILLAR_NAME, dateOf, pillarsOn } from "@stack/core";
import { Ico } from "./Ideas.js";
import { KIND_ICON, Priority, hours, minutes, tickable, usePlanMinute } from "./plan-ui.js";
import { DayNav } from "./schedule/DayNav.js";
import { Schedule } from "./schedule/Schedule.js";
import { threadsNote } from "./schedule/thread-text.js";

/** "Thursday, Dec 10" */
const planDate = (k: string) => {
  const d = dateOf(k);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/** Tick a block, with a plain message if it fails. */
export function useTick(onSaved: (msg: string) => void) {
  const tick = useTickBlock();
  return (b: PlanItem) => {
    if (!tickable(b)) return;
    tick(b.id!, !b.done).catch((e) =>
      onSaved(e instanceof ApiError ? e.message : "Couldn't save. Is the app running?"),
    );
  };
}

export function PlanPage({
  today,
  start,
  onSaved,
}: {
  today: string;
  /** the first day of the record: as far back as the arrows go */
  start: string;
  onSaved: (msg: string) => void;
}) {
  // the day picked by hand; null follows today, even past midnight
  const [picked, setPicked] = useState<string | null>(null);
  const [sentOpen, setSentOpen] = useState(false);
  const [hl, setHl] = useState<PlanItem | null>(null);
  const tomorrow = addDays(today, 1);
  const date = picked ?? today;
  const over = date < today;
  const setDate = (d: string) => setPicked(d === today ? null : d);
  const { data, error } = usePlan(date);
  const { data: read } = useThreads(date);
  const threads = read?.threads ?? [];
  const { minute } = usePlanMinute(date);
  const tick = useTick(onSaved);
  const items = data?.items ?? [];
  const plan = data?.plan ?? null;
  const { data: day } = useDay(date);
  const workoutOff = !!day?.log?.workoutOff;
  const t = planTotals(items, date, workoutOff);
  const at = date === today ? minute : -Infinity;
  const top = plan ? planTop(plan.blocks) : [];

  return (
    <div className="plan">
      <header className="plan-h">
        <div>
          <h1>{planDate(date)}</h1>
          <p className="d2">
            9 AM to 2 AM ·{" "}
            {plan ? `${t.doneBlocks} of ${t.blocks} done` : over ? "nothing was planned" : "not planned yet"}
            {plan ? (
              <>
                {" · "}
                <Verdict t={t} date={date} workoutOff={workoutOff} />
              </>
            ) : null}
            {plan?.dump ? (
              <button
                className="plan-sent"
                aria-expanded={sentOpen}
                aria-controls="plan-sent"
                onClick={() => setSentOpen(!sentOpen)}
              >
                What you sent
                <Ico I={ChevronDown} cls="i s" />
              </button>
            ) : null}
          </p>
        </div>
        <DayNav className="day-nav" date={date} today={today} start={start} onChange={setDate}>
          <div className="seg sm" role="tablist" aria-label="Day">
            <button
              role="tab"
              aria-selected={date === today}
              className={date === today ? "on" : ""}
              onClick={() => setDate(today)}
            >
              Today
            </button>
            <button
              role="tab"
              aria-selected={date === tomorrow}
              className={date === tomorrow ? "on" : ""}
              onClick={() => setDate(tomorrow)}
            >
              Tomorrow
            </button>
          </div>
        </DayNav>
      </header>
      {error && <p className="err">{(error as Error).message}</p>}

      {plan ? (
        <div className="plan-band">
          {top.length > 0 ? (
            <ul className="top3" aria-label="Top 3">
              {top.map((b) => {
                const item = items.find((i) => i.id === b.id)!;
                return (
                  <li key={b.id}>
                    <button
                      className={b.done ? "done" : ""}
                      aria-pressed={b.done}
                      onClick={() => tick(item)}
                      onMouseEnter={() => setHl(item)}
                      onMouseLeave={() => setHl(null)}
                    >
                      <Priority n={b.priority} />
                      <span className="tt">{b.title}</span>
                      <span className="when">{planClock(b.start)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : over ? null : (
            <p className="d2">No priorities set. Open a block below to pick your top 3.</p>
          )}
          <Pillars t={t} date={date} workoutOff={workoutOff} />
          {sentOpen && plan.dump ? (
            <p className="dump" id="plan-sent">
              {plan.dump}
            </p>
          ) : null}
        </div>
      ) : over ? null : (
        <section className="plan-empty">
          <h2>Nothing planned yet</h2>
          <p>
            Drag on the schedule to add a block, or send Claude your list{" "}
            {date === today ? "now" : "tonight or tomorrow morning"}.
          </p>
        </section>
      )}

      <Schedule
        date={date}
        locked={over}
        threads={threads}
        threadsNote={
          read && !threads.length ? threadsNote(date, today, read.readAt, THREAD_RULES.readAt) : null
        }
        plan={plan}
        items={items}
        minute={at}
        blockCount={t.blocks}
        workMinutes={t.workMinutes}
        hl={hl}
        onTick={tick}
        onSaved={onSaved}
      />
    </div>
  );
}

/** Whether the plan covers every win the day needs. The log still decides the day. */
function Verdict({ t, date, workoutOff }: { t: PlanTotals; date: string; workoutOff: boolean }) {
  if (t.coversPillars) return <span className="verdict win">This plan wins the day</span>;
  const short = {
    ex: !workoutOff && t.exMinutes < RULES.exerciseMinutes,
    ment: t.mentMinutes < RULES.mentalMinutes,
    work: t.workMinutes < RULES.workHours * 60,
    grat: t.gratBlocks < RULES.gratitudeCount,
  };
  const miss = pillarsOn(date)
    .filter((k) => short[k])
    .map((k) => PILLAR_NAME[k].toLowerCase());
  return <span className="verdict">Missing {list(miss)}</span>;
}

/** Green is done, grey is still planned. */
function Pillars({ t, date, workoutOff }: { t: PlanTotals; date: string; workoutOff: boolean }) {
  const rows = [
    {
      k: "ex" as const,
      name: PILLAR_NAME.ex,
      plan: t.exMinutes,
      done: t.exDone,
      goal: RULES.exerciseMinutes,
      val: workoutOff && !t.exMinutes ? "Off" : `${minutes(t.exMinutes)} / ${RULES.exerciseMinutes}m`,
    },
    {
      k: "ment" as const,
      name: PILLAR_NAME.ment,
      plan: t.mentMinutes,
      done: t.mentDone,
      goal: RULES.mentalMinutes,
      val: `${minutes(t.mentMinutes)} / ${RULES.mentalMinutes}m`,
    },
    {
      k: "work" as const,
      name: PILLAR_NAME.work,
      plan: t.workMinutes,
      done: t.workDone,
      goal: RULES.workHours * 60,
      val: `${hours(t.workMinutes)}h / ${RULES.workHours}h`,
    },
    {
      k: "grat" as const,
      name: PILLAR_NAME.grat,
      plan: t.gratBlocks,
      done: t.gratDone,
      goal: RULES.gratitudeCount,
      val: `${t.gratBlocks} / ${RULES.gratitudeCount}`,
    },
  ].filter((r) => pillarsOn(date).includes(r.k));
  return (
    <div className="pcheck" role="group" aria-label="Does it win the day?">
      {rows.map((r) => {
        const full = Math.max(r.plan, r.goal) || 1;
        return (
          <div className="pc-row" key={r.k}>
            <Ico I={KIND_ICON[r.k]} />
            <span>{r.name}</span>
            <span className="pbar">
              <i className="d" style={{ width: `${(r.done / full) * 100}%` }} />
              <i
                className="p"
                style={{ left: `${(r.done / full) * 100}%`, width: `${((r.plan - r.done) / full) * 100}%` }}
              />
            </span>
            <span className="v">{r.val}</span>
          </div>
        );
      })}
    </div>
  );
}
