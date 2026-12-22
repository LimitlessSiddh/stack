import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Moon, Share } from "lucide-react";
import type { JourneyWeek, OpenItem } from "@stack/core";
import type { JourneyOut } from "../../../api.js";
import { JourneyHealth } from "../../../components/JourneyHealth.js";
import { Ico, NavBar } from "../../phone-ui.js";
import { hrs, shortRange } from "./helpers.js";
import { Objective, Pips, Record } from "./parts.js";

/** What I did good / bad: three lines, tap to read it all. */
function Fold({ tone, title, text }: { tone: "w" | "l"; title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`mj-fold${open ? " open" : ""}`}>
      <button className="mj-fold-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        <i className={`mj-mark ${tone}`} aria-hidden />
        <h2>{title}</h2>
        <ChevronDown className="m-i s mj-chev" strokeWidth={1.75} aria-hidden />
      </button>
      <p className="mj-fold-p" onClick={() => setOpen(true)}>
        {text}
      </p>
    </section>
  );
}

/** One block per hour of the week's goal. */
function WorkBar({ hours, goal }: { hours: number; goal: number }) {
  return (
    <div className="mj-work">
      <div className="mj-work-h">
        <span>Work</span>
        <span className="m-num">
          <b>{hrs(hours)}</b> of {goal} h
        </span>
      </div>
      <div className="mj-segs" role="img" aria-label={`${hrs(hours)} of ${goal} hours`}>
        {Array.from({ length: goal }, (_, i) => (
          <i key={i} className={i < Math.floor(hours) ? "on" : ""} />
        ))}
      </div>
    </div>
  );
}

function shareText(w: JourneyWeek): string {
  const r = w.recap!;
  return [
    `Week ${w.no} · ${shortRange(w.week)}: ${r.title}`,
    `Record ${w.effort.wins}–${w.effort.losses} · ${hrs(w.effort.workHours)} of ${w.effort.hoursGoal} h`,
    `Good: ${r.good}`,
    `Bad: ${r.bad}`,
    ...(r.tips.length ? ["Next week:", ...r.tips.map((t) => `→ ${t}`)] : []),
    ...(r.shipped.length ? ["Shipped:", ...r.shipped.map((s) => `✓ ${s}`)] : []),
  ].join("\n");
}

/** A week pushed in from the list: the record, the days, and the Sunday recap. */
export function WeekDetail({
  w,
  health,
  onBack,
  busy,
  tick,
}: {
  w: JourneyWeek;
  health: JourneyOut["health"];
  onBack: () => void;
  busy: ReadonlySet<number>;
  tick: (o: OpenItem) => void;
}) {
  const r = w.recap;
  const body = (
    <div className="mj-health">
      <JourneyHealth week={w.week} health={health} />
    </div>
  );
  const canShare = !!r && typeof navigator !== "undefined" && "share" in navigator;
  const done: OpenItem[] = (w.report?.open ?? [])
    .filter((i) => i.done)
    .map((i) => ({ ...i, week: w.week, no: w.no, label: w.label }));
  return (
    <>
      <NavBar
        back="Journey"
        onBack={onBack}
        title={`Week ${w.no}`}
        trailing={
          r && canShare ? (
            <button
              className="m-iconbtn"
              aria-label="Share week"
              onClick={() => void navigator.share({ title: r.title, text: shareText(w) }).catch(() => {})}
            >
              <Ico I={Share} />
            </button>
          ) : null
        }
      />
      <h1 className="mj-title">{r?.title ?? (w.current ? "This week" : "No recap yet")}</h1>
      <p className="mj-sub m-num">
        {shortRange(w.week)}
        {r ? ` · ${r.shipped.length} shipped` : w.current ? " · This week" : ""}
      </p>

      <section className="mj-rec" aria-label="Record">
        <div>
          <div className="mj-lbl">Record</div>
          <div className="mj-rec-n m-num">
            <Record wins={w.effort.wins} losses={w.effort.losses} tone />
          </div>
        </div>
        <WorkBar hours={w.effort.workHours} goal={w.effort.hoursGoal} />
      </section>
      <Pips days={w.days} big />

      {!r ? (
        <>
          <p className="mj-note">
            <Ico I={Moon} size={17} />
            {w.current
              ? "Recap lands after Sunday. It writes itself from your days and your Claude work."
              : "Recap writes on the next nightly run. The record above already counts."}
          </p>
          {body}
        </>
      ) : (
        <>
          <div className="mj-folds">
            <Fold tone="w" title="What I did good" text={r.good} />
            <Fold tone="l" title="What I did bad" text={r.bad} />
          </div>
          {r.tips.length > 0 && (
            <section className="mj-tips" aria-label="Next week">
              <h2>Next week</h2>
              <ul>
                {r.tips.map((t) => (
                  <li key={t}>
                    <ArrowRight className="mj-arrow" strokeWidth={1.75} aria-hidden />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {r.themes.length > 0 && (
            <section className="mj-sec" aria-label="Worked on">
              <div className="mj-sec-h">
                <h2 className="m-h2">Worked on</h2>
                <span className="m-num">{r.themes.length}</span>
              </div>
              <ul className="mj-list">
                {r.themes.map((t) => (
                  <li key={t}>
                    <i className="mj-dot" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {r.shipped.length > 0 && (
            <section className="mj-sec" aria-label="Shipped">
              <div className="mj-sec-h">
                <h2 className="m-h2">Shipped</h2>
                <span className="m-num">{r.shipped.length}</span>
              </div>
              <ul className="mj-list">
                {r.shipped.map((x) => (
                  <li key={x}>
                    <Check className="m-i s mj-ok" strokeWidth={1.75} aria-hidden />
                    {x}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {body}
        </>
      )}

      {done.length > 0 && (
        <section className="mj-sec" aria-label="Done">
          <div className="mj-sec-h">
            <h2 className="m-h2">Done</h2>
            <span className="m-num">{done.length}</span>
          </div>
          <ul className="mj-objs">
            {done.map((o) => (
              <Objective key={o.id} o={o} busy={busy.has(o.id!)} tick={tick} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
