import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DayLog, DayResult, Entry, RULES, Stats } from "@stack/core";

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
    queryFn: () => call<DayOut & { restLeft: number }>(`/api/days/${date}`),
    enabled: !!date,
  });

export const saveDay = (date: string, body: { entries: Entry[]; diary: string }) =>
  call<DayOut>(`/api/days/${date}`, { method: "PUT", body: JSON.stringify(body) });
export const setRest = (date: string, reason: string) =>
  call<DayOut>(`/api/days/${date}/rest`, { method: "PUT", body: JSON.stringify({ reason }) });
export const clearRest = (date: string) => call<DayOut>(`/api/days/${date}/rest`, { method: "DELETE" });

/** After a save: refresh the record and calendars, keep the open day's draft. */
export function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["overview"] });
    void qc.invalidateQueries({ queryKey: ["days"] });
    void qc.invalidateQueries({ queryKey: ["day"] });
  };
}
