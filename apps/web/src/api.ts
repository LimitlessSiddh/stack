import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DayLog,
  DayResult,
  Entry,
  FitnessProfile,
  FitnessStats,
  FocusActivity,
  FocusSessionOut,
  FocusState,
  Idea,
  IdeaPatch,
  IdeaTag,
  HealthWeek,
  JourneyWeek,
  Unit,
  OpenItem,
  Plan,
  PlanItem,
  RULES,
  Stats,
  WeighIn,
  Workout,
  WorkoutReport,
  LiftProgress,
  BodyGoal,
  RunningTimer,
  MealInput,
  NutritionDay,
  NutritionTargets,
  NutritionWeek,
  StreakInsurance,
  WeekendShield,
  ChallengeView,
  ChallengeKind,
} from "@stack/core";
import {
  planItems,
  withBlock,
  withEdit,
  withoutBlock,
  type BlockDraft,
  type BlockPatch,
  type DayThread,
  type PlanBlock,
} from "@stack/core";

export interface DayOut {
  date: string;
  result: DayResult;
  locked: boolean;
  log: DayLog | null;
}
export interface Overview {
  today: string;
  start: string;
  locksAt: string;
  stats: Stats;
  rules: typeof RULES;
  restLeft: number;
  shield: WeekendShield;
  insurance: StreakInsurance;
  challenge?: ChallengeView;
}

export class ApiError extends Error {}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
  });
  const body = (await r.json().catch(() => ({}))) as { error?: string };
  if (!r.ok) throw new ApiError(body.error ?? `Something went wrong (${r.status}).`);
  return body as T;
}

export const useOverview = () =>
  useQuery({
    queryKey: ["overview"],
    queryFn: () => call<Overview>("/api/overview"),
    refetchInterval: 60_000,
  });

export const useDays = (from: string, to: string) =>
  useQuery({
    queryKey: ["days", from, to],
    queryFn: () => call<DayOut[]>(`/api/days?from=${from}&to=${to}`),
    placeholderData: (prev) => prev,
  });

export const useDay = (date: string) =>
  useQuery({
    queryKey: ["day", date],
    queryFn: () =>
      call<DayOut & { restLeft: number; ideas: Idea[]; reports: WorkoutReport[] }>(`/api/days/${date}`),
    enabled: !!date,
  });

export const saveDay = (date: string, body: { entries: Entry[]; diary: string }) =>
  call<DayOut>(`/api/days/${date}`, { method: "PUT", body: JSON.stringify(body) });
export const fetchDay = (date: string) => call<DayOut>(`/api/days/${date}`);

/* work timer: lives on the server, so a refresh or restart keeps it running */
export const useTimer = () =>
  useQuery({
    queryKey: ["timer"],
    queryFn: () => call<{ timer: RunningTimer | null }>("/api/timer"),
    refetchInterval: 30_000,
  });
export interface TimerStopped {
  label: string;
  logged: { date: string; minutes: number }[];
  capped: boolean;
}
export const startTimer = (label: string) =>
  call<{ timer: RunningTimer }>("/api/timer/start", { method: "POST", body: JSON.stringify({ label }) });
export const stopTimer = () => call<TimerStopped>("/api/timer/stop", { method: "POST" });
export const discardTimer = () => call<{ timer: null }>("/api/timer", { method: "DELETE" });

export const saveChallengeApi = (
  month: string,
  body: { kind: ChallengeKind; target: number; exercise: string | null },
) => call<ChallengeView>(`/api/challenge/${month}`, { method: "PUT", body: JSON.stringify(body) });
export const setRest = (date: string, reason: string) =>
  call<DayOut>(`/api/days/${date}/rest`, { method: "PUT", body: JSON.stringify({ reason }) });
export const clearRest = (date: string) => call<DayOut>(`/api/days/${date}/rest`, { method: "DELETE" });

/** Cash a rest credit: the workout is off, work and gratitude still count. */
export const setWorkoutOff = (date: string, reason: string) =>
  call<DayOut>(`/api/days/${date}/workout-off`, { method: "PUT", body: JSON.stringify({ reason }) });
export const clearWorkoutOff = (date: string) =>
  call<DayOut>(`/api/days/${date}/workout-off`, { method: "DELETE" });

/** After a save: refresh the record and calendars, keep the open day's draft. */
export function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["overview"] });
    void qc.invalidateQueries({ queryKey: ["days"] });
    void qc.invalidateQueries({ queryKey: ["day"] });
    // work hours feed the Focus stat on Health
    void qc.invalidateQueries({ queryKey: ["fitness"] });
  };
}

/* ---------- ideas ---------- */

export const useIdeas = () => useQuery({ queryKey: ["ideas"], queryFn: () => call<Idea[]>("/api/ideas") });

export const postIdea = (
  date: string,
  text: string,
  tag: IdeaTag,
  extra: { details?: string; boardX?: number; boardY?: number } = {},
) => call<Idea>(`/api/days/${date}/ideas`, { method: "POST", body: JSON.stringify({ text, tag, ...extra }) });
export const patchIdea = (id: number, patch: IdeaPatch) =>
  call<Idea>(`/api/ideas/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
export const dropIdea = (id: number) => call<{ ok: true }>(`/api/ideas/${id}`, { method: "DELETE" });

/** After an idea changes: refresh the Ideas and Content pages and the open day. The record never changes. */
/* ---------- Idea to Making nudge ---------- */

export interface NudgeOut {
  week: string;
  status: "open" | "accepted" | "skipped";
  source: "claude" | "auto";
  idea: Idea | null;
  step: string | null;
  left: number;
}
export const useNudge = () =>
  useQuery({ queryKey: ["nudge"], queryFn: () => call<{ nudge: NudgeOut | null }>("/api/nudge") });
export const nudgeAct = (what: "accept" | "swap" | "skip" | "reopen") =>
  call<{ nudge: NudgeOut | null }>(`/api/nudge/${what}`, { method: "POST" });

export function useRefreshIdeas() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["ideas"] });
    void qc.invalidateQueries({ queryKey: ["day"] });
  };
}

/* ---------- health ---------- */

export interface FitnessOut {
  today: string;
  profile: FitnessProfile;
  workouts: (Workout & { recordedAt: string | null })[];
  weighIns: WeighIn[];
  stats: FitnessStats;
  /** the Progress chart: the big three and your body goal */
  progress: { lifts: LiftProgress[]; goal: BodyGoal | null };
  focus: FocusState;
  /** quick options: the built-in ones, then your own */
  focusActivities: FocusActivity[];
  /** recent sessions, newest first, with the XP each earned */
  focusSessions: FocusSessionOut[];
}
export type WorkoutBody = Omit<Workout, "id"> & { addToRecord: boolean };

export const useFitness = () =>
  useQuery({ queryKey: ["fitness"], queryFn: () => call<FitnessOut>("/api/fitness") });

export const saveWorkoutApi = (body: WorkoutBody, id?: number) =>
  call<FitnessOut & { id: number; recorded: boolean }>(
    id == null ? "/api/fitness/workouts" : `/api/fitness/workouts/${id}`,
    { method: id == null ? "POST" : "PUT", body: JSON.stringify(body) },
  );
export const deleteWorkoutApi = (id: number) =>
  call<FitnessOut>(`/api/fitness/workouts/${id}`, { method: "DELETE" });
export const saveWeighInApi = (date: string, weight: number) =>
  call<FitnessOut>(`/api/fitness/weigh-ins/${date}`, { method: "PUT", body: JSON.stringify({ weight }) });
export const saveProfileApi = (p: Partial<FitnessProfile>) =>
  call<FitnessOut>("/api/fitness/profile", { method: "PUT", body: JSON.stringify(p) });

export const saveFocusSessionApi = (body: { activity: string; minutes: number; date?: string }) =>
  call<FitnessOut & { id: number }>("/api/fitness/focus/sessions", {
    method: "POST",
    body: JSON.stringify(body),
  });
export const deleteFocusSessionApi = (id: number) =>
  call<FitnessOut>(`/api/fitness/focus/sessions/${id}`, { method: "DELETE" });
export const addFocusActivityApi = (name: string, minMinutes: number) =>
  call<FitnessOut & { id: string }>("/api/fitness/focus/activities", {
    method: "POST",
    body: JSON.stringify({ name, minMinutes }),
  });
export const removeFocusActivityApi = (id: string) =>
  call<FitnessOut>(`/api/fitness/focus/activities/${encodeURIComponent(id)}`, { method: "DELETE" });

/** After a Health change: put the fresh answer in place; the Overview may have gained an entry too. */
export function useFitnessSaved() {
  const qc = useQueryClient();
  const refresh = useRefresh();
  return (out: FitnessOut, recordChanged = false) => {
    qc.setQueryData(["fitness"], out);
    if (recordChanged) refresh();
  };
}

/* ---------- nutrition ---------- */

/** A meal you can log again in one tap: the latest numbers you used for it. */
export type SavedMeal = Omit<MealInput, "date" | "at">;
export interface NutritionOut {
  today: string;
  targets: NutritionTargets;
  /** the day you're looking at */
  day: NutritionDay;
  /** that day's week, Monday to Sunday, with averages and streaks */
  week: NutritionWeek;
  /** most logged meals of the last 30 days */
  saved: SavedMeal[];
}
export type MealBody = Omit<MealInput, "at"> & { at?: number };

export const useNutrition = (day: string | null) =>
  useQuery({
    queryKey: ["nutrition", day],
    queryFn: () => call<NutritionOut>(`/api/nutrition${day ? `?day=${day}` : ""}`),
    placeholderData: (prev) => prev,
  });

export const saveMealApi = (body: MealBody, id?: number) =>
  call<NutritionOut & { id: number }>(id == null ? "/api/nutrition/meals" : `/api/nutrition/meals/${id}`, {
    method: id == null ? "POST" : "PUT",
    body: JSON.stringify(body),
  });
export const deleteMealApi = (id: number) =>
  call<NutritionOut>(`/api/nutrition/meals/${id}`, { method: "DELETE" });
export const setWaterApi = (date: string, ml: number) =>
  call<NutritionOut>(`/api/nutrition/water/${date}`, { method: "PUT", body: JSON.stringify({ ml }) });
export const saveTargetsApi = (t: NutritionTargets, day: string) =>
  call<NutritionOut>(`/api/nutrition/targets?day=${day}`, { method: "PUT", body: JSON.stringify(t) });

/** After a nutrition change: the answer is for the day it touched; drop the rest so other days refetch. */
export function useNutritionSaved() {
  const qc = useQueryClient();
  return (out: NutritionOut, day: string | null) => {
    qc.setQueryData(["nutrition", day], out);
    void qc.invalidateQueries({ queryKey: ["nutrition"], predicate: (q) => q.queryKey[1] !== day });
  };
}

/* ---------- plan ---------- */

export interface PlanOut {
  date: string;
  plan: Plan | null;
  /** the plan's blocks plus lunch and dinner, in time order */
  items: PlanItem[];
}

export const usePlan = (date: string) =>
  useQuery({
    queryKey: ["plan", date],
    queryFn: () => call<PlanOut>(`/api/plan/${date}`),
    enabled: !!date,
    // Claude saves plans from outside the page; pick them up without a refresh
    refetchInterval: 60_000,
  });

export interface ThreadsOut {
  date: string;
  /** when this day was last read from Claude; null when it hasn't been */
  readAt: string | null;
  threads: DayThread[];
}
/** Claude threads finished on a day. A record only. */
export const useThreads = (date: string) =>
  useQuery({
    queryKey: ["threads", date],
    queryFn: () => call<ThreadsOut>(`/api/threads/${date}`),
    enabled: !!date,
    // the nightly read lands while the page is open
    refetchInterval: 60_000,
  });

/** Tick a block off or back on, and put the fresh plan in place. */
export function useTickBlock() {
  const qc = useQueryClient();
  return async (id: number, done: boolean) => {
    const out = await call<PlanOut>(`/api/plan/blocks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ done }),
    });
    qc.setQueryData(["plan", out.date], out);
    return out;
  };
}

/**
 * Hand edits to a day's plan. Each one shows on screen at once (built with the same core rules the
 * server checks), then the server's answer replaces it. If the server says no, the day goes back
 * the way it was and the error comes through as a plain message.
 */
export function usePlanEdits() {
  const qc = useQueryClient();
  const run = async (
    date: string,
    change: (blocks: PlanBlock[]) => PlanBlock[],
    send: () => Promise<PlanOut>,
  ) => {
    const key = ["plan", date];
    // stop a background refresh from painting over the change; synchronous, so a dropped block
    // never flickers back to where it was
    void qc.cancelQueries({ queryKey: key }, { revert: false });
    const prev = qc.getQueryData<PlanOut>(key);
    const blocks = change(prev?.plan?.blocks ?? []);
    const plan: Plan = { date, dump: prev?.plan?.dump ?? "", updatedAt: prev?.plan?.updatedAt ?? "", blocks };
    qc.setQueryData<PlanOut>(key, { date, plan, items: planItems(blocks) });
    try {
      const out = await send();
      qc.setQueryData(key, out);
      return out;
    } catch (e) {
      qc.setQueryData(key, prev);
      void qc.invalidateQueries({ queryKey: key });
      throw e;
    }
  };
  const json = (method: string, body?: unknown): RequestInit => ({
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    /** Add a block. Resolves with the new block's id. */
    add: async (date: string, draft: BlockDraft) => {
      const out = await run(
        date,
        (b) => withBlock(b, draft),
        () => call<PlanOut & { id: number }>(`/api/plan/${date}/blocks`, json("POST", draft)),
      );
      return (out as PlanOut & { id: number }).id;
    },
    edit: (date: string, id: number, patch: BlockPatch) =>
      run(
        date,
        (b) => withEdit(b, id, patch),
        () => call<PlanOut>(`/api/plan/blocks/${id}`, json("PATCH", patch)),
      ),
    remove: (date: string, id: number) =>
      run(
        date,
        (b) => withoutBlock(b, id),
        () => call<PlanOut>(`/api/plan/blocks/${id}`, json("DELETE")),
      ),
    /** Put a whole day back (undo). Ticks come back too. */
    restore: (date: string, blocks: PlanBlock[]) =>
      run(
        date,
        () => blocks,
        () =>
          call<PlanOut>(`/api/plan/${date}`, json("PUT", { blocks: blocks.map(({ id: _id, ...b }) => b) })),
      ),
  };
}

/* ---------- weekly journey ---------- */

export interface JourneyOut {
  today: string;
  start: string;
  /** every week of the journey, newest first */
  weeks: JourneyWeek[];
  /** open items from every week, oldest week first */
  open: OpenItem[];
  shipped: number;
  /** body, nutrition and focus for each week, newest first, with what they're measured against */
  health: { weeks: HealthWeek[]; targets: NutritionTargets; unit: Unit };
}

export const useJourney = () =>
  useQuery({
    queryKey: ["journey"],
    queryFn: () => call<JourneyOut>("/api/journey"),
    // Claude saves reports from chat; pick them up without a refresh
    refetchInterval: 60_000,
  });

/** Tick an open item done or back, and put the fresh journey in place. */
export function useTickJourneyItem() {
  const qc = useQueryClient();
  return async (id: number, done: boolean) => {
    const out = await call<JourneyOut>(`/api/journey/items/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ done }),
    });
    qc.setQueryData(["journey"], out);
    return out;
  };
}
