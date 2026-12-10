import { useEffect, useState } from "react";
import { Activity, Briefcase, Check, Circle, Heart, Moon, Utensils, type LucideIcon } from "lucide-react";
import { PLAN_RULES, planClock, planMinute, type PlanItem } from "@stack/core";

/** Same pillar icons as the day panel. */
export const KIND_ICON: Record<PlanItem["kind"], LucideIcon> = {
  work: Briefcase,
  ex: Activity,
  grat: Heart,
  task: Circle,
  free: Moon,
  meal: Utensils,
};
export const KIND_NAME: Record<PlanItem["kind"], string> = {
  work: "Work",
  ex: "Workout",
  grat: "Gratitude",
  task: "",
  free: "",
  meal: "Blocked",
};

/** Only real to-dos can be ticked off: not meals, not free time. */
export const tickable = (b: PlanItem) => b.kind !== "meal" && b.kind !== "free" && b.id != null;

export const BlockIcon = ({ b, size }: { b: PlanItem; size?: number }) => {
  const I = b.done ? Check : KIND_ICON[b.kind];
  return (
    <I
      className={`i${b.done ? " ok" : ""}`}
      strokeWidth={1.75}
      aria-hidden
      style={size ? { width: size, height: size } : undefined}
    />
  );
};

export const Priority = ({ n }: { n: number | null }) => (n ? <span className="prio">{n}</span> : null);

/** "9:30 AM to 11:30 AM", or "1 to 1:30 PM" when both sides share AM/PM */
export function planRange(s: number, e: number) {
  const pm = (m: number) => Math.floor(m / 60) % 24 >= 12;
  const a = planClock(s);
  return `${pm(s) === pm(e) ? a.replace(/ [AP]M$/, "") : a} to ${planClock(e)}`;
}

export const minutes = (m: number) => {
  if (m < 60) return `${m}m`;
  const h = m / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1).replace(/\.0$/, "")}h`;
};
/** hours with one decimal at most: 5.5, 4, 0 */
export const hours = (m: number) => String(Math.round(m / 6) / 10);

/** The plan minute for `date`, ticking every 20 seconds. */
export function usePlanMinute(date: string) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(t);
  }, []);
  return { minute: planMinute(now, date), now };
}

export const inDay = (m: number) => m >= PLAN_RULES.dayStart && m <= PLAN_RULES.dayEnd;

/** The whole day as one thin bar: done green, now in ink, meals hatched. */
export function DayMap({ items, minute }: { items: PlanItem[]; minute: number }) {
  const span = PLAN_RULES.dayEnd - PLAN_RULES.dayStart;
  const at = (m: number) => ((m - PLAN_RULES.dayStart) / span) * 100;
  return (
    <div className="daymap" aria-hidden>
      <div className="track">
        {items
          .filter((b) => b.kind !== "free")
          .map((b) => (
            <span
              key={`${b.start}-${b.title}`}
              className={
                b.done
                  ? "done"
                  : b.start <= minute && minute < b.end
                    ? "now"
                    : b.kind === "meal"
                      ? "meal"
                      : ""
              }
              style={{ left: `${at(b.start)}%`, width: `calc(${at(b.end) - at(b.start)}% - 2px)` }}
            />
          ))}
        {inDay(minute) && <i className="mark" style={{ left: `${at(minute)}%` }} />}
      </div>
      <div className="ticks">
        {[540, 780, 1185, 1560].map((m) => (
          <span key={m} style={{ left: `${at(m)}%` }}>
            {planClock(m)}
          </span>
        ))}
      </div>
    </div>
  );
}
