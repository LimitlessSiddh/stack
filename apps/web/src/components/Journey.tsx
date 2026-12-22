import { useState } from "react";
import { ArrowRight, Check, Moon } from "lucide-react";
import { weekRange, type DayResult, type JourneyWeek, type OpenItem } from "@stack/core";
import { ApiError, useJourney, useTickJourneyItem } from "../api.js";
import { Ico } from "./Ideas.js";
import { JourneyBelow, useDemoLayout } from "./JourneyLayouts.js";

/** 33.5 → "33.5h" */
const hrs = (h: number) => `${Math.round(h * 10) / 10}h`;

const PIP: Partial<Record<DayResult, string>> = { won: "w", lost: "l", nolog: "l", rest: "r" };
/** Monday first: weeks run Monday to Sunday */
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PIP_NAME: Partial<Record<DayResult, string>> = {
  won: "won",
  lost: "lost",
  nolog: "lost",
  rest: "rest day",
  live: "today",
};

/** Seven squares, Monday to Sunday: green won, red lost, outlined rest. */
function Pips({ days }: { days: DayResult[] }) {
  const said = days.map((d, i) => (PIP_NAME[d] ? `${DAY_NAMES[i]} ${PIP_NAME[d]}` : "")).filter(Boolean);
  return (
    <span className="jr-pips" role="img" aria-label={said.join(", ") || "No days yet"}>
      {days.map((d, i) => (
        <i key={i} className={PIP[d] ?? ""} />
      ))}
    </span>
  );
}

/** One block per hour of the week's goal: 4 hours for each day that counts. */
function WorkBar({ hours, goal }: { hours: number; goal: number }) {
  return (
    <div className="jr-work">
      <div className="jr-row">
        <span className="jr-lbl">Work</span>
        <span className="jr-mono">
          {hrs(hours)} / {goal}h
        </span>
      </div>
      <div className="jr-segs" role="img" aria-label={`${hrs(hours)} of ${goal} hours`}>
        {Array.from({ length: goal }, (_, i) => (
          <i key={i} className={i < Math.floor(hours) ? "on" : ""} />
        ))}
      </div>
    </div>
  );
}

function Slot({ w, on, pick }: { w: JourneyWeek; on: boolean; pick: () => void }) {
  return (
    <button
      className={`jr-slot${on ? " on" : ""}${w.recap ? "" : " miss"}`}
      aria-current={on ? "true" : undefined}
      onClick={pick}
    >
      <span className="jr-row">
        <span className="jr-slot-l">{w.label}</span>
        <span className="jr-mono">{weekRange(w.week)}</span>
      </span>
      <span className="jr-slot-t">{w.recap?.title ?? (w.current ? "This week" : "No recap yet")}</span>
      <span className="jr-row">
        <Pips days={w.days} />
        <span className="jr-mono">
          {w.effort.wins}–{w.effort.losses} · {hrs(w.effort.workHours)}
        </span>
      </span>
    </button>
  );
}

function Objective({ o, tick }: { o: OpenItem; tick: (o: OpenItem) => void }) {
  return (
    <li>
      <button className={`jr-obj${o.done ? " done" : ""}`} aria-pressed={o.done} onClick={() => tick(o)}>
        <span className="jr-box" aria-hidden>
          <Check strokeWidth={3.5} />
        </span>
        <span className="jr-obj-t">
          <span className="tt">{o.text}</span>
          <span className="jr-mono">{o.label}</span>
        </span>
      </button>
    </li>
  );
}

function Week({ w, now }: { w: JourneyWeek; now: boolean }) {
  const r = w.recap;
  return (
    <main className="jr-main">
      <header>
        <p className="jr-lbl">
          {w.label} · {weekRange(w.week)}
        </p>
        <h1>{r?.title ?? (w.current ? "This week" : "No recap yet")}</h1>
      </header>
      <div className="jr-hud">
        <div>
          <span className="jr-lbl">Record</span>
          <p className="jr-big">
            <span className={w.effort.wins ? "w" : "z"}>{w.effort.wins}</span>
            <span className="dash">–</span>
            <span className={w.effort.losses ? "l" : "z"}>{w.effort.losses}</span>
          </p>
        </div>
        <WorkBar hours={w.effort.workHours} goal={w.effort.hoursGoal} />
      </div>
      {!r ? (
        <section className="jr-empty">
          <p>No recap for this week yet.</p>
          <p className="jr-note">
            <Ico I={Moon} cls="i s" />
            {w.current
              ? "Your recap writes itself Sunday night, from your days and your Claude work."
              : "It writes on the next nightly run. The record above is already counted."}
          </p>
        </section>
      ) : !now ? null : (
        <div className="jr-sum">
          <div className="jr-gb">
            <section>
              <h2 className="jr-lbl">
                <i className="jr-mark w" aria-hidden />
                What I did good
              </h2>
              <p className="jr-summary">{r.good}</p>
            </section>
            <section>
              <h2 className="jr-lbl">
                <i className="jr-mark l" aria-hidden />
                What I did bad
              </h2>
              <p className="jr-summary">{r.bad}</p>
            </section>
          </div>
          {r.tips.length > 0 && (
            <section className="jr-tips">
              <h2 className="jr-lbl">Next week</h2>
              <ul>
                {r.tips.map((t) => (
                  <li key={t}>
                    <ArrowRight className="i s" strokeWidth={2.2} aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(r.themes.length > 0 || r.shipped.length > 0) && (
            <div className="jr-cols">
              <section>
                <div className="jr-row jr-col-h">
                  <h2 className="jr-lbl">Worked on</h2>
                  <span className="jr-mono">{r.themes.length}</span>
                </div>
                <ul className="jr-list">
                  {r.themes.map((t) => (
                    <li key={t}>
                      <i className="jr-dot" aria-hidden />
                      {t}
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <div className="jr-row jr-col-h">
                  <h2 className="jr-lbl">Shipped</h2>
                  <span className="jr-mono">{r.shipped.length}</span>
                </div>
                <ul className="jr-list">
                  {r.shipped.map((x) => (
                    <li key={x}>
                      <Check className="i s ok" strokeWidth={2.2} aria-hidden />
                      {x}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      )}
    </main>
  );
}

export function JourneyPage({ onSaved }: { onSaved: (msg: string) => void }) {
  const { data, error } = useJourney();
  const tickItem = useTickJourneyItem();
  const [picked, setPicked] = useState<string | null>(null);
  const v = useDemoLayout();
  if (error) return <p className="err">{(error as Error).message}</p>;
  if (!data) return <div aria-busy />;
  const weeks = data.weeks;
  if (weeks.length === 0)
    return (
      <section className="jr-empty jr-first">
        <h1>Your journey starts soon</h1>
        <p>Weeks show up here from your first day on.</p>
      </section>
    );
  // default: the newest week with a recap, else this week
  const cur = weeks.find((w) => w.week === picked) ?? weeks.find((w) => w.recap) ?? weeks[0]!;
  const tick = (o: OpenItem) =>
    tickItem(o.id!, !o.done)
      .then(() => onSaved(o.done ? "Back on the list" : "Done. Nice."))
      .catch((e) => onSaved(e instanceof ApiError ? e.message : "Couldn't save. Is the app running?"));
  return (
    <div className={`jr${v !== "now" && cur.recap ? " jr-full" : ""}`}>
      <nav className="jr-slots" aria-label="Weeks">
        <div className="jr-row jr-head">
          <span className="jr-lbl">Weeks</span>
          <span className="jr-lbl">{data.shipped} shipped</span>
        </div>
        {weeks.map((w) => (
          <Slot key={w.week} w={w} on={w.week === cur.week} pick={() => setPicked(w.week)} />
        ))}
      </nav>
      <Week key={cur.week} w={cur} now={v === "now"} />
      <aside className="jr-side" aria-label="Objectives">
        <div className="jr-row">
          <span className="jr-lbl">Objectives</span>
          <span className="jr-mono">{data.open.length} open</span>
        </div>
        <p className="jr-hint">From every week. Tick when done.</p>
        {data.open.length === 0 ? (
          <p className="jr-hint">Nothing open. Clean slate.</p>
        ) : (
          <ul>
            {data.open.map((o) => (
              <Objective key={o.id} o={o} tick={tick} />
            ))}
          </ul>
        )}
        {cur.report && cur.report.open.some((i) => i.done) && (
          <>
            <p className="jr-lbl jr-done-h">Done from {cur.label}</p>
            <ul>
              {cur.report.open
                .filter((i) => i.done)
                .map((i) => (
                  <Objective
                    key={i.id}
                    o={{ ...i, week: cur.week, no: cur.no, label: cur.label }}
                    tick={tick}
                  />
                ))}
            </ul>
          </>
        )}
      </aside>
      {v !== "now" && cur.recap && <JourneyBelow v={v} r={cur.recap} />}
    </div>
  );
}
