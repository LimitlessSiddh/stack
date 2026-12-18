import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ideaProblem, syncStage, type Idea, type IdeaPatch, type IdeaTag } from "@stack/core";
import { ApiError, dropIdea, patchIdea, postIdea, useRefreshIdeas } from "../../../api.js";

const fail = (e: unknown, what = "save") =>
  e instanceof ApiError ? e.message : `Couldn't ${what}. Is the app running?`;

/** Save, change and delete ideas the same way the desktop Ideas and Content pages do. */
export function useIdeaActions() {
  const qc = useQueryClient();
  const refresh = useRefreshIdeas();
  const [err, setErr] = useState<string | null>(null);

  /** Change the cached idea right away so the list never jumps back while saving. */
  const patch = async (id: number, p: IdeaPatch) => {
    qc.setQueryData<Idea[]>(["ideas"], (old) =>
      old?.map((i) => (i.id === id ? { ...i, ...syncStage(p, i) } : i)),
    );
    try {
      await patchIdea(id, p);
      setErr(null);
    } catch (e) {
      setErr(fail(e));
    }
    refresh();
  };

  const remove = async (id: number) => {
    try {
      await dropIdea(id);
      setErr(null);
      return true;
    } catch (e) {
      setErr(fail(e, "delete"));
      return false;
    } finally {
      refresh();
    }
  };

  /** Same checks as saveIdea on desktop, plus the optional details. Returns an error or null. */
  const create = async (date: string, text: string, tag: IdeaTag, details: string) => {
    const problem = ideaProblem(text);
    if (problem) return problem;
    try {
      await postIdea(date, text, tag, details.trim() ? { details: details.trim() } : undefined);
      refresh();
      return null;
    } catch (e) {
      return fail(e);
    }
  };

  return { patch, remove, create, err, clearErr: () => setErr(null) };
}
