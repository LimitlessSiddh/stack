import { CalendarDays } from "lucide-react";
import { IDEA_STAGES, IDEA_STAGE_NAMES, type Idea } from "@stack/core";
import { Ico, Segmented, Sheet } from "../../phone-ui.js";
import { monthDay } from "./boardData.js";
import { ConfirmDelete } from "./ConfirmDelete.js";
import type { useIdeaActions } from "./useIdeaActions.js";

/** A content note: read it, move its stage, delete it. */
export function NoteSheet({
  note,
  open,
  onClose,
  actions,
  onSaved,
}: {
  note: Idea;
  open: boolean;
  onClose: () => void;
  actions: ReturnType<typeof useIdeaActions>;
  onSaved: (msg: string) => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Note"
      right={
        <button className="m-textbtn mi-strong" onClick={onClose}>
          Done
        </button>
      }
    >
      <h2 className="mi-note-t">{note.text}</h2>
      {note.details.trim() && <p className="mi-note-d">{note.details}</p>}
      <h3 className="mi-k mi-note-k">Stage</h3>
      <Segmented
        label="Stage"
        value={note.stage}
        onChange={(stage) => {
          void actions.patch(note.id, { stage });
          onSaved(`Moved to ${IDEA_STAGE_NAMES[stage]}`);
        }}
        options={IDEA_STAGES.map((s) => ({
          id: s,
          name: (
            <span className="mi-segn">
              <i className={`mi-dot s-${s}`} aria-hidden />
              {IDEA_STAGE_NAMES[s]}
            </span>
          ),
        }))}
      />
      <div className="mi-rows">
        <div className="mi-row">
          <span className="mi-rowi">
            <Ico I={CalendarDays} size={17} />
          </span>
          <span className="mi-rowt">Saved on</span>
          <span className="mi-rowv">{monthDay(note.date)}</span>
        </div>
      </div>
      <ConfirmDelete
        what="note"
        onDelete={async () => {
          onClose();
          if (await actions.remove(note.id)) onSaved("Deleted");
        }}
      />
    </Sheet>
  );
}
