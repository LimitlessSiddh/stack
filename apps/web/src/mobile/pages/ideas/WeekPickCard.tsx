import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Shuffle } from "lucide-react";
import { ApiError, nudgeAct, useNudge, useRefreshIdeas } from "../../../api.js";
import { Ico } from "../../phone-ui.js";

/** This week's pick, like WeekPick on desktop: move it to Making, swap it, or skip the week. */
export function WeekPickCard({ onSaved }: { onSaved: (msg: string) => void }) {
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

  let body;
  if (n.status === "skipped")
    body = (
      <div className="mi-pick slim">
        <p className="mi-pick-s">Skipped. A new one comes Monday.</p>
        <button className="mi-pill" disabled={busy} onClick={() => void act("reopen")}>
          Bring it back
        </button>
      </div>
    );
  else if (!n.idea) return null;
  else if (n.status === "accepted")
    body = (
      <div className="mi-pick">
        <p className="mi-pick-k">
          <i className="mi-dot s-making" aria-hidden />
          In Making this week
        </p>
        <b className="mi-pick-t">{n.idea.text}</b>
        {n.step && <p className="mi-pick-s">First step: {n.step}</p>}
      </div>
    );
  else
    body = (
      <div className="mi-pick">
        <b className="mi-pick-t">{n.idea.text}</b>
        {n.step && <p className="mi-pick-s">{n.step}</p>}
        <div className="mi-pick-b">
          <button
            className="mi-pill ink"
            disabled={busy}
            onClick={() => void act("accept", "Moved to Making")}
          >
            Move to Making
          </button>
          {n.left > 1 && (
            <button
              className="mi-pill"
              disabled={busy}
              aria-label="Show another pick"
              onClick={() => void act("swap")}
            >
              <Ico I={Shuffle} size={17} />
              Swap
            </button>
          )}
          <button
            className="mi-pill ghost"
            disabled={busy}
            onClick={() => void act("skip", "Skipped this week")}
          >
            Skip
          </button>
        </div>
      </div>
    );

  return (
    <section className="mi-picksec" aria-label="This week's pick">
      <h2 className="m-h2">This week's pick</h2>
      {body}
      {err && (
        <p className="mi-err" role="alert">
          {err}
        </p>
      )}
    </section>
  );
}
