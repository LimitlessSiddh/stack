import { useCallback, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import type { Idea } from "@stack/core";
import { useIdeas } from "../../api.js";
import { IconButton, Ico, LargeTitle, Segmented } from "../phone-ui.js";
import type { PageProps } from "../PhoneApp.js";
import type { IdeasView } from "../tabs.js";
import { Board } from "./ideas/Board.js";
import { IdeaSheet } from "./ideas/IdeaSheet.js";
import { NewIdea } from "./ideas/NewIdea.js";
import { NoteSheet } from "./ideas/NoteSheet.js";
import { Vault } from "./ideas/Vault.js";
import { useIdeaActions } from "./ideas/useIdeaActions.js";
import "./ideas.css";

/** Ideas: the Vault of every idea, and the Board for content ideas on their way to posted. */
export function PhoneIdeas({ today, onSaved, go, view }: PageProps & { view: IdeasView }) {
  const { data: ideas, error } = useIdeas();
  const actions = useIdeaActions();
  const [adding, setAdding] = useState(false);
  const [sel, setSel] = useState<Idea | null>(null);
  const [selOpen, setSelOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [boardQuery, setBoardQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // the shell's Sheet re-runs its focus effect when onClose changes, so keep these stable
  const closeAdd = useCallback(() => setAdding(false), []);
  const closeSel = useCallback(() => setSelOpen(false), []);
  const open = (i: Idea) => {
    setSel(i);
    setSelOpen(true);
  };
  // the open idea as it is now in the cache, so changes show at once
  const live = sel ? (ideas?.find((i) => i.id === sel.id) ?? sel) : null;
  const board = view === "board";

  return (
    <div className="mi">
      <LargeTitle
        title="Ideas"
        actions={
          <>
            {board && (
              <IconButton
                I={Search}
                label="Search notes"
                onClick={() => {
                  setSearching(true);
                  requestAnimationFrame(() => searchRef.current?.focus());
                }}
              />
            )}
            <IconButton I={Plus} label="New idea" big onClick={() => setAdding(true)} />
          </>
        }
      />
      <Segmented
        label="Ideas view"
        value={view}
        onChange={(v) => go({ tab: "ideas", view: v })}
        options={[
          { id: "vault", name: "Vault" },
          { id: "board", name: "Board" },
        ]}
      />
      {board && searching && (
        <label className="mi-search">
          <Ico I={Search} size={17} />
          <input
            ref={searchRef}
            type="search"
            value={boardQuery}
            placeholder="Search notes"
            aria-label="Search notes"
            autoComplete="off"
            enterKeyHint="search"
            onChange={(e) => setBoardQuery(e.target.value)}
          />
          <button
            className="mi-clear"
            aria-label="Close search"
            onClick={() => {
              setBoardQuery("");
              setSearching(false);
            }}
          >
            <X className="m-i s" strokeWidth={2.25} aria-hidden />
          </button>
        </label>
      )}
      {actions.err && (
        <p className="mi-err" role="alert">
          {actions.err}
        </p>
      )}

      {error ? (
        <p className="mi-none">{(error as Error).message}</p>
      ) : !ideas ? (
        <div className="mi-wait" aria-busy />
      ) : board ? (
        <Board ideas={ideas} query={boardQuery} onOpen={open} onSaved={onSaved} />
      ) : (
        <Vault ideas={ideas} actions={actions} onOpen={open} />
      )}

      <NewIdea
        open={adding}
        onClose={closeAdd}
        today={today}
        startTag="content"
        actions={actions}
        onSaved={onSaved}
      />
      {live &&
        (board ? (
          <NoteSheet
            key={live.id}
            note={live}
            open={selOpen}
            onClose={closeSel}
            actions={actions}
            onSaved={onSaved}
          />
        ) : (
          <IdeaSheet
            key={live.id}
            idea={live}
            open={selOpen}
            onClose={closeSel}
            actions={actions}
            onSaved={onSaved}
          />
        ))}
    </div>
  );
}
