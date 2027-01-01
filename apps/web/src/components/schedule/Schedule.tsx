import { useEffect, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import {
  PILLAR_NAME,
  PLAN_RULES,
  firstOpenSlot,
  type BlockDraft,
  type DayThread,
  type Plan,
  type PlanItem,
  type Span,
} from "@stack/core";
import { hours } from "../plan-ui.js";
import { DayGrid } from "./DayGrid.js";
import { Inspector } from "./Inspector.js";
import { useFresh, useSchedule, useUndoKey, type Selection } from "./useSchedule.js";
import "./schedule.css";

interface Props {
  date: string;
  plan: Plan | null;
  items: PlanItem[];
  /** the plan minute now, or -Infinity on another day */
  minute: number;
  blockCount: number;
  workMinutes: number;
  hl: PlanItem | null;
  onTick: (b: PlanItem) => void;
  onSaved: (msg: string) => void;
  /** a finished day: read it, don't change it */
  locked: boolean;
  threads: DayThread[];
  /** said in the header when there are no threads to show */
  threadsNote: string | null;
}

/** New blocks from the button start an hour long, at the next open time. */
const NEW_LENGTH = 60;

/** The desktop schedule: the day grid you edit by hand, with the block editor beside it. */
export function Schedule({
  date,
  plan,
  items,
  minute,
  blockCount,
  workMinutes,
  hl,
  onTick,
  onSaved,
  locked,
  threads,
  threadsNote,
}: Props) {
  const blocks = plan?.blocks ?? [];
  const s = useSchedule(date, blocks, onSaved);
  const fresh = useFresh(s.last?.at);
  useUndoKey(s.undo, !locked);
  // one thing open at a time: a block or a thread
  const [picked, setPicked] = useState<string | null>(null);
  const thread = (!s.sel && threads.find((t) => t.id === picked)) || null;
  const select = (v: Selection) => {
    setPicked(null);
    s.setSel(v);
  };
  const pickThread = (id: string) => {
    s.setSel(null);
    setPicked(id === thread?.id ? null : id);
  };

  // in a narrow window the panel sits above the grid: bring it into view when a block opens
  const side = useRef<HTMLElement>(null);
  const open = s.sel ? (s.sel.mode === "edit" ? s.sel.id : "new") : (thread?.id ?? null);
  useEffect(() => {
    if (open !== null && matchMedia("(max-width: 960px)").matches)
      side.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);

  const title = (id: number) => blocks.find((b) => b.id === id)?.title ?? "block";
  const newBlock = () => {
    if (locked) return;
    const span = firstOpenSlot(blocks, NEW_LENGTH, Number.isFinite(minute) ? minute : PLAN_RULES.dayStart);
    if (span) select({ mode: "new", span });
    else onSaved("The day is full. Make room first.");
  };
  const move = (id: number, span: Span) => {
    const b = blocks.find((x) => x.id === id);
    const resized = b && b.end - b.start !== span.end - span.start;
    void s.edit(id, span, `${resized ? "Resized" : "Moved"} ${title(id)}`);
  };
  const save = async (v: BlockDraft) => {
    const sel = s.sel;
    if (!sel) return;
    s.setSel(null);
    if (sel.mode === "new") await s.add(v);
    else await s.edit(sel.id, v);
  };

  // N for a new block, like Calendar's C; never while typing
  const latest = useRef(newBlock);
  useEffect(() => {
    latest.current = newBlock;
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.(
        "input, textarea, select, [contenteditable]",
      );
      if (typing || e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== "n") return;
      e.preventDefault();
      latest.current();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const about = plan
    ? `${blockCount} blocks · ${PILLAR_NAME.work} ${hours(workMinutes)}h planned`
    : locked
      ? null
      : "Lunch and dinner are blocked";
  return (
    <section className="sched" aria-label="Schedule">
      <div className="sched-h">
        <h2>Schedule</h2>
        <span className="d2">{[about, threadsNote].filter(Boolean).join(" · ")}</span>
        <span className="sched-gap" />
        <button
          className={`undo-pill${s.last && fresh ? " on" : ""}`}
          onClick={() => void s.undo()}
          tabIndex={s.last && fresh ? 0 : -1}
        >
          <Undo2 className="i s" strokeWidth={1.75} aria-hidden />
          <span className="tt">{s.last?.label ?? ""}</span>
          <b>Undo</b>
        </button>
      </div>
      <div className="sched-body">
        <DayGrid
          items={items}
          blocks={blocks}
          minute={minute}
          sel={s.sel}
          hl={hl}
          onSelect={select}
          locked={locked}
          threads={threads}
          thread={thread?.id ?? null}
          onThread={pickThread}
          onMove={move}
          onTick={onTick}
          onDelete={(id) => void s.remove(id)}
          onCreate={(span) => select({ mode: "new", span })}
        />
        <aside className="sched-side" ref={side}>
          <Inspector
            sel={s.sel}
            locked={locked}
            thread={thread}
            threads={threads.length}
            blocks={blocks}
            items={items}
            onClose={() => select(null)}
            onNew={newBlock}
            onSave={(v) => void save(v)}
            onDelete={(id) => void s.remove(id)}
            onTick={onTick}
          />
        </aside>
      </div>
    </section>
  );
}
