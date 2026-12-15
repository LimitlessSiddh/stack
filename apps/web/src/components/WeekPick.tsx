import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Clapperboard, Shuffle } from "lucide-react";
import { ApiError, nudgeAct, useNudge, useRefreshIdeas } from "../api.js";
import { Ico } from "./Ideas.js";

/**
 * This week's pick on the Content page: one idea from the vault with a first step. Move it to Making,
 * swap it for another pick, or skip the week.
 */
export function WeekPick({ onSaved }: { onSaved: (msg: string) => void }) {
  const { data } = useNudge();
  const qc = useQueryClient();
  const refreshIdeas = useRefreshIdeas();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const n = data?.nudge;
  if (!n) return null;

  const act = async (what: "accept" | "swap" | "skip" | "reopen", msg?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      qc.setQueryData(["nudge"], await nudgeAct(what));
      if (what === "accept") refreshIdeas();
      if (msg) onSaved(msg);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't reach Stack. Is the app running?");
    } finally {
      setBusy(false);
    }
  };

  if (n.status === "skipped")
    return (
      <div className="wp slim">
        <span className="wp-k">This week's pick</span>
        <span className="wp-s">Skipped. A new one comes Monday.</span>
        <button className="link" onClick={() => act("reopen")} disabled={busy}>
          Bring it back
        </button>
      </div>
    );
  if (!n.idea) return null;
  if (n.status === "accepted")
    return (
      <div className="wp slim tc-making">
        <i className="tdot" aria-hidden />
        <span className="wp-k">In Making this week</span>
        <span className="wp-n">{n.idea.text}</span>
        {n.step && <span className="wp-s tt">First step: {n.step}</span>}
      </div>
    );
  return (
    <section className="wp" aria-label="This week's pick">
      <div className="wp-body">
        <span className="wp-k">This week's pick</span>
        <span className="wp-t">{n.idea.text}</span>
        {n.step && (
          <span className="wp-step">
            <ArrowRight className="i s" strokeWidth={1.75} aria-hidden />
            {n.step}
          </span>
        )}
      </div>
      <div className="wp-go">
        <button className="btn primary" onClick={() => act("accept", "Moved to Making")} disabled={busy}>
          <Ico I={Clapperboard} cls="i s" />
          Move to Making
        </button>
        {n.left > 1 && (
          <button className="btn" onClick={() => act("swap")} disabled={busy} aria-label="Show another pick">
            <Ico I={Shuffle} cls="i s" />
            Swap
          </button>
        )}
        <button className="btn ghost" onClick={() => act("skip", "Skipped this week")} disabled={busy}>
          Skip
        </button>
      </div>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
    </section>
  );
}
