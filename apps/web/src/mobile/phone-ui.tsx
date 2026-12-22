import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarClock, ChevronLeft, Dumbbell, LayoutGrid, Lightbulb, Minus, Plus, Route, Square, X, type LucideIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, stopTimer, useTimer } from "../api.js";
import { clock, stoppedText, useNow } from "../components/WorkTimer.js";
import { TABS, type Tab } from "./tabs.js";

export const Ico = ({ I, size }: { I: LucideIcon; size?: number }) => (
  <I className="m-i" strokeWidth={1.75} aria-hidden style={size ? { width: size, height: size } : undefined} />
);

const TAB_ICON: Record<Tab, LucideIcon> = {
  overview: LayoutGrid,
  today: CalendarClock,
  health: Dumbbell,
  ideas: Lightbulb,
  journey: Route,
};

/** The iOS tab bar: five pages, never actions. */
export function TabBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  return (
    <nav className="m-tabbar" aria-label="Pages">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={`m-tab${t.id === tab ? " on" : ""}`}
          aria-current={t.id === tab ? "page" : undefined}
          onClick={() => onTab(t.id)}
        >
          <Ico I={TAB_ICON[t.id]} />
          <span>{t.name}</span>
        </button>
      ))}
    </nav>
  );
}

/** A top-level page title with its actions on the same line. */
export function LargeTitle({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="m-head">
      <div className="m-head-row">
        <h1 className="m-title">{title}</h1>
        {actions ? <div className="m-actions">{actions}</div> : null}
      </div>
      {sub ? <p className="m-sub">{sub}</p> : null}
    </header>
  );
}

/** A 44 pt icon button for title rows and nav bars. */
export function IconButton({
  I,
  label,
  onClick,
  big,
}: {
  I: LucideIcon;
  label: string;
  onClick: () => void;
  big?: boolean;
}) {
  return (
    <button className="m-iconbtn" aria-label={label} onClick={onClick}>
      <Ico I={I} size={big ? 26 : undefined} />
    </button>
  );
}

/** The bar on a pushed screen: back on the left, the title in the middle. */
export function NavBar({
  back,
  onBack,
  title,
  trailing,
}: {
  back: string;
  onBack: () => void;
  title?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="m-navbar">
      <button className="m-back" onClick={onBack}>
        <Ico I={ChevronLeft} />
        <span>{back}</span>
      </button>
      <div className="m-navtitle">{title}</div>
      <div className="m-navtrail">{trailing}</div>
    </div>
  );
}

/** iOS segmented control. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; name: ReactNode }[];
  /** null when none of them is open */
  value: T | null;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="m-seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={o.id === value}
          className={o.id === value ? "on" : ""}
          onClick={() => onChange(o.id)}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

/** Round −/+ stepper with the value in the middle. */
export function Stepper({
  value,
  onChange,
  step,
  min = 0,
  max = Infinity,
  format,
  label,
  big,
}: {
  value: number;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  max?: number;
  format: (v: number) => ReactNode;
  label: string;
  big?: boolean;
}) {
  return (
    <div className={`m-stepper${big ? " big" : ""}`} role="group" aria-label={label}>
      <button aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        <Ico I={Minus} />
      </button>
      <output className="m-stepval" aria-live="polite">
        {format(value)}
      </output>
      <button aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        <Ico I={Plus} />
      </button>
    </div>
  );
}

/** Keeps a closing layer mounted long enough to animate out. */
function usePresence(open: boolean, ms: number) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open) {
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(r);
    }
    const r = requestAnimationFrame(() => setShown(false));
    const t = setTimeout(() => setMounted(false), ms);
    return () => {
      cancelAnimationFrame(r);
      clearTimeout(t);
    };
  }, [open, ms]);
  return { mounted, shown };
}

/**
 * A bottom sheet: grabber, Cancel on the left, an optional action on the right, swipe down to close.
 * The main action goes in `footer` as a full-width button.
 */
export function Sheet({
  open,
  onClose,
  title,
  right,
  footer,
  children,
  tall,
  closeText = "Cancel",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  right?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  /** full height, for typing */
  tall?: boolean;
  /** "Close" when there's nothing to cancel */
  closeText?: string;
}) {
  const { mounted, shown } = usePresence(open, 300);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Held in a ref so an inline onClose doesn't re-run the effect (and steal focus) on every render.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    addEventListener("keydown", on);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      removeEventListener("keydown", on);
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!mounted) return null;
  const down = (e: React.PointerEvent) => {
    start.current = e.clientY;
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (start.current != null) setDrag(Math.max(0, e.clientY - start.current));
  };
  const up = () => {
    if (start.current == null) return;
    start.current = null;
    if (drag > 90) onClose();
    setDrag(0);
  };
  return (
    <div className={`m-sheet-wrap${shown ? " in" : ""}`}>
      <div className="m-scrim" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        className={`m-sheet${tall ? " tall" : ""}${drag ? " dragging" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        tabIndex={-1}
        style={drag ? { transform: `translateY(${drag}px)` } : undefined}
      >
        <div className="m-sheet-top" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="m-grabber" aria-hidden />
          <div className="m-sheet-bar">
            <button className="m-textbtn" onClick={onClose}>
              {closeText}
            </button>
            <div className="m-sheet-title">{title}</div>
            <div className="m-sheet-right">{right}</div>
          </div>
        </div>
        <div className="m-sheet-body">{children}</div>
        {footer ? <div className="m-sheet-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

/**
 * A pushed screen that slides in from the right over the page, under the tab bar.
 * A swipe from the left edge goes back, like every iOS app.
 */
export function Pushed({ open, onBack, children }: { open: boolean; onBack: () => void; children: ReactNode }) {
  const { mounted, shown } = usePresence(open, 350);
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  if (!mounted) return null;
  return (
    <div
      className={`m-pushed${shown ? " in" : ""}${dx ? " dragging" : ""}`}
      style={dx ? { transform: `translateX(${dx}px)` } : undefined}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" && e.clientX < 24) start.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (start.current != null) setDx(Math.max(0, e.clientX - start.current));
      }}
      onPointerUp={() => {
        if (start.current == null) return;
        start.current = null;
        if (dx > 100) onBack();
        setDx(0);
      }}
    >
      <div className="m-scroll">{children}</div>
    </div>
  );
}

/** A full-width pill button: the one main action on a sheet or screen. */
export function BigButton({
  children,
  onClick,
  disabled,
  quiet,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <button className={`m-big${quiet ? " quiet" : ""}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** The running work timer above the tab bar, like Music's mini player. */
export function LiveStrip({ today, onOpen, onSaved }: { today: string; onOpen: () => void; onSaved: (m: string) => void }) {
  const { data } = useTimer();
  const t = data?.timer ?? null;
  const now = useNow(!!t);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!t) return null;
  const stop = async () => {
    setBusy(true);
    try {
      const r = await stopTimer();
      onSaved(stoppedText(r, today));
      await qc.invalidateQueries();
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : "Couldn't stop the timer.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="m-live">
      <button className="m-live-open" onClick={onOpen} aria-label={`${t.label} timer, open today`}>
        <span className="m-live-dot" aria-hidden />
        <span className="m-live-txt">
          <span className="m-live-name">{t.label}</span>
          <span className="m-live-sub">Work timer</span>
        </span>
        <span className="m-live-clock">{clock(t, now)}</span>
      </button>
      <button className="m-iconbtn" aria-label="Stop and log" disabled={busy} onClick={stop}>
        <Square className="m-i s" strokeWidth={1.75} fill="currentColor" aria-hidden />
      </button>
    </div>
  );
}

export { X };
