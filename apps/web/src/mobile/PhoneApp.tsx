import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useOverview } from "../api.js";
import { useTheme } from "../theme.js";
import { LiveStrip, TabBar } from "./phone-ui.js";
import { hashFor, placeFromHash, type Place } from "./tabs.js";
import { PhoneHealth } from "./pages/PhoneHealth.js";
import { PhoneIdeas } from "./pages/PhoneIdeas.js";
import { PhoneJourney } from "./pages/PhoneJourney.js";
import { PhoneOverview } from "./pages/PhoneOverview.js";
import { PhoneToday } from "./pages/PhoneToday.js";

/** What every phone page gets. */
export interface PageProps {
  today: string;
  /** the first day of the record */
  start: string;
  onSaved: (msg: string) => void;
  go: (p: Place) => void;
}

/** A short confirmation above the tab bar. */
function useToast() {
  const [msg, setMsg] = useState<{ text: string; n: number; on: boolean }>({ text: "", n: 0, on: false });
  useEffect(() => {
    if (!msg.on) return;
    const t = setTimeout(() => setMsg((m) => ({ ...m, on: false })), 2200);
    return () => clearTimeout(t);
  }, [msg.on, msg.n]);
  return { ...msg, show: (text: string) => setMsg((m) => ({ text, n: m.n + 1, on: true })) };
}

/** Stack on an iPhone: five tabs, sheets for logging, pushed screens for detail. */
export function PhoneApp() {
  useTheme();
  const { data: o, error } = useOverview();
  const [place, setPlace] = useState<Place>(() => placeFromHash(location.hash));
  const toast = useToast();
  useEffect(() => {
    const on = () => setPlace(placeFromHash(location.hash));
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const go = (p: Place) => {
    setPlace(p);
    history.replaceState(null, "", hashFor(p) || location.pathname);
    scrollTo({ top: 0 });
  };

  if (error)
    return (
      <div className="m-app">
        <p className="m-err">Can't reach Stack on the Mac. Check the Mac is awake and Tailscale is on.</p>
      </div>
    );
  if (!o) return <div className="m-app" aria-busy />;
  const props: PageProps = { today: o.today, start: o.start, onSaved: toast.show, go };

  return (
    <div className="m-app">
      <main className="m-page" key={place.tab}>
        {place.tab === "today" ? (
          <PhoneToday {...props} />
        ) : place.tab === "health" ? (
          <PhoneHealth {...props} />
        ) : place.tab === "ideas" ? (
          <PhoneIdeas {...props} view={place.view ?? "vault"} />
        ) : place.tab === "journey" ? (
          <PhoneJourney {...props} />
        ) : (
          <PhoneOverview {...props} />
        )}
      </main>
      <LiveStrip today={o.today} onOpen={() => go({ tab: "today" })} onSaved={toast.show} />
      <TabBar tab={place.tab} onTab={(tab) => go({ tab, view: tab === "ideas" ? "vault" : undefined })} />
      <div className={`m-toast${toast.on ? " show" : ""}`} role="status">
        <Check className="m-i s" strokeWidth={1.75} aria-hidden />
        {toast.text}
      </div>
    </div>
  );
}
