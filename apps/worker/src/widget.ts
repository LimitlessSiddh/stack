import { liveMinutes, logicalToday, widgetStatus, type WidgetStatus } from "@stack/core";
import { getSetting, getTimer, loadDays, setSetting, startDate, type Db } from "@stack/db";
import { NTFY_SERVER } from "./lastcall.js";

/**
 * Keeps the iPhone widget ("what's left to win today") fresh.
 * The Mac posts today's status to a private ntfy topic that only the widget reads (nobody subscribes,
 * so nothing rings). It posts when something changed, and once an hour anyway so the widget knows the Mac is on.
 */
const TOPIC_KEY = "widget_topic";
const LAST_KEY = "widget_last";
export const HEARTBEAT_MS = 55 * 60_000;

export type StatusSender = (topic: string, status: WidgetStatus & { at: number }) => Promise<void>;

export const sendStatus: StatusSender = async (topic, status) => {
  const res = await fetch(`${NTFY_SERVER}/${topic}`, { method: "POST", body: JSON.stringify(status) });
  if (!res.ok) throw new Error(`ntfy said ${res.status}: ${(await res.text()).slice(0, 200)}`);
};

export function setWidgetTopic(db: Db, topic: string): void {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(topic))
    throw new Error("Use the widget's topic: 16-64 letters, digits, - or _.");
  setSetting(db, TOPIC_KEY, topic);
}

export interface PushOptions {
  now?: Date;
  send?: StatusSender;
  force?: boolean;
}

/** One run: posts the status if it changed or the last post is old. Returns what happened. */
export async function runWidgetPush(db: Db, opts: PushOptions = {}): Promise<string> {
  const topic = getSetting(db, TOPIC_KEY);
  if (!topic) return "not set up (run: pnpm widget setup <topic>)";
  const now = opts.now ?? new Date();
  const today = logicalToday(now);
  const status = widgetStatus(
    loadDays(db),
    startDate(db, today),
    today,
    liveMinutes(getTimer(db), today, now),
  );
  const key = JSON.stringify(status);
  const last = JSON.parse(getSetting(db, LAST_KEY) ?? "{}") as { key?: string; at?: number };
  if (!opts.force && last.key === key && now.getTime() - (last.at ?? 0) < HEARTBEAT_MS) return "no change";
  await (opts.send ?? sendStatus)(topic, { ...status, at: now.getTime() });
  setSetting(db, LAST_KEY, JSON.stringify({ key, at: now.getTime() }));
  return `sent ${status.d}: ${status.ex} min, ${status.wh} h, ${status.gr} gratitude`;
}
