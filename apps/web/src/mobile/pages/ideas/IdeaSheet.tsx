import { useEffect, useRef, useState } from "react";
import { CalendarDays, CircleCheck, Star } from "lucide-react";
import { IDEA_RULES, cleanIdeaText, ideaProblem, type Idea, type IdeaPatch } from "@stack/core";
import { Ico, Sheet } from "../../phone-ui.js";
import { monthDay } from "./boardData.js";
import { TagChips } from "./NewIdea.js";
import { ConfirmDelete } from "./ConfirmDelete.js";
import type { useIdeaActions } from "./useIdeaActions.js";

/** One idea from the vault: read and edit the words, change the tag, pin, mark used, delete. */
export function IdeaSheet({
  idea,
  open,
  onClose,
  actions,
  onSaved,
}: {
  idea: Idea;
  open: boolean;
  onClose: () => void;
  actions: ReturnType<typeof useIdeaActions>;
  onSaved: (msg: string) => void;
}) {
  const [text, setText] = useState(idea.text);
  const [details, setDetails] = useState(idea.details);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const changed = cleanIdeaText(text) !== idea.text || details !== idea.details;

  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }, [text, open]);

  const done = async () => {
    if (changed) {
      const problem = ideaProblem(text);
      if (problem) return setErr(problem);
      const p: IdeaPatch = {};
      if (cleanIdeaText(text) !== idea.text) p.text = cleanIdeaText(text);
      if (details !== idea.details) p.details = details;
      void actions.patch(idea.id, p);
      onSaved("Saved");
    }
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Idea"
      tall
      right={
        <button className="m-textbtn mi-strong" onClick={() => void done()}>
          {changed ? "Save" : "Done"}
        </button>
      }
    >
      <div className="mi-field">
        <textarea
          ref={ref}
          className="mi-ttl"
          rows={1}
          value={text}
          maxLength={IDEA_RULES.maxLength}
          placeholder="What's the idea?"
          aria-label="Idea"
          onChange={(e) => setText(e.target.value.replace(/\n/g, " "))}
        />
        <textarea
          className="mi-dsc"
          value={details}
          maxLength={IDEA_RULES.maxDetails}
          placeholder="Add details"
          aria-label="Details"
          onChange={(e) => setDetails(e.target.value)}
        />
      </div>
      {err && (
        <p className="mi-err" role="alert">
          {err}
        </p>
      )}
      <TagChips value={idea.tag} onChange={(tag) => void actions.patch(idea.id, { tag })} />
      <div className="mi-rows">
        <button
          className="mi-row"
          role="switch"
          aria-checked={idea.pinned}
          onClick={() => void actions.patch(idea.id, { pinned: !idea.pinned })}
        >
          <span className={`mi-rowi${idea.pinned ? " on" : ""}`}>
            <Star
              className="m-i s"
              strokeWidth={1.75}
              fill={idea.pinned ? "currentColor" : "none"}
              aria-hidden
            />
          </span>
          <span className="mi-rowt">Pinned</span>
          <span className={`mi-switch${idea.pinned ? " on" : ""}`} aria-hidden />
        </button>
        <button
          className="mi-row"
          role="switch"
          aria-checked={idea.used}
          onClick={() => {
            void actions.patch(idea.id, { used: !idea.used });
            if (!idea.used) onSaved("Marked used");
          }}
        >
          <span className="mi-rowi">
            <Ico I={CircleCheck} size={17} />
          </span>
          <span className="mi-rowt">Used</span>
          <span className={`mi-switch${idea.used ? " on" : ""}`} aria-hidden />
        </button>
        <div className="mi-row">
          <span className="mi-rowi">
            <Ico I={CalendarDays} size={17} />
          </span>
          <span className="mi-rowt">Saved on</span>
          <span className="mi-rowv">{monthDay(idea.date)}</span>
        </div>
      </div>
      <ConfirmDelete
        what="idea"
        onDelete={async () => {
          onClose();
          if (await actions.remove(idea.id)) onSaved("Deleted");
        }}
      />
    </Sheet>
  );
}
