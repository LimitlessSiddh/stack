import { useEffect, type ReactNode } from "react";
import { Apple, Dumbbell } from "lucide-react";

export type HealthTab = "body" | "nutrition";
const KEY = "stack.health";

/** The open Health tab: from the link (#health/nutrition) first, else the last one you used. */
export function startTab(): HealthTab {
  if (location.hash === "#health/nutrition") return "nutrition";
  if (location.hash === "#health/body") return "body";
  return localStorage.getItem(KEY) === "nutrition" ? "nutrition" : "body";
}
/** Remember the tab, and put it in the link so a refresh stays put. */
export function keepTab(t: HealthTab) {
  localStorage.setItem(KEY, t);
  if (location.hash.startsWith("#health")) history.replaceState(null, "", `#health/${t}`);
}

/** Q and E switch tabs like a game menu, unless you're typing or holding a modifier. */
export function useTabKeys(onTab: (t: HealthTab) => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector(".sheet.show")) return;
      const k = e.key.toLowerCase();
      if (k === "q") onTab("body");
      else if (k === "e") onTab("nutrition");
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [onTab]);
}

/**
 * Body | Nutrition. A sheared ink block sits behind the open tab; Q and E switch.
 * `side` sits at the right of the same row (Nutrition's day stepper).
 */
export function HealthSwitch({
  tab,
  onTab,
  keys = true,
  side,
}: {
  tab: HealthTab;
  onTab: (t: HealthTab) => void;
  /** show the Q and E key hints (off on the phone) */
  keys?: boolean;
  side?: ReactNode;
}) {
  const t = (id: HealthTab, label: string, icon: ReactNode) => (
    <button
      role="tab"
      id={`htab-${id}`}
      aria-selected={tab === id}
      aria-controls="hpanel"
      tabIndex={tab === id ? 0 : -1}
      className={tab === id ? "on" : ""}
      onClick={() => onTab(id)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          const next = tab === "body" ? "nutrition" : "body";
          onTab(next);
          document.getElementById(`htab-${next}`)?.focus();
        }
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
  return (
    <div className="hswitch">
      <div className="hsw" role="tablist" aria-label="Health">
        {keys ? <kbd aria-hidden>Q</kbd> : null}
        {t("body", "Body", <Dumbbell className="i s" strokeWidth={1.75} aria-hidden />)}
        {t("nutrition", "Nutrition", <Apple className="i s" strokeWidth={1.75} aria-hidden />)}
        {keys ? <kbd aria-hidden>E</kbd> : null}
      </div>
      {side}
    </div>
  );
}
