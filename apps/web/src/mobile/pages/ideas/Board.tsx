import { useState } from "react";
import { IDEA_STAGES, IDEA_STAGE_NAMES, type Idea, type IdeaStage } from "@stack/core";
import { Segmented } from "../../phone-ui.js";
import { contentNotes, monthDay, notesIn, stageCounts } from "./boardData.js";
import { WeekPickCard } from "./WeekPickCard.js";

/** Content: this week's pick, then the notes in one stage as a two-column grid. */
export function Board({
  ideas,
  query,
  onOpen,
  onSaved,
}: {
  ideas: Idea[];
  query: string;
  onOpen: (i: Idea) => void;
  onSaved: (msg: string) => void;
}) {
  const [stage, setStage] = useState<IdeaStage>("idea");
  const notes = contentNotes(ideas);
  const counts = stageCounts(notes);
  const shown = notesIn(notes, stage, query);

  return (
    <>
      {!query.trim() && <WeekPickCard onSaved={onSaved} />}
      <div className="mi-stages">
        <Segmented
          label="Stage"
          value={stage}
          onChange={setStage}
          options={IDEA_STAGES.map((s) => ({
            id: s,
            name: (
              <span className="mi-segn">
                <i className={`mi-dot s-${s}`} aria-hidden />
                {IDEA_STAGE_NAMES[s]}
                <span className="mi-c m-num">{counts[s]}</span>
              </span>
            ),
          }))}
        />
      </div>
      {shown.length ? (
        <ul className="mi-grid">
          {shown.map((n) => (
            <li key={n.id}>
              <button className="mi-note" onClick={() => onOpen(n)}>
                <span className="mi-note-top">
                  <span className="m-num">{monthDay(n.date)}</span>
                  <i className={`mi-dot s-${n.stage}`} role="img" aria-label={IDEA_STAGE_NAMES[n.stage]} />
                </span>
                <b>{n.text}</b>
                {n.details.trim() && <span className="mi-note-p">{n.details}</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mi-none">
          {query.trim()
            ? "No notes match that."
            : stage === "idea"
              ? "No content ideas yet. Tap + to add one."
              : stage === "making"
                ? "Nothing in Making. Move a pick here when you start filming."
                : "Nothing posted yet."}
        </p>
      )}
    </>
  );
}
