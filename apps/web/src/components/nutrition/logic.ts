/** Words and numbers for the Nutrition screens. Grades and verdicts come from @stack/core; this only says them. */
import { MEAL_LIMITS, addDays, dateOf, type Grade, type Nutrient, type NutritionTargets } from "@stack/core";
import { MONTHS, WEEKDAYS } from "../../format.js";

export const num = (v: number) => Math.round(v).toLocaleString("en-US");

/** 3000 → "3", 2250 → "2.25", 1500 → "1.5" */
export const liters = (ml: number) => String(Math.round(ml / 10) / 100);

/** minutes from midnight (past 24:00 after midnight) → "4:42 PM" */
export function clock(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * "5:10 PM", "17:10", "5pm", "530p" → minutes into the day, or null.
 * Before 4 AM belongs to the night before, so it counts past midnight (the day locks at 4).
 */
export function parseClock(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, "");
  const m = /^(\d{1,2})(?::?(\d{2}))?(a|am|p|pm)?$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ap = m[3]?.[0];
  if (min > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  if (ap === "p" && h < 12) h += 12;
  if (ap === "a" && h === 12) h = 0;
  const at = h * 60 + min;
  return at < 240 ? at + 1440 : at;
}

/** "Today", "Yesterday", "Wednesday, Dec 16" */
export function dayName(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  const d = dateOf(date);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
}
/** the stepper's short form: "Today", "Yesterday", "Wed, Dec 16" */
export function dayShort(date: string, today: string): string {
  const n = dayName(date, today);
  return n.includes(",") ? n.replace(/^(\w{3})\w*/, "$1") : n;
}

/** the bar colour for a grade */
export const tone = (g: Grade) => (g === "on" ? "fresh" : g === "off" ? "cold" : "ink");

const UNIT: Record<Nutrient, string> = { kcal: "kcal", protein: "g", carbs: "g", fat: "g", water: "L" };

/** The short status beside a bar: "Hit", "40 g left", "12 g short", "8 g over". */
export function flag(n: Nutrient, value: number, target: number, g: Grade, closed: boolean): { text: string; tone: string } {
  const unit = UNIT[n];
  const amt = (v: number) => (n === "water" ? liters(v) : num(v));
  if (g === "on") return { text: "Hit", tone: "fresh" };
  if (value > target) return { text: `${amt(value - target)} ${unit} over`, tone: "cold" };
  return { text: `${amt(target - value)} ${unit} ${closed ? "short" : "left"}`, tone: g === "off" ? "cold" : "" };
}

/** The line under the big calorie number. */
export function kcalLeft(value: number, target: number, g: Grade, closed: boolean): { big: string; text: string } {
  if (value > target * 1.1) return { big: num(value - target), text: "over goal" };
  if (g === "on")
    return { big: num(Math.abs(target - value)), text: value >= target ? "over goal, in range" : "under goal, in range" };
  return { big: num(target - value), text: closed ? "short" : "left" };
}

/** Twelve glasses of 250 ml. Tapping the last full glass empties it, any other fills up to it. */
export const GLASSES = 12;
export function tapGlass(ml: number, i: number): number {
  const to = (i + 1) * MEAL_LIMITS.glass;
  return ml === to ? i * MEAL_LIMITS.glass : to;
}
export const fullGlasses = (ml: number) => Math.min(GLASSES, Math.ceil(ml / MEAL_LIMITS.glass - 1e-9));

/** The calorie gauge runs from 0 to a bit past the top of your range. */
export const gaugeMax = (t: NutritionTargets) => Math.ceil((t.kcal * 1.2) / 500) * 500;

/** Typed numbers: digits only, up to `len` of them. */
export const digits = (v: string, len = 4) => v.replace(/\D/g, "").slice(0, len);
