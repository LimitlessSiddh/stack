import { useEffect, useRef, useState } from "react";
import { useTheme } from "./theme.js";
import { PhoneApp } from "./mobile/PhoneApp.js";
import { usePhone } from "./mobile/usePhone.js";
import { Check, Lightbulb, Moon, Sun } from "lucide-react";
import { dateOf, hits, pillarsOn } from "@stack/core";
import { useDay, useIdeas, useOverview } from "./api.js";
import { Calendar } from "./components/Calendar.js";
import { DayPanel } from "./components/DayPanel.js";
import { ContentPage, type ContentHandle } from "./components/Content.js";
import { HealthPage } from "./components/Health.js";
import { IdeasPage, type IdeasHandle } from "./components/Ideas.js";
import { JourneyPage } from "./components/Journey.js";
import { NowStrip } from "./components/NowStrip.js";
import { TimerPill } from "./components/WorkTimer.js";
import { PlanPage } from "./components/Plan.js";
import { Peek, type PeekTarget } from "./components/Peek.js";
import { ChallengeCard } from "./components/Challenge.js";
import { RecordRow } from "./components/RecordRow.js";
import { YearStrip } from "./components/YearStrip.js";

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

type Page = "overview" | "today" | "journey" | "ideas" | "content" | "health";
/** Old links (#plan, #record) still land on the renamed pages. */
const pageFromHash = (): Page =>
  location.hash === "#today" || location.hash === "#plan"
    ? "today"
    : location.hash === "#journey"
      ? "journey"
      : location.hash === "#ideas"
        ? "ideas"
        : location.hash === "#content"
          ? "content"
          : location.hash.startsWith("#health")
            ? "health"
            : "overview";

/** Which page is open, kept in the URL hash so a refresh stays put. */
function usePage() {
  const [page, setPageState] = useState<Page>(pageFromHash);
  useEffect(() => {
    const on = () => setPageState(pageFromHash());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const setPage = (p: Page) => {
    setPageState(p);
    history.replaceState(null, "", p === "overview" ? location.pathname : `#${p}`);
  };
  return { page, setPage };
}

/** A short confirmation at the bottom of the screen. */
function useToast() {
  // keep the last text so it fades out instead of blinking empty
  const [msg, setMsg] = useState<{ text: string; n: number; on: boolean }>({ text: "", n: 0, on: false });
  useEffect(() => {
    if (!msg.on) return;
    const t = setTimeout(() => setMsg((m) => ({ ...m, on: false })), 1800);
    return () => clearTimeout(t);
  }, [msg.on, msg.n]);
  return { ...msg, show: (text: string) => setMsg((m) => ({ text, n: m.n + 1, on: true })) };
}

/** Phones get the iPhone layout; everything wider keeps the desktop app. */
export function App() {
  return usePhone() ? <PhoneApp /> : <DesktopApp />;
}

function DesktopApp() {
  const { theme, toggle } = useTheme();
  const { data: o, error } = useOverview();
  // null means "follow today", so the app moves on by itself when 4 AM passes
  const [picked, setSelected] = useState<string | null>(null);
  const [pickedMonth, setMonth] = useState<Date | null>(null);
  const [peek, setPeek] = useState<PeekTarget | null>(null);
  const [popped, setPopped] = useState<string | null>(null);
  const { page, setPage } = usePage();
  const toast = useToast();
  const ideasRef = useRef<IdeasHandle>(null);
  const contentRef = useRef<ContentHandle>(null);
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);
  const { data: ideas } = useIdeas();
  const openIdeas = ideas?.filter((i) => !i.used).length;
  const openContent = ideas?.filter((i) => i.tag === "content" && i.stage !== "posted").length;
  // i: capture an idea, /: search ideas, n: new content idea on Content (not while typing)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ||
        el.isContentEditable
      )
        return;
      if (e.key === "n" && pageRef.current === "content" && !document.querySelector(".sheet")) {
        e.preventDefault();
        contentRef.current?.newNote();
        return;
      }
      if (e.key !== "i" && e.key !== "/") return;
      e.preventDefault();
      setPage("ideas");
      // the page may need a frame to mount
      requestAnimationFrame(() =>
        e.key === "i" ? ideasRef.current?.focusCapture() : ideasRef.current?.focusSearch(),
      );
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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

  const h = hits(todayDay?.log?.entries ?? [], !!todayDay?.log?.workoutOff);
  const needed = pillarsOn(today);
  const n = needed.filter((p) => h[p]).length;
  const r = todayDay?.result;
  const goToday = () => {
    setPage("overview");
    setSelected(null);
    setMonth(null);
  };

  return (
    <>
      <div className="wrap">
        <header className="top">
          <Brand />
          <nav className="nav" aria-label="Pages">
            <button
              className={page === "overview" ? "on" : ""}
              aria-current={page === "overview" ? "page" : undefined}
              onClick={() => setPage("overview")}
            >
              Overview
            </button>
            <button
              className={page === "today" ? "on" : ""}
              aria-current={page === "today" ? "page" : undefined}
              onClick={() => setPage("today")}
            >
              Today
            </button>
            <button
              className={page === "journey" ? "on" : ""}
              aria-current={page === "journey" ? "page" : undefined}
              onClick={() => setPage("journey")}
            >
              Journey
            </button>
            <button
              className={page === "ideas" ? "on" : ""}
              aria-current={page === "ideas" ? "page" : undefined}
              onClick={() => setPage("ideas")}
            >
              Ideas
              {openIdeas ? <span className="c">{openIdeas}</span> : null}
            </button>
            <button
              className={page === "content" ? "on" : ""}
              aria-current={page === "content" ? "page" : undefined}
              onClick={() => setPage("content")}
            >
              Content
              {openContent ? <span className="c">{openContent}</span> : null}
            </button>
            <button
              className={page === "health" ? "on" : ""}
              aria-current={page === "health" ? "page" : undefined}
              onClick={() => setPage("health")}
            >
              Health
            </button>
          </nav>
          <div className="tools">
            <TimerPill onOpen={goToday} />
            <button
              className={`today-chip${r === "won" ? " won" : ""}`}
              onClick={goToday}
              aria-label={
                r === "won" ? "Today won" : r === "rest" ? "Rest day" : `Today ${n} of ${needed.length}`
              }
            >
              <span className="pips" aria-hidden>
                {needed.map((p) => (
                  <i key={p} className={`pip${h[p] ? " on" : ""}`} />
                ))}
              </span>
              <span className="txt">
                {r === "won" ? "Today won" : r === "rest" ? "Rest day" : `Today ${n} of ${needed.length}`}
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
        {page === "today" ? (
          <PlanPage today={today} start={o?.start ?? today} onSaved={toast.show} />
        ) : page === "journey" ? (
          <JourneyPage onSaved={toast.show} />
        ) : page === "ideas" ? (
          <IdeasPage ref={ideasRef} today={today} onSaved={toast.show} />
        ) : page === "content" ? (
          <ContentPage ref={contentRef} today={today} onSaved={toast.show} />
        ) : page === "health" ? (
          <HealthPage onSaved={toast.show} />
        ) : (
          <>
            <NowStrip today={today} onOpen={() => setPage("today")} onSaved={toast.show} />
            <RecordRow
              s={o.stats}
              shield={o.shield}
              insurance={o.insurance}
              today={today}
              onSaved={toast.show}
            />
            {o.challenge && <ChallengeCard v={o.challenge} today={today} onSaved={toast.show} slim />}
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
                <DayPanel
                  key={selected}
                  date={selected}
                  today={today}
                  onWon={setPopped}
                  onSaved={toast.show}
                />
              </aside>
            </main>
          </>
        )}
      </div>
      <Peek target={peek} />
      <div className={`toast${toast.on ? " show" : ""}`} role="status">
        {page === "health" || page === "journey" ? (
          <Check className="i s" strokeWidth={1.75} aria-hidden />
        ) : (
          <Lightbulb className="i s" strokeWidth={1.75} aria-hidden />
        )}
        {toast.text}
      </div>
    </>
  );
}
