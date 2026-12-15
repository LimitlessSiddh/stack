/** Date keys are YYYY-MM-DD strings in the Mac's local time. Never toISOString: that is UTC. */

const pad = (n: number) => String(n).padStart(2, "0");

export function keyOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dateOf(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}

export function isDateKey(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return keyOf(dateOf(s)) === s;
}

export function addDays(key: string, n: number): string {
  const d = dateOf(key);
  return keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

export function monthOf(key: string): string {
  return key.slice(0, 7);
}

/** Days from a to b inclusive, oldest first. Empty when b is before a. */
export function daysBetween(a: string, b: string): string[] {
  const out: string[] = [];
  for (let k = a; k <= b; k = addDays(k, 1)) out.push(k);
  return out;
}

/** Monday of the week that holds this day (weeks run Monday to Sunday). */
export function weekStart(key: string): string {
  return addDays(key, -((dateOf(key).getDay() + 6) % 7));
}
