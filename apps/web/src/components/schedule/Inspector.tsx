import { MousePointerClick, MoveVertical, Plus, SquareDashedMousePointer, X } from "lucide-react";
import type { BlockDraft, PlanBlock, PlanItem } from "@stack/core";
import { BlockForm } from "./BlockForm.js";
import type { Selection } from "./useSchedule.js";

interface Props {
  sel: Selection;
  blocks: PlanBlock[];
  items: PlanItem[];
  onClose: () => void;
  onNew: () => void;
  onSave: (v: BlockDraft) => void;
  onDelete: (id: number) => void;
  onTick: (b: PlanItem) => void;
}

const HINTS = [
  { I: SquareDashedMousePointer, text: "Drag on open time to add a block" },
  { I: MoveVertical, text: "Drag a block to move it, or its edge to change the time" },
  { I: MousePointerClick, text: "Click a block to rename it, retype it or delete it" },
];

/** The panel beside the grid: how to edit, or the block you picked. */
export function Inspector({ sel, blocks, items, onClose, onNew, onSave, onDelete, onTick }: Props) {
  if (!sel)
    return (
      <div className="ins">
        <div className="ins-h">
          <h3>Edit your day</h3>
        </div>
        <ul className="ins-hints">
          {HINTS.map(({ I, text }) => (
            <li key={text}>
              <I className="i s" strokeWidth={1.75} aria-hidden />
              {text}
            </li>
          ))}
        </ul>
        <button className="bf-btn primary wide" onClick={onNew}>
          <Plus className="i s" strokeWidth={2} aria-hidden />
          New block
          <kbd>N</kbd>
        </button>
      </div>
    );

  const item = sel.mode === "edit" ? items.find((b) => b.id === sel.id) : undefined;
  if (sel.mode === "edit" && !item) return null;
  const initial: BlockDraft =
    sel.mode === "edit"
      ? {
          start: item!.start,
          end: item!.end,
          title: item!.title,
          kind: item!.kind as BlockDraft["kind"],
          priority: item!.priority,
        }
      : { start: sel.span.start, end: sel.span.end, title: "", kind: "work", priority: null };

  return (
    <div className="ins">
      <div className="ins-h">
        <h3>{sel.mode === "new" ? "New block" : "Edit block"}</h3>
        <button className="ins-x" aria-label="Close" onClick={onClose}>
          <X className="i s" strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <BlockForm
        mode={sel.mode}
        id={item?.id}
        initial={initial}
        done={item?.done}
        blocks={blocks}
        onSave={onSave}
        onCancel={onClose}
        onDelete={item ? () => onDelete(item.id!) : undefined}
        onDone={item ? () => onTick(item) : undefined}
      />
    </div>
  );
}
