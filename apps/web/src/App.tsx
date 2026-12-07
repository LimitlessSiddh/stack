import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { dateOf, hits } from "@stack/core";
import { useDay, useOverview } from "./api.js";
import { Calendar } from "./components/Calendar.js";
import { DayPanel } from "./components/DayPanel.js";
import { Peek, type PeekTarget } from "./components/Peek.js";
import { RecordRow } from "./components/RecordRow.js";
import { YearStrip } from "./components/YearStrip.js";

type Theme = "light" | "dark";
const systemTheme = (): Theme => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const savedTheme = (): Theme | null => {
  try {
    const t = localStorage.getItem("stack-theme");
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
};

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? systemTheme());
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("stack-theme", next);
    } catch {
      /* private mode: fine, it just won't be remembered */
    }
  };
  return { theme, toggle };
}

const Brand = () => (
  <div className="brand">
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="3" y="15" width="18" height="5" rx="2" />
      <rect x="5" y="8.5" width="14" height="5" rx="2" opacity=".55" />
      <rect x="7" y="2" width="10" height="5" rx="2" opacity=".25" />
    </svg>
    stack
  </div>
);

export function App() {
  const { theme, toggle } = useTheme();
  const { data: o, error } = useOverview();
  // null means "follow today", so the app moves on by itself when 4 AM passes
  const [picked, setSelected] = useState<string | null>(null);
  const [pickedMonth, setMonth] = useState<Date | null>(null);
  const [peek, setPeek] = useState<PeekTarget | null>(null);
  const [popped, setPopped] = useState<string | null>(null);
  const today = o?.today;
  const { data: todayDay } = useDay(today ?? "");
  useEffect(() => {
    if (!popped) return;
    const t = setTimeout(() => setPopped(null), 800);
    return () => clearTimeout(t);
  }, [popped]);

  if (error)
    return (
      <div className="wrap">
        <p className="err" style={{ paddingTop: 40 }}>
          Can't reach Stack's server. It should start by itself; if not, it needs a restart.
        </p>
      </div>
    );
  if (!o || !today) return <div className="wrap" aria-busy />;
  const selected = picked && picked <= today ? picked : today;
  const month = pickedMonth ?? new Date(dateOf(today).getFullYear(), dateOf(today).getMonth(), 1);

  const h = hits(todayDay?.log?.entries ?? []);
  const n = [h.ex, h.work, h.grat].filter(Boolean).length;
  const r = todayDay?.result;
  const goToday = () => {
    setSelected(null);
    setMonth(null);
  };

  return (
    <>
      <div className="wrap">
        <header className="top">
          <Brand />
          <div className="tools">
            <button className={`today-chip${r === "won" ? " won" : ""}`} onClick={goToday}>
              <span className="pips" aria-hidden>
                {[h.ex, h.work, h.grat].map((on, i) => (
                  <i key={i} className={`pip${on ? " on" : ""}`} />
                ))}
              </span>
              <span className="txt">
                {r === "won" ? "Today won" : r === "rest" ? "Rest day" : `Today ${n} of 3`}
              </span>
            </button>
            <button className="icon-btn" aria-label="Switch light or dark" onClick={toggle}>
              {theme === "dark" ? (
                <Sun className="i" strokeWidth={1.75} />
              ) : (
                <Moon className="i" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </header>
        <RecordRow s={o.stats} />
        <main className="main">
          <div>
            <Calendar
              month={month}
              today={today}
              start={o.start}
              selected={selected}
              popped={popped}
              onMonth={setMonth}
              onSelect={setSelected}
              onPeek={setPeek}
            />
            <YearStrip today={today} onPeek={setPeek} />
          </div>
          <aside className="panel" aria-live="polite">
            <DayPanel key={selected} date={selected} today={today} onWon={setPopped} />
          </aside>
        </main>
      </div>
      <Peek target={peek} />
    </>
  );
}
