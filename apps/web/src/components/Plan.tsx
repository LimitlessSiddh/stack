import { useState } from "react";
import { MessageCircle } from "lucide-react";
import {
  PLAN_RULES,
  RULES,
  addDays,
  planClock,
  planFocus,
  planTop,
  planTotals,
  type PlanItem,
  type PlanTotals,
} from "@stack/core";
import { ApiError, usePlan, useTickBlock } from "../api.js";
import { MONTHS, WEEKDAYS } from "../format.js";
import { dateOf } from "@stack/core";
import { Ico } from "./Ideas.js";
import {
  BlockIcon,
  KIND_ICON,
  KIND_NAME,
  Priority,
  hours,
  inDay,
  minutes,
  planRange,
  tickable,
  usePlanMinute,
} from "./plan-ui.js";

/** "Thursday, Dec 10" */
const planDate = (k: string) => {
  const d = dateOf(k);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/** pixels per minute on the schedule */
const PX = 1;
/** blocks at least this tall show a second line */
const TALL = 56;
/** blocks shorter than this (15-minute breaks) get a compact one-line label */
const SHORT = 22;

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

export function PlanPage({ today, onSaved }: { today: string; onSaved: (msg: string) => void }) {
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const date = day === "today" ? today : addDays(today, 1);
  const { data, error } = usePlan(date);
  const { minute } = usePlanMinute(date);
  const tick = useTick(onSaved);
  const items = data?.items ?? [];
  const plan = data?.plan ?? null;
  const t = planTotals(items);
  const focus = planFocus(items, minute);

  return (
    <div className="plan">
      <aside className="plan-side">
        <div className="plan-h">
          <h1>{planDate(date)}</h1>
          <p className="d2">
            9 AM to 2 AM · {plan ? `${t.doneBlocks} of ${t.blocks} done` : "not planned yet"}
          </p>
        </div>
        <div className="seg sm plan-seg" role="tablist" aria-label="Day">
          <button
            role="tab"
            aria-selected={day === "today"}
            className={day === "today" ? "on" : ""}
            onClick={() => setDay("today")}
          >
            Today
          </button>
          <button
            role="tab"
            aria-selected={day === "tomorrow"}
            className={day === "tomorrow" ? "on" : ""}
            onClick={() => setDay("tomorrow")}
          >
            Tomorrow
          </button>
        </div>
        {error && <p className="err">{(error as Error).message}</p>}
        {plan ? (
          <>
            {planTop(plan.blocks).length > 0 && (
              <section className="plan-sec">
                <h2>Top 3</h2>
                <ul className="top3">
                  {planTop(plan.blocks).map((b) => {
                    const item = items.find((i) => i.id === b.id)!;
                    return (
                      <li key={b.id}>
                        <button
                          className={b.done ? "done" : ""}
                          aria-pressed={b.done}
                          onClick={() => tick(item)}
                        >
                          <Priority n={b.priority} />
                          <span className="tt">{b.title}</span>
                          <span className="when">{planClock(b.start)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            <Pillars t={t} />
            {plan.dump && (
              <section className="plan-sec">
                <h2>What you sent</h2>
                <p className="dump">{plan.dump}</p>
              </section>
            )}
            <p className="plan-note">
              <Ico I={MessageCircle} cls="i s" />
              Text Claude to change it.
            </p>
          </>
        ) : (
          <section className="plan-empty">
            <h2>Nothing planned yet</h2>
            <p>
              Send Claude your list {day === "today" ? "now" : "tonight or tomorrow morning"}. Lunch and
              dinner are already blocked.
            </p>
          </section>
        )}
      </aside>
      <main className="sched-wrap">
        <div className="sched-h">
          <h2>Schedule</h2>
          {plan && (
            <span className="d2">
              {focus.current && date === today && inDay(minute)
                ? `${t.doneBlocks} of ${t.blocks} done · `
                : ""}
              Work {hours(t.workMinutes)}h planned
            </span>
          )}
        </div>
        <Schedule
          items={items}
          minute={date === today ? minute : -Infinity}
          nowId={focus.live ? focus.current : null}
          onTick={tick}
        />
      </main>
    </div>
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
    <section className="plan-sec">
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

/** The day as a timeline, 9 AM to 2 AM. Click a block to tick it off. */
export function Schedule({
  items,
  minute,
  nowId,
  onTick,
}: {
  items: PlanItem[];
  minute: number;
  nowId: PlanItem | null;
  onTick: (b: PlanItem) => void;
}) {
  const y = (m: number) => (m - PLAN_RULES.dayStart) * PX;
  const hoursList: number[] = [];
  for (let m = PLAN_RULES.dayStart; m <= PLAN_RULES.dayEnd; m += 60) hoursList.push(m);
  const showNow = inDay(minute);
  return (
    <div className="sched" style={{ height: (PLAN_RULES.dayEnd - PLAN_RULES.dayStart) * PX + 20 }}>
      {hoursList.map((m) => (
        <div className="hr" key={m} style={{ top: y(m) }}>
          <span>{showNow && Math.abs(m - minute) < 15 ? "" : planClock(m)}</span>
        </div>
      ))}
      {items.map((b) => {
        const h = (b.end - b.start) * PX - 3;
        const tall = h >= TALL;
        const now = nowId === b;
        const cls = [
          "pb",
          `k-${b.kind}`,
          tall ? "tall" : "",
          h < SHORT ? "short" : "",
          b.done ? "is-done" : "",
          now ? "is-now" : "",
        ].join(" ");
        const meta = [
          planRange(b.start, b.end),
          minutes(b.end - b.start),
          KIND_NAME[b.kind] && b.kind !== "meal" ? KIND_NAME[b.kind] : "",
        ]
          .filter(Boolean)
          .join(" · ");
        const body = (
          <>
            <BlockIcon b={b} />
            <span className="body">
              <span className="t1">
                <Priority n={b.priority} />
                <span className="tt">{b.title}</span>
              </span>
              <span className="meta">{tall ? meta : planRange(b.start, b.end)}</span>
            </span>
            {now && (
              <>
                <span className="left">{b.end - minute}m left</span>
                <span
                  className="bar"
                  style={{ width: `${Math.round(((minute - b.start) / (b.end - b.start)) * 100)}%` }}
                />
              </>
            )}
          </>
        );
        const style = { top: y(b.start) + 1, height: h };
        return tickable(b) ? (
          <button
            key={`${b.start}-${b.title}`}
            className={cls}
            style={style}
            aria-pressed={b.done}
            onClick={() => onTick(b)}
          >
            {body}
          </button>
        ) : (
          <div key={`${b.start}-${b.title}`} className={cls} style={style}>
            {body}
          </div>
        );
      })}
      {showNow && (
        <div className="nowline" style={{ top: y(minute) }} aria-hidden>
          <span>{planClock(minute).replace(/ [AP]M$/, "")}</span>
        </div>
      )}
    </div>
  );
}
