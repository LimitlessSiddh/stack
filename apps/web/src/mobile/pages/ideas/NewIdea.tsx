import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { IDEA_RULES, IDEA_TAGS, IDEA_TAG_NAMES, type IdeaTag } from "@stack/core";
import { Ico, Sheet } from "../../phone-ui.js";
import { monthDay } from "./boardData.js";
import type { useIdeaActions } from "./useIdeaActions.js";

/** The new idea sheet: type it, pick a tag, Save puts it on today. */
export function NewIdea({
  open,
  onClose,
  today,
  startTag,
  actions,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  startTag: IdeaTag;
  actions: ReturnType<typeof useIdeaActions>;
  onSaved: (msg: string) => void;
}) {
  const [text, setText] = useState("");
  const [details, setDetails] = useState("");
  const [tag, setTag] = useState<IdeaTag>(startTag);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  // after the sheet takes focus, hand it to the text box so the keyboard comes up
  useEffect(() => {
    if (open) ref.current?.focus({ preventScroll: true });
  }, [open]);
  // grow the title box with its text
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }, [text, open]);

  // stable, because the Sheet refocuses itself whenever onClose changes
  const close = useCallback(() => {
    onClose();
    setTimeout(() => {
      setText("");
      setDetails("");
      setErr(null);
      setTag(startTag);
    }, 300);
  }, [onClose, startTag]);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    const problem = await actions.create(today, text, tag, details);
    setBusy(false);
    setErr(problem);
    if (problem) return;
    onSaved("Saved to today");
    close();
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title="New idea"
      tall
      right={
        <button className="m-textbtn mi-strong" disabled={busy || !text.trim()} onClick={() => void save()}>
          Save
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
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void save();
            }
          }}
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
      <TagChips value={tag} onChange={setTag} />
      <p className="mi-fine">
        <Ico I={CalendarDays} size={15} />
        Saves to today, {monthDay(today)}
      </p>
      {err && (
        <p className="mi-err" role="alert">
          {err}
        </p>
      )}
    </Sheet>
  );
}

/** One chip per tag, all neutral grey. */
export function TagChips({ value, onChange }: { value: IdeaTag; onChange: (t: IdeaTag) => void }) {
  return (
    <div className="m-chips mi-tags" role="radiogroup" aria-label="Tag">
      {IDEA_TAGS.map((t) => (
        <button
          key={t}
          role="radio"
          aria-checked={value === t}
          className={`m-chip${value === t ? " on" : ""}`}
          onClick={() => onChange(t)}
        >
          {IDEA_TAG_NAMES[t]}
        </button>
      ))}
    </div>
  );
}
