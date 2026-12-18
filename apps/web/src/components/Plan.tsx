import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { RULES, addDays, planClock, planTop, planTotals, type PlanItem, type PlanTotals } from "@stack/core";
import { ApiError, usePlan, useTickBlock } from "../api.js";
import { MONTHS, WEEKDAYS } from "../format.js";
import { dateOf } from "@stack/core";
import { Ico } from "./Ideas.js";
import { KIND_ICON, Priority, hours, minutes, tickable, usePlanMinute } from "./plan-ui.js";
import { Schedule } from "./schedule/Schedule.js";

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
              <p className="d2">No priorities set. Open a block below to pick your top 3.</p>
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
            Drag on the schedule to add a block, or send Claude your list{" "}
            {day === "today" ? "now" : "tonight or tomorrow morning"}.
          </p>
        </section>
      )}

      <Schedule
        date={date}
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
        Edit it below or text Claude.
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
