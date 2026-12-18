import { useEffect, useId, useRef, useState } from "react";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import {
  PLAN_RULES,
  planClock,
  planProblem,
  withBlock,
  withEdit,
  type BlockDraft,
  type PlanBlock,
  type PlanKind,
} from "@stack/core";
import { KIND_ICON } from "../plan-ui.js";
import { lengthLabel } from "./grid-math.js";

/** The kinds you pick from, pillars first. */
const KINDS: { k: PlanKind; name: string }[] = [
  { k: "work", name: "Work" },
  { k: "ex", name: "Workout" },
  { k: "grat", name: "Gratitude" },
  { k: "task", name: "Task" },
  { k: "free", name: "Free" },
];

/** Time buttons move in quarter hours; the grid does 5-minute precision. */
const STEP = 15;
const up = (m: number) => Math.floor(m / STEP) * STEP + STEP;
const down = (m: number) => Math.ceil(m / STEP) * STEP - STEP;

interface Props {
  /** "new" adds a block; "edit" changes the block with `id` */
  mode: "new" | "edit";
  id?: number;
  initial: BlockDraft;
  done?: boolean;
  /** the day as it is now, to check the change before it's sent */
  blocks: PlanBlock[];
  onSave: (v: BlockDraft) => void;
  onCancel: () => void;
  onDelete?: () => void;
  onDone?: () => void;
  /** phone sheets put the actions in the sheet's own bar */
  compact?: boolean;
}

/**
 * The block editor: title, kind, start and end, Top 3, and for a saved block, done and delete.
 * Checks the whole day with the same rules the server uses, so a clash shows before you save.
 */
export function BlockForm({
  mode,
  id,
  initial,
  done,
  blocks,
  onSave,
  onCancel,
  onDelete,
  onDone,
  compact,
}: Props) {
  const [v, setV] = useState<BlockDraft>(initial);
  const uid = useId();
  const title = useRef<HTMLInputElement>(null);
  // a new block, or a different block, starts fresh
  const key = `${mode}-${id ?? ""}-${initial.start}-${initial.end}`;
  const [shown, setShown] = useState(key);
  if (shown !== key) {
    setShown(key);
    setV(initial);
  }
  useEffect(() => {
    if (mode === "new") title.current?.focus();
  }, [mode, key]);

  const set = (patch: Partial<BlockDraft>) => setV((x) => ({ ...x, ...patch }));
  const day = mode === "new" ? withBlock(blocks, v) : withEdit(blocks, id!, v);
  const typed = v.title.trim().length > 0;
  const problem = typed ? planProblem(day) : null;
  const changed = mode === "new" || JSON.stringify(v) !== JSON.stringify(initial);
  const ok = typed && !problem && changed;
  const save = () => ok && onSave({ ...v, title: v.title.trim() });

  // moving the start keeps the length, like Calendar; the end changes the length
  const length = v.end - v.start;
  const setStart = (s: number) => {
    const start = Math.max(PLAN_RULES.dayStart, Math.min(s, PLAN_RULES.dayEnd - length));
    set({ start, end: start + length });
  };
  const setEnd = (e: number) =>
    set({ end: Math.max(v.start + PLAN_RULES.step, Math.min(e, PLAN_RULES.dayEnd)) });

  return (
    <form
      className={`bf${compact ? " compact" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <label className="bf-title">
        <span className="sr">Title</span>
        <input
          ref={title}
          value={v.title}
          maxLength={PLAN_RULES.maxTitle}
          placeholder={mode === "new" ? "What's the block?" : "Title"}
          onChange={(e) => set({ title: e.target.value })}
          enterKeyHint="done"
          autoComplete="off"
        />
      </label>

      <fieldset className="bf-kinds">
        <legend className="sr">Kind</legend>
        {KINDS.map(({ k, name }) => {
          const I = KIND_ICON[k];
          return (
            <label key={k} className={v.kind === k ? "on" : ""}>
              <input
                type="radio"
                name={`${uid}-kind`}
                checked={v.kind === k}
                onChange={() => set({ kind: k })}
              />
              <I className="i s" strokeWidth={1.75} aria-hidden />
              <span>{name}</span>
            </label>
          );
        })}
      </fieldset>

      <div className="bf-times">
        <TimeStep
          label="Starts"
          value={v.start}
          onLess={() => setStart(down(v.start))}
          onMore={() => setStart(up(v.start))}
          min={v.start <= PLAN_RULES.dayStart}
          max={v.end >= PLAN_RULES.dayEnd}
        />
        <TimeStep
          label="Ends"
          note={lengthLabel(length)}
          value={v.end}
          onLess={() => setEnd(down(v.end))}
          onMore={() => setEnd(up(v.end))}
          min={v.end - v.start <= PLAN_RULES.step}
          max={v.end >= PLAN_RULES.dayEnd}
        />
      </div>

      <fieldset className="bf-prio">
        <legend>Top 3</legend>
        {[null, 1, 2, 3].map((p) => (
          <label key={p ?? 0} className={v.priority === p ? "on" : ""}>
            <input
              type="radio"
              name={`${uid}-prio`}
              checked={v.priority === p}
              onChange={() => set({ priority: p })}
            />
            <span>{p ?? "None"}</span>
          </label>
        ))}
      </fieldset>

      <p className="bf-problem" role="alert">
        {problem ?? ""}
      </p>

      {mode === "edit" && onDone && v.kind !== "free" ? (
        <button
          type="button"
          className={`bf-done${done ? " on" : ""}`}
          aria-pressed={!!done}
          onClick={onDone}
        >
          <span className="tick">{done ? <Check strokeWidth={2.5} aria-hidden /> : null}</span>
          {done ? "Done" : "Mark done"}
        </button>
      ) : null}

      <div className="bf-actions">
        {onDelete ? (
          <button type="button" className="bf-del" onClick={onDelete}>
            <Trash2 className="i s" strokeWidth={1.75} aria-hidden />
            Delete
          </button>
        ) : null}
        <span className="bf-gap" />
        {compact ? null : (
          <button type="button" className="bf-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="bf-btn primary" disabled={!ok}>
          {mode === "new" ? "Add block" : "Save"}
        </button>
      </div>
    </form>
  );
}

function TimeStep({
  label,
  note,
  value,
  onLess,
  onMore,
  min,
  max,
}: {
  label: string;
  /** shown beside the label: the block's length */
  note?: string;
  value: number;
  onLess: () => void;
  onMore: () => void;
  min: boolean;
  max: boolean;
}) {
  return (
    <div className="bf-time" role="group" aria-label={label}>
      <span className="bf-tl">
        {label}
        {note ? <span aria-live="polite">{note}</span> : null}
      </span>
      <span className="bf-step">
        <button type="button" aria-label={`${label} earlier`} disabled={min} onClick={onLess}>
          <Minus className="i s" strokeWidth={1.75} aria-hidden />
        </button>
        <output>{planClock(value)}</output>
        <button type="button" aria-label={`${label} later`} disabled={max} onClick={onMore}>
          <Plus className="i s" strokeWidth={1.75} aria-hidden />
        </button>
      </span>
    </div>
  );
}
