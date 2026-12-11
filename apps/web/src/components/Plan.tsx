import { useEffect, useRef, useState } from "react";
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
  const [hl, setHl] = useState<PlanItem | null>(null);
  const date = day === "today" ? today : addDays(today, 1);
  const { data, error } = usePlan(date);
  const { minute } = usePlanMinute(date);
  const tick = useTick(onSaved);
  const items = data?.items ?? [];
  const plan = data?.plan ?? null;
  const t = planTotals(items);
  const focus = planFocus(items, minute);
  const at = date === today ? minute : -Infinity;
  const top = plan ? planTop(plan.blocks) : [];

  return (
    <div className="plan">
      <header className="plan-h">
        <div>
          <h1>{planDate(date)}</h1>
          <p className="d2">
            9 AM to 2 AM · {plan ? `${t.doneBlocks} of ${t.blocks} done` : "not planned yet"}
          </p>
        </div>
        <div className="seg sm" role="tablist" aria-label="Day">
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
              <p className="d2">No priorities set. Tell Claude your top 3.</p>
            )}
          </section>
          <Pillars t={t} />
          <section className="plan-cell">
            <h2>What you sent</h2>
            <Dump text={plan.dump} />
          </section>
        </div>
      ) : (
        <section className="plan-empty">
          <h2>Nothing planned yet</h2>
          <p>
            Send Claude your list {day === "today" ? "now" : "tonight or tomorrow morning"}. Lunch and dinner
            are already blocked.
          </p>
        </section>
      )}

      <section className="plan-day" aria-label="Schedule">
        <div className="sched-h">
          <h2>Schedule</h2>
          {plan && (
            <span className="d2">
              {t.blocks} blocks · Work {hours(t.workMinutes)}h planned
            </span>
          )}
        </div>
        <DayTrack items={items} minute={at} hl={hl} onHover={setHl} />
        <BlockGrid
          items={items}
          minute={at}
          nowId={focus.live ? focus.current : null}
          hl={hl}
          onHover={setHl}
          onTick={tick}
        />
      </section>
    </div>
  );
}

/** What Siddh sent, four lines until opened. */
function Dump({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 180;
  return (
    <>
      <p className="dump">
        <span className={open || !long ? "" : "clamp"}>{text || "Nothing yet."}</span>
      </p>
      <p className="plan-note">
        <Ico I={MessageCircle} cls="i s" />
        Text Claude to change it.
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

const SPAN = PLAN_RULES.dayEnd - PLAN_RULES.dayStart;
/** percent across the day, 9 AM = 0, 2 AM = 100 */
const pos = (m: number) => ((m - PLAN_RULES.dayStart) / SPAN) * 100;
/** blocks this long or longer get their title written on the track */
const LABELLED = 60;
const same = (a: PlanItem | null, b: PlanItem) => !!a && a.start === b.start && a.title === b.title;

/** The whole day left to right, 9 AM to 2 AM. Hovering a block lights up its card below. */
export function DayTrack({
  items,
  minute,
  hl,
  onHover,
}: {
  items: PlanItem[];
  minute: number;
  hl: PlanItem | null;
  onHover: (b: PlanItem | null) => void;
}) {
  const ticks: number[] = [];
  for (let m = PLAN_RULES.dayStart; m <= PLAN_RULES.dayEnd; m += 60) ticks.push(m);
  const showNow = inDay(minute);
  return (
    <div className="dtrack" aria-hidden>
      <div className="dt-lane">
        {ticks.map((m) => (
          <i key={m} className="dt-grid" style={{ left: `${pos(m)}%` }} />
        ))}
        {items.map((b) => {
          const now = b.start <= minute && minute < b.end;
          const cls = [
            "dt-b",
            `k-${b.kind}`,
            b.done ? "is-done" : "",
            now ? "is-now" : "",
            same(hl, b) ? "is-hl" : "",
          ].join(" ");
          return (
            <span
              key={`${b.start}-${b.title}`}
              className={cls}
              style={{ left: `${pos(b.start)}%`, width: `calc(${pos(b.end) - pos(b.start)}% - 2px)` }}
              onMouseEnter={() => onHover(b)}
              onMouseLeave={() => onHover(null)}
            >
              {b.end - b.start >= LABELLED ? (
                <span className="tt">{b.title}</span>
              ) : (
                <Priority n={b.priority} />
              )}
            </span>
          );
        })}
        {showNow && (
          <span className="dt-now" style={{ left: `${pos(minute)}%` }}>
            <b>{planClock(minute).replace(/ [AP]M$/, "")}</b>
          </span>
        )}
      </div>
      <div className="dt-ticks">
        {ticks.map((m, i) => (
          <span key={m} className={i % 2 ? "odd" : i % 4 ? "even" : ""} style={{ left: `${pos(m)}%` }}>
            {planClock(m)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Every block in time order, as cards. Click one to tick it off. */
export function BlockGrid({
  items,
  minute,
  nowId,
  hl,
  onHover,
  onTick,
}: {
  items: PlanItem[];
  minute: number;
  nowId: PlanItem | null;
  hl: PlanItem | null;
  onHover: (b: PlanItem | null) => void;
  onTick: (b: PlanItem) => void;
}) {
  // keep the live block in view when the row is wider than the screen
  const row = useRef<HTMLOListElement>(null);
  const nowKey = nowId ? `${nowId.start}-${nowId.title}` : "";
  useEffect(() => {
    const r = row.current;
    r?.classList.toggle("over", r.scrollWidth > r.clientWidth);
    const el = r?.querySelector<HTMLElement>(".bc.is-now");
    // show the block before it too, so you can see what just ended
    const li = (el?.parentElement?.previousElementSibling ?? el?.parentElement) as HTMLElement | undefined;
    if (row.current && li)
      row.current.scrollLeft += li.getBoundingClientRect().left - row.current.getBoundingClientRect().left;
  }, [nowKey]);
  return (
    <ol className="bgrid" ref={row}>
      {items.map((b) => {
        const now = nowId === b;
        const cls = [
          "bc",
          `k-${b.kind}`,
          b.done ? "is-done" : "",
          now ? "is-now" : "",
          same(hl, b) ? "is-hl" : "",
        ].join(" ");
        const kind = KIND_NAME[b.kind] && b.kind !== "meal" ? KIND_NAME[b.kind] : "";
        const body = (
          <>
            <span className="bc-time">
              <span>{planRange(b.start, b.end)}</span>
              <span>{minutes(b.end - b.start)}</span>
            </span>
            <span className="bc-t">
              <Priority n={b.priority} />
              <span className="tt">{b.title}</span>
            </span>
            <span className="bc-k">
              <BlockIcon b={b} />
              {b.done ? "Done" : kind || (b.kind === "meal" ? "Blocked" : "Free")}
              {now && <b className="left">{b.end - minute}m left</b>}
            </span>
            {now && (
              <span
                className="bar"
                style={{ width: `${Math.round(((minute - b.start) / (b.end - b.start)) * 100)}%` }}
              />
            )}
          </>
        );
        const hover = { onMouseEnter: () => onHover(b), onMouseLeave: () => onHover(null) };
        return (
          <li key={`${b.start}-${b.title}`} className={tickable(b) || now ? "" : "lite"}>
            {tickable(b) ? (
              <button className={cls} aria-pressed={b.done} onClick={() => onTick(b)} {...hover}>
                {body}
              </button>
            ) : (
              <div className={cls} {...hover}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
