import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { bodyweightProblem, fmtWeight, fromUnit } from "@stack/core";
import { ApiError, saveWeighInApi, type FitnessOut } from "../../../api.js";
import { BigButton, Ico, Sheet } from "../../phone-ui.js";
import { bump, cleanNum } from "./logic.js";

/** Today's weigh-in: a big number you can type or nudge. Same save as the Mac's weigh-in row. */
export function WeighSheet({
  open,
  data,
  onClose,
  onDone,
}: {
  open: boolean;
  data: FitnessOut;
  onClose: () => void;
  onDone: (out: FitnessOut, msg: string) => void;
}) {
  const unit = data.profile.unit;
  const start = () => {
    const todays = data.weighIns.find((w) => w.date === data.today);
    const bw = todays?.weight ?? data.stats.bodyweight;
    return bw == null ? "" : fmtWeight(bw, unit);
  };
  const [v, setV] = useState(start);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) {
      setV(start());
      setErr(null);
    }
  }
  const step = unit === "kg" ? 0.1 : 0.2;
  const save = async () => {
    const lb = fromUnit(Number(v), unit);
    const problem = bodyweightProblem(lb);
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      onDone(await saveWeighInApi(data.today, lb), "Weigh-in saved");
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  const todays = data.weighIns.some((w) => w.date === data.today);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Weigh in"
      footer={
        <BigButton onClick={() => void save()} disabled={busy || !v}>
          Save
        </BigButton>
      }
    >
      <p className="mh-sheetsub">{todays ? "Today's weight. Saving replaces it." : "Today, first thing is best"}</p>
      <div className="mh-bigstep">
        <button aria-label="Less" disabled={!v} onClick={() => setV((x) => bump(x, -step, 1500))}>
          <Ico I={Minus} />
        </button>
        <label className="mh-bigval">
          <input
            className="m-num"
            inputMode="decimal"
            value={v}
            placeholder="0"
            aria-label={`Weight in ${unit}`}
            style={{ width: `${Math.max(2, v.length) + 0.2}ch` }}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => (setErr(null), setV(cleanNum(e.target.value, true, 5)))}
            onKeyDown={(e) => e.key === "Enter" && void save()}
          />
          <span>{unit}</span>
        </label>
        <button aria-label="More" onClick={() => setV((x) => bump(x, step, 1500))}>
          <Ico I={Plus} />
        </button>
      </div>
      {err ? <p className="mh-err">{err}</p> : null}
    </Sheet>
  );
}
