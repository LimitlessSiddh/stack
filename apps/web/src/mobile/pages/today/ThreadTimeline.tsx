import { planClock, type DayThread } from "@stack/core";
import { ThreadLane } from "../../../components/schedule/ThreadLane.js";
import { HOUR, hourMarks, y } from "./timelineMath.js";

/** The day's finished threads on the same hours as the plan, full width. Tap one for its times. */
export function ThreadTimeline({
  threads,
  picked,
  onPick,
}: {
  threads: DayThread[];
  picked: string | null;
  onPick: (id: string) => void;
}) {
  if (!threads.length) return null;
  const marks = hourMarks();
  const unknown = threads.filter((t) => t.at === null).length;
  return (
    <section
      className="mt-day mt-threads"
      aria-label="Finished threads"
      // the day, its last label, and the threads with no time under it
      style={{ height: y(marks.at(-1)!) + 20 + (unknown ? 24 + unknown * 44 : 0) }}
    >
      <div className="mt-in">
        {marks.map((m) => (
          <div className="mt-hour" key={m} style={{ top: y(m) }} aria-hidden>
            <span className="m-num">{planClock(m)}</span>
            <i />
          </div>
        ))}
        <ThreadLane threads={threads} hourPx={HOUR} picked={picked} onPick={onPick} />
      </div>
    </section>
  );
}
