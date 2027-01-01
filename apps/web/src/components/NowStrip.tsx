import { ArrowRight, Check } from "lucide-react";
import { PILLAR_NAME, planClock, planFocus, planTotals } from "@stack/core";
import { usePlan } from "../api.js";
import { Ico } from "./Ideas.js";
import { useTick } from "./Plan.js";
import {
  DayMap,
  KIND_NAME,
  Priority,
  hours,
  minutes,
  planRange,
  tickable,
  usePlanMinute,
} from "./plan-ui.js";

/**
 * The plan at a glance on the Overview page: what to do now, what's next, and the whole day as one
 * bar. Shows nothing while the plan is loading, so the Overview never jumps.
 */
export function NowStrip({
  today,
  onOpen,
  onSaved,
}: {
  today: string;
  onOpen: () => void;
  onSaved: (msg: string) => void;
}) {
  const { data } = usePlan(today);
  const { minute } = usePlanMinute(today);
  const tick = useTick(onSaved);
  if (!data) return null;
  const open = (
    <button className="btn primary" onClick={onOpen}>
      Open plan
      <Ico I={ArrowRight} cls="i s" />
    </button>
  );
  if (!data.plan)
    return (
      <section className="nowstrip slim" aria-label="Today's plan">
        <p>No plan for today yet. Text Claude your list and it shows up here.</p>
        {open}
      </section>
    );
  const items = data.items;
  const f = planFocus(items, minute);
  const t = planTotals(items, today);
  const c = f.current;
  const n = f.next;
  return (
    <section className="nowstrip" aria-label="Today's plan">
      <div className="ns-now">
        {c ? (
          <>
            <div className="ns-body">
              <span className="ns-l">
                {f.live ? `Now · ${planClock(minute)}` : `Up next · ${planClock(c.start)}`}
              </span>
              <span className="ns-t">
                <Priority n={c.priority} />
                <span className="tt">{c.title}</span>
              </span>
              <span className="ns-prog">
                {f.live && (
                  <span className="track">
                    <i style={{ width: `${f.pct}%` }} />
                  </span>
                )}
                <span className="ns-l">
                  {f.live
                    ? `${minutes(f.minutes)} left · until ${planClock(c.end)}`
                    : `Starts in ${minutes(f.minutes)} · ${planRange(c.start, c.end)}`}
                </span>
              </span>
            </div>
            {tickable(c) && (
              <button className="btn" onClick={() => tick(c)}>
                <Ico I={Check} cls="i s" />
                Done
              </button>
            )}
          </>
        ) : (
          <div className="ns-body">
            <span className="ns-l">Today</span>
            <span className="ns-t">
              <span className="tt">
                {t.doneBlocks === t.blocks ? "Plan done" : "Nothing left on the clock"}
              </span>
            </span>
          </div>
        )}
      </div>
      <div className="ns-next">
        <span className="ns-l">{n ? `Then · ${planClock(n.start)}` : "Then"}</span>
        <span className="tt">{n ? n.title : "Nothing else today"}</span>
        <span className="ns-l">
          {n ? [minutes(n.end - n.start), KIND_NAME[n.kind]].filter(Boolean).join(" · ") : ""}
        </span>
      </div>
      <div className="ns-day">
        <span className="ns-l ns-dayh">
          <span>
            Your day · {t.doneBlocks} of {t.blocks} done
          </span>
          <span>
            {PILLAR_NAME.work} {hours(t.workDone)} of {hours(t.workMinutes)}h
          </span>
        </span>
        <DayMap items={items} minute={minute} />
      </div>
      <div className="ns-go">{open}</div>
    </section>
  );
}
