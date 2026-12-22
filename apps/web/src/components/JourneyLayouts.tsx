/* Demo only: three full-width layouts for everything under Journey's top section. Not for merge. */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ArrowRight, Check } from "lucide-react";
import type { WeekRecap } from "@stack/core";

let last = "now"; // survives a remount, e.g. when the window changes size
export function useDemoLayout() {
  const [v, setV] = useState(() => last);
  useEffect(() => {
    const f = (e: MessageEvent<{ v?: string }>) => {
      if (!e.data?.v) return;
      last = e.data.v;
      setV(last);
    };
    addEventListener("message", f);
    return () => removeEventListener("message", f);
  }, []);
  return v;
}

type Group = { name: string; items: string[] };
// which shipped thing belongs to which project (the real build saves this with the recap)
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
/** "Flow: fixed Board sorting" under Flow reads "Fixed Board sorting" */
const ALSO: Record<string, string> = {
  "2026-12-14": "Gym",
  "2026-12-07": "Workouts, Tutoring, Betting content",
};
const short = (s: string) => {
  const m = s.match(/^[^:]{2,20}: (.+)$/);
  return m ? m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1) : s;
};
const groupsOf = (r: WeekRecap): Group[] =>
  (MAP[r.week] ?? []).map(([name, ix]) => ({ name, items: ix.map((i) => short(r.shipped[i]!)) }));

const Head = ({ t, n, tone }: { t: string; n?: string | number; tone?: "w" | "l" }) => (
  <div className="jr-row jl-h">
    <h2 className="jr-lbl">
      {tone && <i className={`jr-mark ${tone}`} aria-hidden />}
      {t}
    </h2>
    {n !== undefined && <span className="jr-mono">{n}</span>}
  </div>
);
const Tick = () => <Check className="jl-ok" strokeWidth={2.2} aria-hidden />;
const Lines = ({ list }: { list: string[] }) =>
  list.map((t) => (
    <li key={t}>
      <Tick />
      {t}
    </li>
  ));
const Segs = ({ n }: { n: number }) => (
  <span className="jl-segs" aria-hidden>
    {Array.from({ length: n }, (_, i) => (
      <i key={i} />
    ))}
  </span>
);

function Story({ r }: { r: WeekRecap }) {
  return (
    <>
      <section>
        <Head t="What I did good" tone="w" />
        <p>{r.good}</p>
      </section>
      <section>
        <Head t="What I did bad" tone="l" />
        <p>{r.bad}</p>
      </section>
      <section className="jl-next">
        <Head t="Next week" />
        <ul>
          {r.tips.map((t) => (
            <li key={t}>
              <ArrowRight className="i s" strokeWidth={2.2} aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Shipped({ r }: { r: WeekRecap }) {
  return (
    <section className="jl-ship">
      <Head t="Shipped" n={r.shipped.length} />
      <ul style={{ "--n": Math.ceil(r.shipped.length / 3) } as CSSProperties}>
        <Lines list={r.shipped} />
      </ul>
    </section>
  );
}

function Picker({ r }: { r: WeekRecap }) {
  const g = groupsOf(r);
  const [on, setOn] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const cur = g[on]!;
  const key = (e: KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (on + d + g.length) % g.length;
    setOn(n);
    (tabs.current?.children[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <section className="jl-pick">
      <div className="jl-pick-top">
        <div>
          <h2 className="jr-lbl">Shipped</h2>
          <p className="jr-big">{r.shipped.length}</p>
        </div>
        <div className="jl-tabs" role="tablist" aria-label="Projects" ref={tabs} onKeyDown={key}>
          {g.map((x, i) => (
            <button
              key={x.name}
              role="tab"
              aria-selected={i === on}
              tabIndex={i === on ? 0 : -1}
              style={{ flexGrow: x.items.length }}
              onClick={() => setOn(i)}
            >
              <Segs n={x.items.length} />
              {x.name}
            </button>
          ))}
        </div>
      </div>
      <ul key={cur.name} role="tabpanel" aria-label={cur.name}>
        <Lines list={cur.items} />
      </ul>
    </section>
  );
}

/** One card per project. The last card stretches, so the row always reaches the right edge. */
function Board({ r }: { r: WeekRecap }) {
  const g = groupsOf(r);
  const cols = g.length <= 4 ? g.length : Math.ceil(g.length / 2);
  const span = ((cols - (g.length % cols)) % cols) + 1;
  return (
    <section>
      <div className="jr-row jl-h">
        <h2 className="jr-lbl">{r.shipped.length} shipped</h2>
        <span className="jl-more">Also worked on: {ALSO[r.week]}</span>
      </div>
      <div className="jl-board" style={{ "--c": cols } as CSSProperties}>
        {g.map((x, i) => (
          <div key={x.name} style={i === g.length - 1 ? { gridColumn: `span ${span}` } : undefined}>
            <div className="jr-row">
              <h3>{x.name}</h3>
              <Segs n={x.items.length} />
            </div>
            <ul>
              <Lines list={x.items} />
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Everything under the top section, edge to edge. */
export function JourneyBelow({ v, r }: { v: string; r: WeekRecap }) {
  return (
    <div className={`jl ${v}`} key={v + r.week}>
      <div className="jl-story">
        {v === "a" && (
          <section className="jl-themes">
            <Head t="Worked on" n={r.themes.length} />
            <ul>
              {r.themes.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        )}
        <Story r={r} />
      </div>
      {v === "a" && <Picker r={r} />}
      {v === "b" && <Shipped r={r} />}
      {v === "c" && <Board r={r} />}
      {v === "b" && (
        <p className="jl-also">
          <span className="jr-lbl">Worked on</span>
          {r.themes.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </p>
      )}
    </div>
  );
}
