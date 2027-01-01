import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RULES, allHit, hits, type DayLog, type DayResult, type Entry, type Pillar } from "@stack/core";
import {
  ApiError,
  clearRest,
  fetchDay,
  saveDay,
  setRest,
  stopTimer,
  useRefresh,
  useTimer,
  type DayOut,
} from "../../../api.js";
import { stoppedText } from "../../../components/WorkTimer.js";
import { addEntry, stepEntry } from "./day-logic.js";

type Draft = Pick<DayLog, "entries" | "diary">;

/** Called when a save turns a day from not won to won, with the entries that won it. */
export type OnWon = (date: string, entries: Entry[]) => void;

/**
 * The phone's day editor: the same autosave, rest-day and timer-stop behaviour as the desktop
 * DayPanel editor, calling the same api functions. Saves anything waiting when it unmounts.
 */
export function useDayEditor({
  day,
  isToday,
  onWon,
  onSaved,
}: {
  day: DayOut;
  isToday: boolean;
  onWon: OnWon;
  onSaved: (msg: string) => void;
}) {
  const refresh = useRefresh();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>({ entries: day.log?.entries ?? [], diary: day.log?.diary ?? "" });
  const [rest, setRestState] = useState(day.log?.rest ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [stopping, setStopping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Draft | null>(null);
  const wasWon = useRef(day.result === "won");
  const onWonRef = useRef(onWon);
  useEffect(() => {
    onWonRef.current = onWon;
  });

  const seen = (result: DayResult, entries: Entry[]) => {
    if (result === "won" && !wasWon.current) onWonRef.current(day.date, entries);
    wasWon.current = result === "won";
  };

  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const body = pending.current;
    if (!body) return;
    pending.current = null;
    setSaving(true);
    try {
      const r = await saveDay(day.date, body);
      setErr(null);
      seen(r.result, body.entries);
      refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Is the Mac awake?");
    } finally {
      setSaving(false);
    }
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });

  const update = (next: Draft, delay = 400) => {
    setDraft(next);
    pending.current = { ...next, entries: next.entries.filter((e) => e.pillar !== "grat" || e.label.trim()) };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), delay);
  };

  // save anything still waiting when the screen closes
  useEffect(
    () => () => {
      void flushRef.current();
    },
    [],
  );

  /** Pull the day back in after the server changed it (the work timer stopped). */
  const reload = async (msg?: string) => {
    await flushRef.current();
    const d = await fetchDay(day.date);
    setDraft({ entries: d.log?.entries ?? [], diary: d.log?.diary ?? "" });
    seen(d.result, d.log?.entries ?? []);
    refresh();
    if (msg) onSaved(msg);
  };

  // the timer can also be stopped from the live strip; when it stops, the server has added to Work
  const { data: tdata } = useTimer();
  const hadTimer = useRef(!!tdata?.timer);
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  });
  useEffect(() => {
    const has = !!tdata?.timer;
    if (hadTimer.current && !has && isToday) void reloadRef.current().catch(() => undefined);
    hadTimer.current = has;
  }, [tdata?.timer, isToday]);

  const stopTiming = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      await flushRef.current();
      const r = await stopTimer();
      hadTimer.current = false;
      qc.setQueryData(["timer"], { timer: null });
      await reload(stoppedText(r, day.date));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't stop the timer.");
    } finally {
      setStopping(false);
      void qc.invalidateQueries({ queryKey: ["timer"] });
    }
  };

  const entries = draft.entries;
  const workoutOff = !!day.log?.workoutOff;
  const h = hits(entries, workoutOff);
  const won = allHit(h, day.date);
  const result: DayResult = rest ? "rest" : won ? "won" : isToday ? "live" : "lost";

  /** amount: minutes for physical and mental, hours for financial */
  const add = (p: Pillar, label: string, amount: number) => {
    const r = addEntry(entries, p, label, amount);
    if (r.error !== null) return setErr(r.error);
    setErr(null);
    update({ ...draft, entries: r.entries }, 0);
  };
  const step = (i: number, by: number) => update({ ...draft, entries: stepEntry(entries, i, by) }, 300);
  const rename = (i: number, label: string) =>
    update(
      {
        ...draft,
        entries: entries.map((x, j) => (j === i ? { ...x, label: label.slice(0, RULES.maxLabelLength) } : x)),
      },
      600,
    );
  const del = (i: number) => update({ ...draft, entries: entries.filter((_, j) => j !== i) }, 0);
  const setDiary = (diary: string) => update({ ...draft, diary }, 800);

  const doRest = async (reason: string | null) => {
    try {
      await flushRef.current();
      if (reason) await setRest(day.date, reason);
      else await clearRest(day.date);
      setRestState(reason);
      setErr(null);
      refresh();
      onSaved(reason ? "Rest day. Your streak is safe." : "Rest day undone");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save.");
    }
  };

  return {
    draft,
    entries,
    rest,
    workoutOff,
    result,
    err,
    saving,
    stopping,
    add,
    step,
    rename,
    del,
    setDiary,
    doRest,
    stopTiming,
    flush,
  };
}

export type DayEditor = ReturnType<typeof useDayEditor>;

/**
 * Adds one entry to a day straight away, from outside its day screen (the Overview's +).
 * Reads the day fresh first so nothing logged elsewhere is lost.
 */
export async function addToDay(
  date: string,
  p: Pillar,
  label: string,
  amount: number,
): Promise<{ result: DayResult; entries: Entry[]; wasWon: boolean }> {
  const d = await fetchDay(date);
  const r = addEntry(d.log?.entries ?? [], p, label, amount);
  if (r.error !== null) throw new ApiError(r.error);
  const out = await saveDay(date, { entries: r.entries, diary: d.log?.diary ?? "" });
  return { result: out.result, entries: r.entries, wasWon: d.result === "won" };
}
