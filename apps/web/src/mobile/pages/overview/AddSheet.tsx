import { useState } from "react";
import { ArrowRight, Minus, Plus, X } from "lucide-react";
import { RULES, fmtHours, fmtMinutes, pillarsOn, totals, type Entry, type Pillar } from "@stack/core";
import { BigButton, Ico, Segmented, Sheet } from "../../phone-ui.js";
import { SPIRITUAL_HINT } from "../../../pillars.js";
import { NAME, QUICK, SHEET, bigParts, sheetMax, type Timed } from "./day-logic.js";

/**
 * The log sheet: a name, a big amount and presets, and what the day's total becomes.
 * `pillar` null lets you pick the pillar first (the Overview's +).
 */
export function AddSheet({
  open,
  date,
  onClose,
  pillar,
  label,
  entries,
  live = 0,
  onAdd,
}: {
  open: boolean;
  /** the day it adds to, which decides the wins to pick from */
  date: string;
  onClose: () => void;
  pillar: Pillar | null;
  /** a name to start with, from a chip */
  label?: string;
  entries: Entry[];
  /** minutes the running work timer adds to the day so far */
  live?: number;
  /** amount: minutes for physical and mental, hours for financial. Resolves once saved. */
  onAdd: (p: Pillar, label: string, amount: number) => Promise<void> | void;
}) {
  // fresh state each time it opens
  const [n, setN] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setN((x) => x + 1);
  }
  return (
    <Body
      key={n}
      open={open}
      date={date}
      onClose={onClose}
      pillar={pillar}
      label={label}
      entries={entries}
      live={live}
      onAdd={onAdd}
    />
  );
}

function Body({
  open,
  date,
  onClose,
  pillar,
  label: startLabel,
  entries,
  live = 0,
  onAdd,
}: Parameters<typeof AddSheet>[0]) {
  const [p, setP] = useState<Pillar>(pillar ?? "work");
  const [label, setLabel] = useState(startLabel ?? "");
  const [mins, setMins] = useState<Record<Timed, number>>({
    ex: SHEET.ex.start,
    ment: SHEET.ment.start,
    work: SHEET.work.start,
  });
  const [busy, setBusy] = useState(false);
  const fixed = pillar !== null;

  const t = totals(entries);
  const timed = p === "grat" ? null : p;
  const max = timed ? sheetMax(entries, timed, label) : 0;
  const cfg = timed ? SHEET[timed] : null;
  const amt = timed ? Math.min(mins[timed], Math.max(cfg!.min, max)) : 0;
  const setAmt = (v: number) => timed && setMins((m) => ({ ...m, [timed]: v }));
  const names = [
    ...new Set([
      ...entries.filter((e) => e.pillar === p).map((e) => e.label.trim()),
      ...QUICK[p].map(([l]) => l),
    ]),
  ].filter(Boolean);
  const taken = p === "grat" && entries.some((e) => e.pillar === "grat" && e.label.trim() === label.trim());
  const full = timed ? max < cfg!.min : false;
  const can = !!label.trim() && !taken && !full && !busy;

  const submit = async () => {
    if (!can) return;
    setBusy(true);
    try {
      await onAdd(p, label.trim(), p === "work" ? amt / 60 : amt);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  // the day's total now and after this add, for the line under the presets
  const goal = p === "ex" ? RULES.exerciseMinutes : p === "ment" ? RULES.mentalMinutes : RULES.workHours * 60;
  const now = p === "ex" ? t.exMinutes : p === "ment" ? t.mentMinutes : Math.round(t.workHours * 60) + live;
  const after = now + amt;
  const fmtTotal = (m: number) => (p !== "work" ? fmtMinutes(m) : fmtHours(m / 60));
  const [big, unit, rest] = bigParts(amt);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Add ${NAME[p].toLowerCase()}`}
      footer={
        <BigButton onClick={() => void submit()} disabled={!can}>
          {busy
            ? "Saving…"
            : taken
              ? "Already logged"
              : full
                ? "Day is full"
                : p === "grat"
                  ? "Add spiritual"
                  : `Add ${fmtMinutes(amt)}`}
        </BigButton>
      }
    >
      {!fixed && (
        <div className="mo-sheet-seg">
          <Segmented
            label="Daily win"
            value={p}
            onChange={(v) => {
              setP(v);
              setLabel("");
            }}
            options={pillarsOn(date).map((id) => ({ id, name: NAME[id] }))}
          />
        </div>
      )}
      <label className="mo-field">
        <input
          value={label}
          maxLength={RULES.maxLabelLength}
          placeholder={
            p === "grat"
              ? SPIRITUAL_HINT
              : p === "ex"
                ? "What did you do?"
                : p === "ment"
                  ? "What did you read, write or make?"
                  : "What did you work on?"
          }
          aria-label={p === "grat" ? SPIRITUAL_HINT : "Name"}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void submit()}
        />
        {label && (
          <button className="mo-clear" aria-label="Clear" onClick={() => setLabel("")}>
            <Ico I={X} size={17} />
          </button>
        )}
      </label>
      <div className="m-chips mo-sheet-chips">
        {names.map((l) => (
          <button
            key={l}
            className={`m-chip${l === label.trim() ? " on" : ""}`}
            aria-pressed={l === label.trim()}
            onClick={() => setLabel(l)}
          >
            {l}
          </button>
        ))}
      </div>
      {timed && cfg ? (
        <>
          <div className="mo-amt">
            <button
              className="mo-round"
              aria-label={`${cfg.step} min less`}
              disabled={amt <= cfg.min}
              onClick={() => setAmt(Math.max(cfg.min, amt - cfg.step))}
            >
              <Ico I={Minus} />
            </button>
            <div className="mo-amt-mid">
              <output className="mo-amt-val m-num" aria-live="polite">
                {big}
                <span className="mo-amt-u">{unit}</span>
                {rest}
              </output>
              <div className="mo-amt-note">Steps of {cfg.step} min</div>
            </div>
            <button
              className="mo-round"
              aria-label={`${cfg.step} min more`}
              disabled={amt + cfg.step > max}
              onClick={() => setAmt(Math.min(max, amt + cfg.step))}
            >
              <Ico I={Plus} />
            </button>
          </div>
          <div className="mo-presets">
            {cfg.presets.map((m) => (
              <button
                key={m}
                className={`m-chip${m === amt ? " on" : ""}`}
                aria-pressed={m === amt}
                disabled={m > max}
                onClick={() => setAmt(m)}
              >
                {fmtMinutes(m)}
              </button>
            ))}
          </div>
          <p className="mo-prev m-num">
            <span>{NAME[p]} today</span>
            <span className="mo-prev-r">
              {fmtTotal(now)}
              <Ico I={ArrowRight} size={14} />
              <b>{fmtTotal(after)}</b> of {fmtTotal(goal)}
            </span>
          </p>
          <div className="mo-bar two" aria-hidden>
            <i style={{ width: `${Math.min(100, (now / goal) * 100)}%` }} />
            <b
              style={{
                width: `${Math.max(0, Math.min(100, (after / goal) * 100) - Math.min(100, (now / goal) * 100))}%`,
              }}
            />
          </div>
        </>
      ) : (
        <p className="mo-prev m-num">
          <span>{NAME.grat} today</span>
          <span className="mo-prev-r">
            {t.gratCount}
            <Ico I={ArrowRight} size={14} />
            <b>{t.gratCount + (label.trim() && !taken ? 1 : 0)}</b>
          </span>
        </p>
      )}
    </Sheet>
  );
}
