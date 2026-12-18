import { useCallback, useEffect, useRef, useState } from "react";
import type { BlockDraft, BlockPatch, PlanBlock, Span } from "@stack/core";
import { ApiError, usePlanEdits } from "../../api.js";

/** What's open in the editor: a block being changed, or a new one not saved yet. */
export type Selection = { mode: "edit"; id: number } | { mode: "new"; span: Span } | null;

interface UndoStep {
  /** "Moved Gym", shown on the undo pill */
  label: string;
  date: string;
  /** the day before the change */
  blocks: PlanBlock[];
  at: number;
}

const UNDO_DEPTH = 20;
/** how long the undo pill stays up */
export const UNDO_MS = 8000;

/**
 * Editing one day's schedule by hand: add, change, delete, with undo. Every change shows at once
 * and rolls back with a plain message if it can't be saved.
 */
export function useSchedule(date: string, blocks: PlanBlock[], onSaved: (msg: string) => void) {
  const edits = usePlanEdits();
  const [steps, setSteps] = useState<UndoStep[]>([]);
  const [sel, setSel] = useState<Selection>(null);

  // a new day starts clean: nothing selected, nothing to undo
  const [shown, setShown] = useState(date);
  if (shown !== date) {
    setShown(date);
    setSel(null);
    setSteps([]);
  }

  const fail = useCallback(
    (e: unknown) => onSaved(e instanceof ApiError ? e.message : "Couldn't save. Is the app running?"),
    [onSaved],
  );
  const step = (label: string): UndoStep => ({ label, date, blocks, at: Date.now() });
  const push = (s: UndoStep) => setSteps((all) => [...all.slice(1 - UNDO_DEPTH), s]);
  const drop = (s: UndoStep) => setSteps((all) => all.filter((x) => x !== s));

  const title = (id: number) => blocks.find((b) => b.id === id)?.title ?? "block";

  const add = async (draft: BlockDraft): Promise<number | null> => {
    const s = step(`Added ${draft.title.trim()}`);
    push(s);
    try {
      return await edits.add(date, draft);
    } catch (e) {
      drop(s);
      fail(e);
      return null;
    }
  };

  const edit = async (id: number, patch: BlockPatch, label?: string): Promise<boolean> => {
    const s = step(label ?? `Changed ${title(id)}`);
    push(s);
    try {
      await edits.edit(date, id, patch);
      return true;
    } catch (e) {
      drop(s);
      fail(e);
      return false;
    }
  };

  const remove = async (id: number): Promise<boolean> => {
    const s = step(`Deleted ${title(id)}`);
    push(s);
    if (sel?.mode === "edit" && sel.id === id) setSel(null);
    try {
      await edits.remove(date, id);
      return true;
    } catch (e) {
      drop(s);
      fail(e);
      return false;
    }
  };

  const undo = async () => {
    const last = steps.at(-1);
    if (!last) return;
    drop(last);
    setSel(null);
    try {
      await edits.restore(last.date, last.blocks);
    } catch (e) {
      fail(e);
    }
  };

  return { sel, setSel, add, edit, remove, undo, last: steps.at(-1) ?? null };
}

/** Cmd/Ctrl+Z undoes the last change, unless you're typing. */
export function useUndoKey(undo: () => void, on: boolean) {
  const latest = useRef(undo);
  useEffect(() => {
    latest.current = undo;
  });
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable]");
      if (typing || e.key.toLowerCase() !== "z" || !(e.metaKey || e.ctrlKey) || e.shiftKey) return;
      e.preventDefault();
      latest.current();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [on]);
}

/** True for UNDO_MS after a change, so the pill shows and then gets out of the way. */
export function useFresh(at: number | undefined) {
  const [expired, setExpired] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!at) return;
    const t = setTimeout(() => setExpired(at), Math.max(0, at + UNDO_MS - Date.now()));
    return () => clearTimeout(t);
  }, [at]);
  return !!at && expired !== at;
}
