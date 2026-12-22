import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { JourneyWeek, OpenItem } from "@stack/core";
import { ApiError, useJourney, useTickJourneyItem } from "../../api.js";
import { LargeTitle, Pushed } from "../phone-ui.js";
import type { PageProps } from "../PhoneApp.js";
import { hrs, journeyTotals, longDay, shortRange } from "./journey/helpers.js";
import { Objective, Pips, Record } from "./journey/parts.js";
import { WeekDetail } from "./journey/WeekDetail.js";
import "./journey.css";

function WeekCard({ w, open }: { w: JourneyWeek; open: () => void }) {
  return (
    <button className="mj-card" onClick={open}>
      <span className="mj-card-h">
        <span className="mj-card-n">Week {w.no}</span>
        <span className="mj-card-d m-num">
          {shortRange(w.week)}
          {w.current ? " · This week" : ""}
        </span>
        <ChevronRight className="m-i s mj-card-go" strokeWidth={1.75} aria-hidden />
      </span>
      <span className={`mj-card-t${w.recap ? "" : " wait"}`}>
        {w.recap?.title ?? (w.current ? "Recap lands after Sunday." : "No recap yet.")}
      </span>
      <span className="mj-card-f">
        <Pips days={w.days} />
        <span className="mj-card-s m-num">
          <b>
            <Record wins={w.effort.wins} losses={w.effort.losses} />
          </b>{" "}
          · {hrs(w.effort.workHours)} of {w.effort.hoursGoal} h
        </span>
      </span>
    </button>
  );
}

export function PhoneJourney({ onSaved }: PageProps) {
  const { data, error } = useJourney();
  const tickItem = useTickJourneyItem();
  const [week, setWeek] = useState<string | null>(null);
  const [pushed, setPushed] = useState(false);
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());

  if (error)
    return (
      <>
        <LargeTitle title="Journey" />
        <p className="mj-empty">{(error as Error).message}</p>
      </>
    );
  if (!data) return <LargeTitle title="Journey" />;

  const weeks = data.weeks;
  const t = journeyTotals(weeks);
  const shown = weeks.find((w) => w.week === week) ?? null;

  const tick = (o: OpenItem) => {
    const id = o.id!;
    setBusy((s) => new Set(s).add(id));
    tickItem(id, !o.done)
      .then(() => onSaved(o.done ? "Back on the list" : "Done. Nice."))
      .catch((e) => onSaved(e instanceof ApiError ? e.message : "Couldn't save. Is the Mac awake?"))
      .finally(() =>
        setBusy((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        }),
      );
  };

  return (
    <>
      <LargeTitle title="Journey" sub={`Since ${longDay(data.start)}`} />
      {weeks.length === 0 ? (
        <p className="mj-empty">Weeks show up here from your first day on.</p>
      ) : (
        <>
          <section className="mj-totals" aria-label="Totals">
            <div>
              <div className="mj-lbl">Record</div>
              <div className="mj-tot m-num">
                <Record wins={t.wins} losses={t.losses} />
              </div>
            </div>
            <div>
              <div className="mj-lbl">Work</div>
              <div className="mj-tot m-num">
                {Math.round(t.hours)}
                <small>h</small>
              </div>
            </div>
            <div>
              <div className="mj-lbl">Shipped</div>
              <div className="mj-tot m-num">{data.shipped}</div>
            </div>
          </section>

          <section className="mj-weeks" aria-label="Weeks">
            {weeks.map((w) => (
              <WeekCard
                key={w.week}
                w={w}
                open={() => {
                  setWeek(w.week);
                  setPushed(true);
                }}
              />
            ))}
          </section>

          <section className="mj-sec" aria-label="Objectives">
            <div className="mj-sec-h">
              <h2 className="m-h2">Objectives</h2>
              <span className="m-num">{data.open.length} open</span>
            </div>
            {data.open.length === 0 ? (
              <p className="mj-hint">Nothing open. Clean slate.</p>
            ) : (
              <ul className="mj-objs">
                {data.open.map((o) => (
                  <Objective key={o.id} o={o} busy={busy.has(o.id!)} tick={tick} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <Pushed open={pushed && !!shown} onBack={() => setPushed(false)}>
        {shown ? (
          <WeekDetail key={shown.week} w={shown} health={data.health} onBack={() => setPushed(false)} busy={busy} tick={tick} />
        ) : null}
      </Pushed>
    </>
  );
}
