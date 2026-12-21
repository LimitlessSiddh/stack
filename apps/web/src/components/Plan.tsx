import { useState } from "react";
import { MessageCircle } from "lucide-react";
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
import { ApiError, usePlan, useThreads, useTickBlock } from "../api.js";
import { MONTHS, WEEKDAYS } from "../format.js";
import { dateOf } from "@stack/core";
import { Ico } from "./Ideas.js";
import { KIND_ICON, Priority, hours, minutes, tickable, usePlanMinute } from "./plan-ui.js";
import { DayNav } from "./schedule/DayNav.js";
import { Schedule } from "./schedule/Schedule.js";
import { threadsNote } from "./schedule/thread-layout.js";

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
  const t = planTotals(items);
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
          <section className="plan-cell">
            <h2>Top 3</h2>
            {top.length > 0 ? (
              <ul className="top3">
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
            ) : (
              <p className="d2">No priorities set. Open a block below to pick your top 3.</p>
            )}
          </section>
          <Pillars t={t} />
          <section className="plan-cell">
            <h2>What you sent</h2>
            <Dump text={plan.dump} over={over} />
          </section>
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

/** What Siddh sent, four lines until opened. */
function Dump({ text, over }: { text: string; over: boolean }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 180;
  return (
    <>
      <p className="dump">
        <span className={open || !long ? "" : "clamp"}>
          {text || (over ? "Nothing sent." : "Nothing yet.")}
        </span>
      </p>
      <p className="plan-note">
        {over ? null : (
          <>
            <Ico I={MessageCircle} cls="i s" />
            Edit it below or text Claude.
          </>
        )}
        {long && (
          <button className="lnk" onClick={() => setOpen(!open)}>
            {open ? "Show less" : "Show all"}
          </button>
        )}
      </p>
    </>
  );
}

function Pillars({ t }: { t: PlanTotals }) {
  const rows = [
    {
      k: "ex" as const,
      name: "Workout",
      plan: t.exMinutes,
      done: t.exDone,
      goal: RULES.exerciseMinutes,
      val: `${minutes(t.exMinutes)} / ${RULES.exerciseMinutes}m`,
    },
    {
      k: "work" as const,
      name: "Work",
      plan: t.workMinutes,
      done: t.workDone,
      goal: RULES.workHours * 60,
      val: `${hours(t.workMinutes)}h / ${RULES.workHours}h`,
    },
    {
      k: "grat" as const,
      name: "Gratitude",
      plan: t.gratBlocks,
      done: t.gratDone,
      goal: RULES.gratitudeCount,
      val: `${t.gratBlocks} / ${RULES.gratitudeCount}`,
    },
  ];
  const missing = rows.filter((r) => r.plan < r.goal).map((r) => r.name.toLowerCase());
  return (
    <section className="plan-cell">
      <h2>Does it win the day?</h2>
      <div className="pcheck">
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
      {t.coversPillars ? (
        <p className="verdict win">
          <i className="pip on" />
          This plan wins the day
        </p>
      ) : (
        <p className="verdict">Missing {missing.join(" and ")}</p>
      )}
      <p className="d2">Green is done. Grey is still planned. Your log decides the day.</p>
    </section>
  );
}
