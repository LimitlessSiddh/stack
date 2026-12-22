import { planClock } from "@stack/core";
import { MONTHS } from "../../format.js";

/** "Dec 14, 6:27 PM" in local time */
export const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}, ${planClock(d.getHours() * 60 + d.getMinutes())}`;
};

/** What the page says when a day has no threads to show. Null when the day is still ahead. */
export function threadsNote(
  date: string,
  today: string,
  readAt: string | null,
  readTime: string,
): string | null {
  if (date > today) return null;
  if (date === today) return `Threads show up here after ${readTime}`;
  return readAt ? "No threads" : "Threads weren't read for this day";
}
