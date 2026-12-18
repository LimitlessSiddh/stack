import { useCallback, useState } from "react";
import { MessageSquareText, Timer } from "lucide-react";
import { addDays, dateOf, planFocus } from "@stack/core";
import { usePlan } from "../../api.js";
import { useTick } from "../../components/Plan.js";
import { usePlanMinute } from "../../components/plan-ui.js";
import { MONTHS, WEEKDAYS } from "../../format.js";
import { IconButton, LargeTitle, Segmented } from "../phone-ui.js";
import type { PageProps } from "../PhoneApp.js";
import { Timeline } from "./today/Timeline.js";
import { TimerSheet } from "./today/TimerSheet.js";
import "./today.css";

/** "Wednesday, Dec 16" */
const dayName = (k: string) => {
  const d = dateOf(k);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/** Today's plan as a Calendar day view, with the work timer one tap away. */
export function PhoneToday({ today, onSaved }: PageProps) {
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const [timer, setTimer] = useState(false);
  // stable, so the open sheet keeps focus where it is
  const closeTimer = useCallback(() => setTimer(false), []);
  const date = day === "today" ? today : addDays(today, 1);
  const { data, error } = usePlan(date);
  const { minute } = usePlanMinute(date);
  const tick = useTick(onSaved);
  const items = data?.items ?? [];
  const at = date === today ? minute : -Infinity;
  const focus = planFocus(items, at);

  return (
    <>
      <LargeTitle
        title="Today"
        sub={`${dayName(date)} · 9 AM to 2 AM`}
        actions={<IconButton I={Timer} label="Work timer" big onClick={() => setTimer(true)} />}
      />
      <Segmented
        label="Day"
        value={day}
        onChange={setDay}
        options={[
          { id: "today", name: "Today" },
          { id: "tomorrow", name: "Tomorrow" },
        ]}
      />
      {error ? <p className="mt-msg">{(error as Error).message}</p> : null}
      {data && !data.plan ? (
        <p className="mt-msg">
          <MessageSquareText className="m-i" strokeWidth={1.75} aria-hidden />
          <span>
            <b>Nothing planned yet.</b> Text Claude your list.
          </span>
        </p>
      ) : null}
      {data ? (
        <Timeline
          key={date}
          items={items}
          minute={at}
          nowBlock={focus.live ? focus.current : null}
          onTick={tick}
        />
      ) : (
        <div className="mt-day" aria-busy />
      )}
      <TimerSheet open={timer} onClose={closeTimer} today={today} onSaved={onSaved} />
    </>
  );
}
