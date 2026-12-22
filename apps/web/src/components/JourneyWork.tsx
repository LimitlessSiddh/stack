import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import type { WeekRecap } from "@stack/core";

type Group = { name: string; items: string[] };
// demo only: which shipped thing belongs to which project (the real build saves this with the recap)
const MAP: Record<string, [string, number[]][]> = {
  "2026-12-14": [
    ["Stack on iPhone", [4, 5, 6]],
    ["Stack work timer", [0, 10]],
    ["Weekly recap", [2, 1]],
    ["Flow fixes", [12, 13]],
    ["Nutrition page", [7]],
    ["More on Stack", [3, 8, 9, 11]],
  ],
  "2026-12-07": [
    ["Health", [1, 2, 3, 5]],
    ["Stack app", [0, 4, 6]],
    ["Flow picks", [7]],
  ],
};
const ALSO: Record<string, string[]> = {
  "2026-12-14": ["Gym"],
  "2026-12-07": ["Workouts", "Tutoring", "Betting content"],
};
/** "Flow: fixed Board sorting" under Flow reads "Fixed Board sorting" */
const short = (s: string) => {
  const m = s.match(/^[^:]{2,20}: (.+)$/);
  return m ? m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1) : s;
};
const groupsOf = (r: WeekRecap): Group[] =>
  (MAP[r.week] ?? []).map(([name, ix]) => ({ name, items: ix.map((i) => short(r.shipped[i]!)) }));

const Tick = () => <Check className="jw-ok" strokeWidth={2.2} aria-hidden />;

function Also({ list }: { list: string[] }) {
  if (!list.length) return null;
  return (
    <p className="jw-also">
      <span className="jr-lbl">Also worked on</span>
      {list.map((x) => (
        <span key={x}>{x}</span>
      ))}
    </p>
  );
}

function Wide({ r }: { r: WeekRecap }) {
  return (
    <div className="jw-wide">
      <section>
        <div className="jr-row jr-col-h">
          <h2 className="jr-lbl">Worked on</h2>
          <span className="jr-mono">{r.themes.length}</span>
        </div>
        <ul>
          {r.themes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
      <section>
        <div className="jr-row jr-col-h">
          <h2 className="jr-lbl">Shipped</h2>
          <span className="jr-mono">{r.shipped.length}</span>
        </div>
        <ul className="two" style={{ "--n": Math.ceil(r.shipped.length / 2) } as React.CSSProperties}>
          {r.shipped.map((t) => (
            <li key={t}>
              <Tick />
              {t}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Lanes({ r }: { r: WeekRecap }) {
  const g = groupsOf(r);
  return (
    <section className="jw-lanes">
      <div className="jr-row jr-col-h">
        <h2 className="jr-lbl">Shipped</h2>
        <span className="jr-mono">{r.shipped.length}</span>
      </div>
      <dl>
        {g.map((x) => (
          <div key={x.name}>
            <dt>{x.name}</dt>
            {x.items.map((t) => (
              <dd key={t}>
                <Tick />
                {t}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      <Also list={ALSO[r.week] ?? []} />
    </section>
  );
}

function Picker({ r }: { r: WeekRecap }) {
  const g = groupsOf(r);
  const [on, setOn] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const cur = g[on] ?? g[0]!;
  const key = (e: KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (on + d + g.length) % g.length;
    setOn(n);
    (tabs.current?.children[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <section className="jw-pick">
      <div className="jw-top">
        <div>
          <h2 className="jr-lbl">Shipped</h2>
          <p className="jr-big">{r.shipped.length}</p>
        </div>
        <div className="jw-tabs" role="tablist" aria-label="Projects" ref={tabs} onKeyDown={key}>
          {g.map((x, i) => (
            <button
              key={x.name}
              role="tab"
              aria-selected={i === on}
              tabIndex={i === on ? 0 : -1}
              style={{ flexGrow: x.items.length }}
              onClick={() => setOn(i)}
            >
              <span className="jw-segs" aria-hidden>
                {x.items.map((t) => (
                  <i key={t} />
                ))}
              </span>
              <span className="jw-n">{x.name}</span>
            </button>
          ))}
        </div>
      </div>
      <ul key={cur.name} role="tabpanel" aria-label={cur.name}>
        {cur.items.map((t) => (
          <li key={t}>
            <Tick />
            {t}
          </li>
        ))}
      </ul>
      <Also list={ALSO[r.week] ?? []} />
    </section>
  );
}

/** Worked on + shipped, across the full width under the week and the objectives. */
export function JourneyWork({ r }: { r: WeekRecap }) {
  const [v, setV] = useState("b");
  useEffect(() => {
    const f = (e: MessageEvent) => e.data?.v && setV(e.data.v);
    addEventListener("message", f);
    return () => removeEventListener("message", f);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.jw = v;
  }, [v]);
  if (v === "now") return null;
  return (
    <div className="jw">{v === "a" ? <Wide r={r} /> : v === "b" ? <Lanes r={r} /> : <Picker r={r} />}</div>
  );
}
